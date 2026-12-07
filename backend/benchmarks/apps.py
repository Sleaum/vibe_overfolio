from django.apps import AppConfig


class BenchmarksConfig(AppConfig):
    """Cours des ETF de comparaison (page Performance) : données publiques, communes à tout le site."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "benchmarks"
    verbose_name = "ETF de comparaison"
