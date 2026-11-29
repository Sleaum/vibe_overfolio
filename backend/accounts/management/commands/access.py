"""
Droits des comptes (core/access.py), en ligne de commande sur le serveur : il n'y a pas d'administration en ligne.

    python manage.py access list                                  comptes, niveau, origine, échéance ; décisions en attente
    python manage.py access grant ami@gmail.com --until 2027-06-30 --note "bêta"   accès gratuit complet (sans --until : sans fin)
    python manage.py access revoke ami@gmail.com                  retire l'accès gratuit
    python manage.py access block x@gmail.com --note "abus"       bloque (coupe aussi ses sessions ouvertes)
    python manage.py access unblock x@gmail.com                   débloque
    python manage.py access log [adresse]                         historique (30 dernières lignes, --limit pour plus)
    python manage.py access delete x@gmail.com                    supprime le compte et ses données (RGPD), après confirmation ;
                                                                  résilie d'abord son abonnement chez Stripe

Une adresse qui ne s'est jamais connectée reçoit une décision « en attente », rattachée à son compte à sa première
connexion avec Google (adresse vérifiée). Chaque changement est écrit dans l'historique (accounts_accesslog).
Les décisions prennent effet à la requête suivante, sans redémarrer le backend.
"""
from datetime import date

from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from accounts import drive
from billing import stripe_api
from billing.models import Subscription
from accounts.models import Access, AccessLog
from core.access import FULL, MEMBER, NONE, level_of, owner_emails, user_email

LEVELS = {FULL: "complet", MEMBER: "membre", NONE: "aucun"}


def normalized(address: str) -> str:
    address = (address or "").strip().lower()
    if "@" not in address or " " in address:
        raise CommandError(f"Adresse non valable : {address!r}")
    return address


def find_user(address: str):
    """Compte de cette adresse (celle du compte Google, sinon celle du compte Django), ou None."""
    return (
        get_user_model()
        .objects.filter(Q(google_account__email__iexact=address) | Q(email__iexact=address))
        .select_related("google_account")
        .order_by("pk")
        .first()
    )


def decision_for(address: str, user):
    """Décision existante pour ce compte (ou, sans compte, pour cette adresse en attente)."""
    if user is not None:
        return Access.objects.filter(user=user).first()
    return Access.objects.filter(user__isnull=True, email=address).first()


def end_sessions(user) -> int:
    """Ferme toutes les sessions ouvertes du compte (les droits sont de toute façon relus à chaque requête)."""
    closed = 0
    for session in Session.objects.filter(expire_date__gt=timezone.now()):
        if session.get_decoded().get("_auth_user_id") == str(user.pk):
            session.delete()
            closed += 1
    return closed


class Command(BaseCommand):
    help = "Droits des comptes : list, grant, revoke, block, unblock, log, delete."

    def add_arguments(self, parser):
        actions = parser.add_subparsers(dest="action", required=True, metavar="action")
        actions.add_parser("list", help="Comptes, niveau d'accès, origine, échéance ; décisions en attente.")
        grant = actions.add_parser("grant", help="Accès gratuit complet.")
        grant.add_argument("email")
        grant.add_argument("--until", help="Dernier jour inclus, AAAA-MM-JJ (sans : sans fin).")
        grant.add_argument("--note", default="")
        revoke = actions.add_parser("revoke", help="Retire l'accès gratuit.")
        revoke.add_argument("email")
        block = actions.add_parser("block", help="Bloque le compte (et ferme ses sessions).")
        block.add_argument("email")
        block.add_argument("--note", default="")
        unblock = actions.add_parser("unblock", help="Débloque le compte.")
        unblock.add_argument("email")
        log = actions.add_parser("log", help="Historique des droits.")
        log.add_argument("email", nargs="?")
        log.add_argument("--limit", type=int, default=30)
        delete = actions.add_parser("delete", help="Supprime le compte et toutes ses données, après confirmation.")
        delete.add_argument("email")
        delete.add_argument("--noinput", action="store_true", help="Sans demander de confirmation.")

    def handle(self, *args, **options):
        getattr(self, f"do_{options['action']}")(options)

    # ---------- Actions ----------

    def do_list(self, options):
        today = timezone.localdate()
        owners = owner_emails()
        users = get_user_model().objects.select_related("google_account", "access_override", "subscription").order_by("pk")
        rows = []
        for user in users:
            email = user_email(user) or user.get_username()
            access = getattr(user, "access_override", None)
            subscription = getattr(user, "subscription", None)
            if email in owners:
                origin = "propriétaire (OWNER_EMAILS)"
            elif access and access.status == Access.BLOCKED:
                origin = "bloqué"
            elif access and access.status == Access.FREE:
                origin = "accès gratuit" + (f" jusqu'au {access.until:%Y-%m-%d}" if access.until else " sans fin")
                if access.until and access.until < today:
                    origin += " (échu)"
            elif subscription is not None and subscription.status:
                end = f" jusqu'au {subscription.current_period_end:%Y-%m-%d}" if subscription.current_period_end else ""
                origin = f"abonnement Stripe : {subscription.status}{end}" + (" (résilié)" if subscription.cancel_at_period_end else "")
            else:
                origin = "—"
            note = f"  « {access.note} »" if access and access.note else ""
            rows.append(f"{email:<40} {LEVELS[level_of(user, today)]:<8} {origin}{note}")
        self.stdout.write(self.style.MIGRATE_HEADING(f"Comptes ({len(rows)})"))
        for row in rows or ["(aucun)"]:
            self.stdout.write(f"  {row}")
        pending = Access.objects.filter(user__isnull=True).order_by("email")
        self.stdout.write(self.style.MIGRATE_HEADING(f"En attente de première connexion ({pending.count()})"))
        for access in pending:
            until = f" jusqu'au {access.until:%Y-%m-%d}" if access.until else ""
            self.stdout.write(f"  {access.email:<40} {access.get_status_display()}{until}")
        if not pending:
            self.stdout.write("  (aucune)")

    @transaction.atomic
    def do_grant(self, options):
        address = normalized(options["email"])
        until = self.parse_date(options["until"])
        user = find_user(address)
        access = decision_for(address, user)
        if access and access.status == Access.BLOCKED:
            raise CommandError(f"{address} est bloqué : débloque-le d'abord (access unblock).")
        access = access or Access(user=user, email=address)
        access.status, access.until, access.note = Access.FREE, until, options["note"][:200]
        access.save()
        self.write_log(user, address, AccessLog.GRANT, options["note"] or (f"jusqu'au {until}" if until else "sans fin"))
        state = "compte existant" if user else "en attente de sa première connexion"
        self.stdout.write(self.style.SUCCESS(f"Accès gratuit accordé à {address} ({state})" + (f", jusqu'au {until}." if until else ", sans fin.")))

    @transaction.atomic
    def do_revoke(self, options):
        address = normalized(options["email"])
        user = find_user(address)
        access = decision_for(address, user)
        if not access or access.status != Access.FREE:
            raise CommandError(f"{address} n'a pas d'accès gratuit.")
        access.delete()
        self.write_log(user, address, AccessLog.REVOKE)
        self.stdout.write(self.style.SUCCESS(f"Accès gratuit retiré à {address}."))

    @transaction.atomic
    def do_block(self, options):
        address = normalized(options["email"])
        if address in owner_emails():
            raise CommandError(f"{address} est propriétaire (OWNER_EMAILS) : il ne peut pas être bloqué.")
        user = find_user(address)
        access = decision_for(address, user) or Access(user=user, email=address)
        access.status, access.until, access.note = Access.BLOCKED, None, options["note"][:200]
        access.save()
        closed = end_sessions(user) if user else 0
        self.write_log(user, address, AccessLog.BLOCK, options["note"])
        self.stdout.write(self.style.SUCCESS(f"{address} est bloqué ({closed} session(s) fermée(s))."))

    @transaction.atomic
    def do_unblock(self, options):
        address = normalized(options["email"])
        user = find_user(address)
        access = decision_for(address, user)
        if not access or access.status != Access.BLOCKED:
            raise CommandError(f"{address} n'est pas bloqué.")
        access.delete()
        self.write_log(user, address, AccessLog.UNBLOCK)
        self.stdout.write(self.style.SUCCESS(f"{address} est débloqué (niveau : membre, sauf accès gratuit à accorder)."))

    def do_log(self, options):
        entries = AccessLog.objects.all()
        if options["email"]:
            entries = entries.filter(email=normalized(options["email"]))
        entries = list(entries[: max(1, options["limit"])])
        for entry in entries:
            note = f"  « {entry.note} »" if entry.note else ""
            self.stdout.write(
                f"{timezone.localtime(entry.created_at):%Y-%m-%d %H:%M}  {entry.email or '(supprimé)':<40} "
                f"{entry.get_action_display():<30} {entry.get_origin_display()}{note}"
            )
        if not entries:
            self.stdout.write("Historique vide.")

    def do_delete(self, options):
        address = normalized(options["email"])
        if address in owner_emails():
            raise CommandError(f"{address} est propriétaire (OWNER_EMAILS) : retire-le d'abord du .env.")
        user = find_user(address)
        if user is None:
            raise CommandError(f"Aucun compte pour {address}.")
        self.stdout.write(
            f"Suppression définitive de {address} : compte, configuration GoogleSheet, tables synchronisées, "
            "historique de portfolio, profil, accès Google Drive, et abonnement Stripe (résilié)."
        )
        if not options["noinput"]:
            answer = input("Tape « oui » pour supprimer : ")
            if answer.strip().lower() != "oui":
                self.stdout.write("Annulé : rien n'a été supprimé.")
                return
        # Abonnement : le client est supprimé chez Stripe d'abord (ses abonnements sont résiliés aussitôt). Si Stripe
        # ne répond pas, rien n'est supprimé ici : sinon la personne pourrait continuer à payer sans compte.
        subscription = Subscription.objects.filter(user=user).first()
        if subscription is not None:
            try:
                stripe_api.delete_customer(subscription.stripe_customer_id)
            except stripe_api.StripeUnavailable:
                raise CommandError("Stripe ne répond pas : abonnement non résilié, rien n'a été supprimé. Réessaie plus tard.")
        drive.revoke(user)  # retire aussi l'accès chez Google (au mieux)
        end_sessions(user)
        with transaction.atomic():
            AccessLog.objects.filter(user=user).update(email="")  # l'historique garde les dates, plus l'adresse
            AccessLog.objects.filter(user__isnull=True, email=address).update(email="")
            Access.objects.filter(user__isnull=True, email=address).delete()
            AccessLog.objects.create(user=None, email="", action=AccessLog.DELETE, origin=AccessLog.COMMAND)
            user.delete()  # en cascade : compte Google, accès, profil, configuration, tables, historique de portfolio
        self.stdout.write(self.style.SUCCESS(f"Compte de {address} supprimé avec toutes ses données."))

    # ---------- Aides ----------

    @staticmethod
    def parse_date(text):
        if not text:
            return None
        try:
            value = date.fromisoformat(text)
        except ValueError:
            raise CommandError(f"--until attend une date AAAA-MM-JJ (reçu : {text!r}).")
        if value < timezone.localdate():
            raise CommandError(f"--until est déjà passé ({value}).")
        return value

    @staticmethod
    def write_log(user, address, action, note=""):
        AccessLog.objects.create(user=user, email=address, action=action, origin=AccessLog.COMMAND, note=(note or "")[:200])
