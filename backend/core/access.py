"""
Droits d'accès au site, calculés à chaque requête (rien n'est gardé dans la session).

Niveaux d'un compte :
  « none »    pas connecté, compte désactivé, ou bloqué (accounts.Access, status blocked) ;
  « full »    propriétaire (OWNER_EMAILS du .env) ou accès gratuit valable (accounts.Access, status free,
              jusqu'à `until` inclus) ;
  « member »  connecté, sans rien de plus. Pour l'instant, un membre n'a pas accès à l'API : le niveau membre
              s'ouvrira avec l'abonnement (page GoogleSheet seulement).

Les exceptions se gèrent avec `manage.py access` (accounts/management/commands/access.py) et sont gardées en base :
une décision prend effet à la requête suivante, sans redémarrer, même pour une session déjà ouverte.

  OWNER_EMAILS  adresses du ou des propriétaires, séparées par des virgules (majuscules ignorées) : accès complet,
                jamais bloquées. Seul réglage d'accès qui reste dans le .env.
"""
import os

from django.conf import settings
from django.utils import timezone
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.permissions import BasePermission

NONE = "none"
MEMBER = "member"
FULL = "full"


def owner_emails() -> set[str]:
    return {email.strip().lower() for email in os.getenv("OWNER_EMAILS", "").split(",") if email.strip() and email.strip() != "*"}


def user_email(user) -> str:
    account = getattr(user, "google_account", None)
    return ((account.email if account else "") or getattr(user, "email", "") or "").strip().lower()


def _override(user):
    from accounts.models import Access  # import différé : core ne dépend pas des modèles au chargement

    return Access.objects.filter(user=user).first()


def _free_until_ok(access, today) -> bool:
    return access.until is None or access.until >= today


def level_of(user, today=None) -> str:
    """Niveau d'accès du compte `user` : NONE, MEMBER ou FULL."""
    if user is None or not user.is_authenticated or not user.is_active:
        return NONE
    email = user_email(user)
    if email and email in owner_emails():
        return FULL  # le propriétaire n'est jamais bloqué
    access = _override(user)
    if access is not None and access.status == access.BLOCKED:
        return NONE
    if getattr(settings, "ACCESS_EVERYONE_FOR_TESTS", False):
        return FULL  # tests seulement (core/test_runner.py)
    if access is not None and access.status == access.FREE and _free_until_ok(access, today or timezone.localdate()):
        return FULL
    return MEMBER


def is_blocked(user) -> bool:
    access = _override(user) if user is not None and user.is_authenticated else None
    return bool(access and access.status == access.BLOCKED and user_email(user) not in owner_emails())


def sign_in_refusal(user, email: str, today=None) -> str:
    """
    Raison de refuser la connexion (code d'erreur), ou '' si elle est permise. `user` : le compte déjà connu pour ce
    compte Google (None à la première connexion) ; `email` : l'adresse vérifiée par Google.
    """
    from accounts.models import Access

    email = (email or "").strip().lower()
    if email in owner_emails():
        return ""
    if user is not None:
        if not user.is_active:
            return "account_disabled"
        if is_blocked(user):
            return "account_blocked"
        if level_of(user, today) == FULL:
            return ""
    pending = Access.objects.filter(user__isnull=True, email=email).first() if email else None
    if pending is not None and (user is None or _override(user) is None):  # décision en attente de ce compte
        if pending.status == pending.BLOCKED:
            return "account_blocked"
        if _free_until_ok(pending, today or timezone.localdate()):
            return ""
    if getattr(settings, "ACCESS_EVERYONE_FOR_TESTS", False):
        return ""
    return "email_not_allowed"


def claim_pending_access(user, origin="login") -> None:
    """Rattache au compte la décision qui l'attendait sous son adresse (accès gratuit ou blocage)."""
    from accounts.models import Access, AccessLog

    email = user_email(user)
    if not email or _override(user) is not None:
        return
    pending = Access.objects.filter(user__isnull=True, email=email).first()
    if pending is None:
        return
    pending.user = user
    pending.save(update_fields=["user", "updated_at"])
    AccessLog.objects.create(user=user, email=email, action=AccessLog.CLAIM, origin=origin, note=pending.get_status_display())


class LoginRequired(NotAuthenticated):
    default_detail = "Connecte-toi d'abord."
    default_code = "login_required"


class EmailNotAllowed(PermissionDenied):
    default_detail = "Cette adresse n'est pas autorisée sur ce site."
    default_code = "email_not_allowed"


class AccountBlocked(PermissionDenied):
    default_detail = "Ce compte est bloqué."
    default_code = "account_blocked"


class SignedIn(BasePermission):
    """Permission par défaut de l'API (settings.REST_FRAMEWORK) : compte connecté, avec un accès complet."""

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if not getattr(settings, "API_LOGIN_REQUIRED", True) and not (user and user.is_authenticated):
            return True  # tests seulement (core/test_runner.py) : logique du site sans compte, encore testée
        if user is None or not user.is_authenticated:
            raise LoginRequired()
        level = level_of(user)
        if level == FULL:
            return True
        if is_blocked(user):
            raise AccountBlocked()
        raise EmailNotAllowed()
