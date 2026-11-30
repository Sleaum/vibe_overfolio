from django.apps import AppConfig


class OwnerpanelConfig(AppConfig):
    """Page Admin du propriétaire : comptes, abonnements, activité (lecture seule, voir ownerpanel/views.py)."""

    name = "ownerpanel"
    verbose_name = "page Admin"
