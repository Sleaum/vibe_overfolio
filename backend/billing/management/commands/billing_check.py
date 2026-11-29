"""
Vérifie la configuration Stripe auprès de Stripe, avant d'ouvrir l'abonnement (ou après un changement de clés) :

    docker compose exec backend python manage.py billing_check

- clé : acceptée par Stripe, mode test ou réel ;
- prix (STRIPE_PRICE_ID) : actif, récurrent annuel, du même mode que la clé ;
- webhook : un endpoint vers {SITE_URL}/api/billing/webhook/, actif, avec les 6 événements traités ;
- portail client : enregistré, avec résiliation, changement de carte et factures.

Lecture seule : rien n'est créé ni modifié chez Stripe. N'affiche aucun secret. Sort en erreur (code 1) si un point
bloque l'abonnement ; un avertissement (à vérifier dans le tableau de bord) ne compte pas comme une erreur.
"""
from django.core.management.base import BaseCommand, CommandError

from billing import config, stripe_api
from billing.webhooks import HANDLED

WEBHOOK_PATH = "/api/billing/webhook/"


class Command(BaseCommand):
    help = "Vérifie la configuration Stripe (clé, prix annuel, webhook, portail client), sans rien modifier."

    def handle(self, *args, **options):
        if not config.is_configured():
            raise CommandError(
                "Stripe n'est pas configuré : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET et STRIPE_PRICE_ID sont requis."
            )
        self.errors = 0
        live = config.is_live()
        self.stdout.write(f"Mode : {'réel (paiements réels)' if live else 'test'}")
        self.check_price(live)
        self.check_webhook(live)
        self.check_portal()
        if self.errors:
            raise CommandError(f"{self.errors} problème(s) à corriger avant d'ouvrir l'abonnement.")
        self.stdout.write(self.style.SUCCESS("Configuration Stripe prête."))

    # Affichage
    def ok(self, text):
        self.stdout.write(f"  OK  {text}")

    def warn(self, text):
        self.stdout.write(self.style.WARNING(f"  ??  {text}"))

    def error(self, text):
        self.errors += 1
        self.stdout.write(self.style.ERROR(f"  KO  {text}"))

    # Contrôles
    def check_price(self, live):
        self.stdout.write("Prix :")
        try:
            price = stripe_api.retrieve_price(config.price_id())
        except stripe_api.StripeUnavailable as exc:
            # La clé est refusée (AuthenticationError) ou le prix n'existe pas dans ce mode (InvalidRequestError)
            self.error(f"STRIPE_PRICE_ID illisible chez Stripe ({exc}) : clé refusée, ou prix d'un autre mode.")
            return
        before = self.errors
        recurring = price.get("recurring") or {}
        amount = price.get("unit_amount")
        label = f"{amount / 100:.2f} {str(price.get('currency', '')).upper()}" if amount is not None else "montant libre"
        if not price.get("active"):
            self.error("le prix est archivé dans Stripe.")
        if price.get("type") != "recurring" or recurring.get("interval") != "year" or recurring.get("interval_count", 1) != 1:
            self.error("le prix n'est pas un abonnement annuel (récurrent, tous les ans).")
        if bool(price.get("livemode")) != live:
            self.error("le prix et la clé ne sont pas du même mode (test ou réel).")
        if amount is None:
            self.error("le prix n'a pas de montant fixe.")
        if self.errors == before:
            self.ok(f"{label} par an, actif")

    def check_webhook(self, live):
        self.stdout.write("Webhook :")
        site = config.site_url()
        if not site:
            self.warn("SITE_URL vide (développement) : endpoint non vérifié. En local, les événements passent par `stripe listen`.")
            return
        url = f"{site}{WEBHOOK_PATH}"
        if live and not url.startswith("https://"):
            self.error(f"{url} : en mode réel, le webhook doit être en https.")
        try:
            endpoints = stripe_api.list_webhook_endpoints()
        except stripe_api.StripeUnavailable as exc:
            self.warn(f"liste des endpoints illisible ({exc}, clé restreinte ?) : à vérifier dans Workbench → Webhooks.")
            return
        matching = [endpoint for endpoint in endpoints if endpoint.get("url") == url]
        if not matching:
            self.error(f"aucun endpoint vers {url} dans ce mode : à créer dans Workbench → Webhooks.")
            return
        endpoint = matching[0]
        if endpoint.get("status") != "enabled":
            self.error(f"l'endpoint {url} est désactivé.")
        events = set(endpoint.get("enabled_events") or [])
        missing = sorted(HANDLED - events) if "*" not in events else []
        if missing:
            self.error(f"événements manquants sur l'endpoint : {', '.join(missing)}.")
        if len(matching) > 1:
            self.warn(f"{len(matching)} endpoints vers la même adresse : un seul suffit (chacun a son secret whsec_).")
        if endpoint.get("status") == "enabled" and not missing:
            self.ok(f"{url}, {len(HANDLED)} événements")

    def check_portal(self):
        self.stdout.write("Portail client :")
        try:
            portal = stripe_api.default_portal_configuration()
        except stripe_api.StripeUnavailable as exc:
            self.warn(f"réglages du portail illisibles ({exc}) : à vérifier dans Paramètres → Facturation → Portail client.")
            return
        if portal is None or not portal.get("active", True):
            self.error("portail client jamais enregistré : Paramètres → Facturation → Portail client, puis Enregistrer.")
            return
        features = portal.get("features") or {}
        wanted = {
            "subscription_cancel": "résiliation",
            "payment_method_update": "changement de carte",
            "invoice_history": "factures",
        }
        off = [label for key, label in wanted.items() if not (features.get(key) or {}).get("enabled")]
        if off:
            self.error(f"à activer dans le portail : {', '.join(off)}.")
        else:
            self.ok("résiliation, changement de carte et factures")
        if (features.get("subscription_cancel") or {}).get("mode") == "immediately":
            self.warn("résiliation immédiate : l'accès s'arrête aussitôt. « À la fin de la période » garde l'accès déjà payé.")
