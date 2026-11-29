from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Code partagé par les apps, sans modèle ; app Django pour ses commandes et ses contrôles (checks.py)."""

    name = "core"

    def ready(self):
        from . import checks  # noqa: F401 (enregistre les contrôles de `manage.py check` et du démarrage)
