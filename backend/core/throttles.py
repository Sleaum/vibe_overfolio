"""
Limites de requêtes de l'API (Django REST framework). Au-delà : 429, code `throttled`.

  THROTTLE_USER  requêtes d'un compte connecté (défaut 600/min : une page lit une vingtaine de tables à la fois)
  THROTTLE_ANON  requêtes sans session, par adresse IP (défaut 60/min : seules les routes de connexion répondent)
  THROTTLE_SYNC  synchronisations d'un compte (défaut 30/hour) : la lecture de la feuille coûte un appel à Google

Les compteurs sont dans le cache partagé (table django_cache), communs aux processus de gunicorn.
nginx limite aussi chaque adresse IP, avant Django (nginx/default.conf).
"""
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class SyncThrottle(UserRateThrottle):
    """Synchronisations (Tout actualiser, un onglet) : par compte."""

    scope = "sync"


DEFAULT_THROTTLES = [AnonRateThrottle, UserRateThrottle]
SYNC_THROTTLES = [*DEFAULT_THROTTLES, SyncThrottle]
