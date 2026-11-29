"""
Réponses d'erreur de l'API, toutes de la même forme :

    {"error": "message en français", "code": "code_stable", "params": {...}}

Le site affiche le message dans la langue choisie à partir de `code` et `params` (frontend/src/i18n/*.json,
rubrique apiErrors) ; `error` reste en français pour la ligne de commande et pour un code inconnu du site.
"""

from django.http import JsonResponse


def error_response(message, code, status, params=None, **extra):
    return JsonResponse({"error": message, "code": code, "params": params or {}, **extra}, status=status)


def api_exception_handler(exc, context):
    """
    Erreurs levées par Django REST framework (permission, méthode, requête illisible) : même forme que les autres.
    Sans session, la réponse est 401 (`login_required`), pas le 403 que donne l'authentification par session.
    """
    from rest_framework import exceptions
    from rest_framework.views import exception_handler

    response = exception_handler(exc, context)
    if response is None:
        return None
    code = getattr(exc, "default_code", "") if isinstance(exc, exceptions.APIException) else ""
    if isinstance(exc, exceptions.NotAuthenticated):
        response.status_code = 401
        code = "login_required"
    detail = exc.detail if isinstance(exc, exceptions.APIException) else ""
    message = str(detail) if isinstance(detail, str) else "Requête refusée."
    response.data = {"error": message, "code": code or "request_refused", "params": {}}
    return response
