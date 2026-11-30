"""
Dernière activité d'un compte connecté (GoogleAccount.last_seen), lue par la page Admin du propriétaire (ownerpanel).

Écrite au plus une fois par minute et par compte (LAST_SEEN_EVERY) : les autres requêtes ne font que lire la date déjà
chargée avec le compte, sans écrire en base. L'écriture est un UPDATE de la seule colonne last_seen : `updated_at` du
compte ne change pas. Rien n'est écrit dans les journaux.
"""
from datetime import timedelta

from django.core.exceptions import ObjectDoesNotExist
from django.utils import timezone

LAST_SEEN_EVERY = timedelta(minutes=1)


def touch_last_seen(user, now=None) -> bool:
    """Note l'activité du compte `user` si la dernière date a plus d'une minute. Vrai si la base a été écrite."""
    if user is None or not getattr(user, "is_authenticated", False):
        return False
    try:
        account = user.google_account
    except ObjectDoesNotExist:
        return False  # compte sans Google (admin Django en développement)
    now = now or timezone.now()
    if account.last_seen is not None and now - account.last_seen < LAST_SEEN_EVERY:
        return False
    type(account).objects.filter(pk=account.pk).update(last_seen=now)
    account.last_seen = now
    return True


class LastSeenMiddleware:
    """Avant la vue : la requête en cours compte déjà (la page Admin voit son propriétaire actif)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        touch_last_seen(getattr(request, "user", None))
        return self.get_response(request)
