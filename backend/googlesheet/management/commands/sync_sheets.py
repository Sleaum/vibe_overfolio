"""
Recopie en base les onglets du Google Sheet d'un ou de plusieurs comptes, comme « Tout actualiser » sur la page
GoogleSheet. Le site est réservé aux comptes : il n'y a plus de feuille « du site » à synchroniser.

    python manage.py sync_sheets --email toi@gmail.com     le compte de cette adresse (option répétable)
    python manage.py sync_sheets --all                     chaque compte à accès complet qui a enregistré une feuille
"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q

from core.access import FULL, level_of
from googlesheet import config
from googlesheet.models import SheetConfig
from googlesheet.services import SheetError
from googlesheet.sync import sync_sheets


class Command(BaseCommand):
    help = "Recopie en base les onglets du Google Sheet d'un compte (--email) ou de tous les comptes (--all)."

    def add_arguments(self, parser):
        who = parser.add_mutually_exclusive_group(required=True)
        who.add_argument(
            "--email",
            action="append",
            default=[],
            help="Adresse Google du compte à synchroniser (majuscules ignorées). Répétable.",
        )
        who.add_argument(
            "--all",
            action="store_true",
            help="Chaque compte à accès complet (core/access.py) qui a enregistré une feuille sur la page GoogleSheet.",
        )
        parser.add_argument(
            "--tabs",
            help="Onglets séparés par des virgules. Défaut : ceux enregistrés sur la page GoogleSheet du compte, sinon "
            + ",".join(config.DEFAULT_TABS),
        )
        parser.add_argument(
            "--header-row",
            action="append",
            default=[],
            metavar="ONGLET=N",
            help="Force la ligne d'en-tête d'un onglet (ex. --header-row portfolio=2). Répétable.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Lit la feuille et affiche ce qui serait enregistré, sans écrire en base.",
        )
        parser.add_argument(
            "--allow-empty",
            action="store_true",
            help="Autorise un onglet vide à remplacer des données existantes.",
        )

    def handle(self, *args, **options):
        tabs = [t.strip() for t in options["tabs"].split(",") if t.strip()] if options["tabs"] else None

        header_rows = {}
        for item in options["header_row"]:
            name, sep, number = item.rpartition("=")
            if not sep or not name or not number.isdigit() or int(number) < 1:
                raise CommandError(f"--header-row attend ONGLET=N avec N >= 1 (reçu : {item!r})")
            header_rows[name] = int(number)

        users = self.accounts(options)
        if not users:
            self.stdout.write("Aucun compte à synchroniser.")
            return
        failed_accounts = []
        for user in users:
            self.stdout.write(self.style.MIGRATE_HEADING(self.email_of(user)))
            if not self.sync_account(user, tabs, header_rows, options):
                failed_accounts.append(self.email_of(user))
        if failed_accounts:
            raise CommandError("Synchronisation incomplète pour : " + ", ".join(failed_accounts))

    @staticmethod
    def email_of(user) -> str:
        account = getattr(user, "google_account", None)
        return (account.email if account else "") or user.email or user.get_username()

    def accounts(self, options):
        User = get_user_model()
        if options["all"]:
            owners = SheetConfig.objects.filter(user__isnull=False).values_list("user_id", flat=True)
            users = User.objects.filter(pk__in=owners, is_active=True).select_related("google_account").order_by("pk")
            return [user for user in users if level_of(user) == FULL]  # ni bloqués, ni sans accès complet (core/access.py)
        users = []
        for email in options["email"]:
            address = email.strip()
            user = (
                User.objects.filter(Q(google_account__email__iexact=address) | Q(email__iexact=address))
                .select_related("google_account")
                .order_by("pk")
                .first()
            )
            if user is None:
                raise CommandError(f"Aucun compte pour l'adresse {address!r}.")
            users.append(user)
        return users

    def sync_account(self, user, tabs, header_rows, options) -> bool:
        """Synchronise un compte ; faux si sa feuille ne s'ouvre pas ou si un onglet échoue."""
        settings = config.load_settings(user)
        if settings.mode == "none":
            self.stdout.write(self.style.WARNING("  aucune feuille enregistrée sur la page GoogleSheet : ignoré"))
            return True
        try:
            results = sync_sheets(
                settings,
                tabs=tabs,
                header_rows=header_rows,
                dry_run=options["dry_run"],
                allow_empty=options["allow_empty"],
            )
        except SheetError as exc:
            self.stdout.write(self.style.ERROR(f"  {exc}"))
            return False

        for r in results:
            if r.ok:
                line = f"  {r.tab} : {r.rows} lignes, {len(r.columns)} colonnes (en-tête ligne {r.header_row})"
                if r.message:
                    line += f" - {r.message}"
                self.stdout.write(self.style.SUCCESS(line))
            else:
                self.stdout.write(self.style.ERROR(f"  {r.tab} : ÉCHEC - {r.message}"))
            if r.columns:
                shown = ", ".join(r.columns[:12]) + (" …" if len(r.columns) > 12 else "")
                self.stdout.write(f"      colonnes : {shown}")
        return all(r.ok for r in results)
