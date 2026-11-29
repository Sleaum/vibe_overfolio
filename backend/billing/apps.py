from django.apps import AppConfig


class BillingConfig(AppConfig):
    """Abonnement payant avec Stripe : session de paiement, portail client, webhook (voir billing/views.py)."""

    name = "billing"
    verbose_name = "abonnement"

    def ready(self):
        from . import checks  # noqa: F401 (enregistre les contrôles de `manage.py check` et du démarrage)
