"""Contrôles lancés par `manage.py check` et `migrate` (donc au démarrage du backend dans Docker)."""
import os

from django.core.checks import Warning, register


@register()
def allowed_emails_retired(app_configs, **kwargs):
    """ALLOWED_EMAILS n'est plus lu : ses adresses sont devenues des accès gratuits en base (migration accounts 0003)."""
    if not os.getenv("ALLOWED_EMAILS", "").strip():
        return []
    hint = "Retire la ligne du .env. Pour accorder ou retirer un accès : python manage.py access grant | revoke <adresse>."
    if "*" in os.getenv("ALLOWED_EMAILS", ""):
        hint = "« * » (tout compte Google) n'a pas été repris : accorde les accès un par un avec `manage.py access grant`. " + hint
    return [Warning("ALLOWED_EMAILS n'est plus lu : les droits sont en base (manage.py access).", hint=hint, id="overfolio.W001")]
