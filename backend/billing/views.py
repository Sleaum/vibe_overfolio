"""
Abonnement payant avec Stripe (intégration classique : Checkout, webhooks signés, portail client).

  POST /api/billing/checkout/  compte connecté (membre) : crée la session de paiement Stripe et renvoie son adresse.
                               Prix pris côté serveur (STRIPE_PRICE_ID) ; client_reference_id = identifiant interne du
                               compte. Essai gratuit (STRIPE_TRIAL_DAYS) au premier abonnement seulement.
  POST /api/billing/portal/    compte connecté qui a un client Stripe : portail client (carte, factures, résiliation).
  POST /api/billing/webhook/   appelé par Stripe, sans session ni CSRF, protégé par la signature (STRIPE_WEBHOOK_SECRET).
                               L'accès s'ouvre ici, jamais au retour de Stripe sur le site (success_url).

Erreurs : 503 billing_not_configured (réglages absents), 409 already_subscribed, 409 no_customer,
502 billing_unavailable (Stripe ne répond pas).
"""
import logging

import stripe
from django.db import IntegrityError, transaction
from django.http import HttpResponse, HttpResponseBadRequest, HttpResponseServerError, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework.decorators import api_view, permission_classes, throttle_classes

from core.access import SignedIn, user_email
from core.errors import error_response
from core.throttles import BILLING_THROTTLES

from . import config, stripe_api, webhooks
from .models import CANCELLABLE_STATUSES, CLOSED_STATUSES, PAYMENT_PENDING_STATUSES, StripeEvent, Subscription

logger = logging.getLogger(__name__)


def _site_url(request) -> str:
    return config.site_url() or request.build_absolute_uri("/").rstrip("/")


def _not_configured():
    return error_response("Paiement non configuré sur ce serveur.", "billing_not_configured", 503)


def _unavailable():
    return error_response("Stripe ne répond pas pour le moment.", "billing_unavailable", 502)


def _refresh_from_stripe(row: Subscription) -> Subscription:
    """
    Avant un nouveau paiement : un abonnement encore ouvert chez Stripe (webhook pas encore arrivé, ou perdu) est
    recopié en base. Évite un second abonnement, donc un double paiement, après un retour de Stripe trop rapide.
    """
    for data in stripe_api.list_subscriptions(row.stripe_customer_id):
        if data.get("status") not in CLOSED_STATUSES:
            with transaction.atomic():
                return webhooks.apply_subscription(data.get("id", ""), data=data) or row
    return row


@api_view(["POST"])
@permission_classes([SignedIn])  # membres : c'est pour eux
@throttle_classes(BILLING_THROTTLES)
def checkout(request):
    if not config.is_configured():
        return _not_configured()
    user = request.user
    row = Subscription.objects.filter(user=user).first()
    if row is not None and not row.is_paid():
        try:
            row = _refresh_from_stripe(row)
        except stripe_api.StripeUnavailable:
            return _unavailable()
    if row is not None and row.is_paid():
        return error_response("Ton abonnement est déjà actif.", "already_subscribed", 409)
    if row is not None and row.status in PAYMENT_PENDING_STATUSES:
        return error_response(
            "Un paiement de ton abonnement est en attente : mets à jour ton moyen de paiement.", "payment_pending", 409
        )
    try:
        if row is None:
            customer = stripe_api.create_customer(user_email(user), user.pk)
            try:
                row = Subscription.objects.create(user=user, stripe_customer_id=customer["id"])
            except IntegrityError:  # deux clics en même temps : on garde la ligne déjà créée
                row = Subscription.objects.get(user=user)
        site = _site_url(request)
        params = {
            "mode": "subscription",
            "customer": row.stripe_customer_id,
            "client_reference_id": str(user.pk),
            "line_items": [{"price": config.price_id(), "quantity": 1}],
            "subscription_data": {"metadata": {"user_id": str(user.pk)}},
            "success_url": f"{site}/abonnement?checkout=success",
            "cancel_url": f"{site}/abonnement?checkout=cancel",
        }
        if config.trial_days() and not row.trial_used:
            params["subscription_data"]["trial_period_days"] = config.trial_days()
        session = stripe_api.create_checkout_session(params)
    except stripe_api.StripeUnavailable:
        return _unavailable()
    return JsonResponse({"url": session["url"]})


@api_view(["POST"])
@permission_classes([SignedIn])
@throttle_classes(BILLING_THROTTLES)
def portal(request):
    """
    Portail client Stripe. Corps facultatif {"flow": "cancel"} : directement l'écran de résiliation de l'abonnement
    en cours (résiliation en ligne, article L215-1-1 du code de la consommation), puis retour sur
    /abonnement?resiliation=ok.
    """
    if not config.is_configured():
        return _not_configured()
    flow = request.data.get("flow", "") if isinstance(request.data, dict) else ""
    if flow not in ("", "cancel"):
        return error_response("Parcours du portail inconnu.", "invalid_flow", 400)
    row = Subscription.objects.filter(user=request.user).first()
    if row is None:
        return error_response("Aucun abonnement à gérer.", "no_customer", 409)
    site = _site_url(request)
    flow_data = None
    if flow == "cancel":
        if not row.stripe_subscription_id or row.status not in CANCELLABLE_STATUSES or row.cancel_at_period_end:
            return error_response("Aucun abonnement en cours à résilier.", "nothing_to_cancel", 409)
        flow_data = {
            "type": "subscription_cancel",
            "subscription_cancel": {"subscription": row.stripe_subscription_id},
            "after_completion": {"type": "redirect", "redirect": {"return_url": f"{site}/abonnement?resiliation=ok"}},
        }
    try:
        session = stripe_api.create_portal_session(row.stripe_customer_id, f"{site}/abonnement", flow_data)
    except stripe_api.StripeUnavailable:
        return _unavailable()
    return JsonResponse({"url": session["url"]})


@csrf_exempt  # appelé par Stripe, sans session : la signature remplace le jeton CSRF
@require_POST
def webhook(request):
    if not config.is_configured():
        return HttpResponse(status=503)
    try:
        event = stripe_api.construct_event(request.body, request.META.get("HTTP_STRIPE_SIGNATURE", ""))
    except (ValueError, stripe.SignatureVerificationError):
        logger.warning("Webhook Stripe refusé : signature ou contenu non valable")
        return HttpResponseBadRequest()
    if event.get("type") not in webhooks.HANDLED:
        return HttpResponse(status=200)  # événement non utilisé : accusé de réception, rien d'autre
    try:
        with transaction.atomic():
            _, created = StripeEvent.objects.get_or_create(event_id=event["id"], defaults={"type": event["type"]})
            if not created:
                return HttpResponse(status=200)  # déjà traité : Stripe l'a renvoyé
            outcome = webhooks.handle(event)
    except stripe_api.StripeUnavailable:
        # Rien n'est gardé (transaction annulée) : Stripe renverra l'événement plus tard
        logger.warning("Webhook Stripe %s : Stripe injoignable, à réessayer", event.get("type"))
        return HttpResponseServerError()
    logger.info("Webhook Stripe %s : %s", event.get("type"), outcome)
    return HttpResponse(status=200)
