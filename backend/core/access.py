"""
Accès au site : comptes connectés seulement, et parmi eux les adresses autorisées.

  ALLOWED_EMAILS  adresses Google autorisées, séparées par des virgules (majuscules ignorées) ;
                  `*` : tout compte Google ; vide : personne (le site reste fermé).

La liste est relue à chaque requête : retirer une adresse coupe l'accès de ce compte tout de suite,
même avec une session encore ouverte.
"""
import os

from django.conf import settings
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.permissions import BasePermission


def allowed_emails() -> set[str]:
    return {email.strip().lower() for email in os.getenv("ALLOWED_EMAILS", "").split(",") if email.strip()}


def email_allowed(email: str) -> bool:
    allowed = allowed_emails()
    return "*" in allowed or bool(email) and email.strip().lower() in allowed


def user_email(user) -> str:
    account = getattr(user, "google_account", None)
    return (account.email if account else "") or getattr(user, "email", "") or ""


def user_allowed(user) -> bool:
    return bool(user is not None and user.is_authenticated and user.is_active and email_allowed(user_email(user)))


class LoginRequired(NotAuthenticated):
    default_detail = "Connecte-toi d'abord."
    default_code = "login_required"


class EmailNotAllowed(PermissionDenied):
    default_detail = "Cette adresse n'est pas autorisée sur ce site."
    default_code = "email_not_allowed"


class SignedIn(BasePermission):
    """Permission par défaut de l'API (settings.REST_FRAMEWORK) : compte connecté et adresse autorisée."""

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if not getattr(settings, "API_LOGIN_REQUIRED", True) and not (user and user.is_authenticated):
            return True  # tests seulement (core/test_runner.py) : logique du site sans compte, encore testée
        if user is None or not user.is_authenticated:
            raise LoginRequired()
        if not user_allowed(user):
            raise EmailNotAllowed()
        return True
