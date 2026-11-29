"""
Traitement des événements Stripe (POST /api/billing/webhook/, billing/views.py).

L'événement dit seulement quoi relire : l'état de l'abonnement est toujours relu chez Stripe (retrieve_subscription),
jamais pris dans le corps reçu. Le compte est retrouvé par le client Stripe enregistré à la création de la session de
paiement (Subscription.stripe_customer_id) ; client_reference_id (identifiant interne du compte) doit lui correspondre.

Événements traités : checkout.session.completed, customer.subscription.created / updated / deleted, invoice.paid,
invoice.payment_failed. Les autres sont ignorés (réponse 200, Stripe n'insiste pas).
"""
import logging
from datetime import datetime, timezone as dt_timezone

from . import stripe_api
from .models import Subscription

logger = logging.getLogger(__name__)

SUBSCRIPTION_EVENTS = {"customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"}
INVOICE_EVENTS = {"invoice.paid", "invoice.payment_failed"}
HANDLED = {"checkout.session.completed", *SUBSCRIPTION_EVENTS, *INVOICE_EVENTS}


def _ref(value):
    """Identifiant Stripe, que le champ soit l'identifiant seul ou l'objet développé."""
    if isinstance(value, dict):
        return value.get("id") or ""
    return value or ""


def _date(timestamp):
    return datetime.fromtimestamp(int(timestamp), tz=dt_timezone.utc) if timestamp else None


def _invoice_subscription(invoice: dict) -> str:
    """Abonnement d'une facture : invoice.parent.subscription_details (API récente), sinon invoice.subscription."""
    details = ((invoice.get("parent") or {}).get("subscription_details") or {})
    return _ref(details.get("subscription")) or _ref(invoice.get("subscription"))


def apply_subscription(subscription_id: str, expected_user_id=None, data=None) -> Subscription | None:
    """
    Relit l'abonnement chez Stripe et l'enregistre sur la ligne du client. None si le client n'est pas connu.
    `data` : abonnement déjà lu chez Stripe par l'appelant (jamais un contenu reçu de l'extérieur).
    À appeler dans une transaction (la ligne est verrouillée).
    """
    if data is None:
        data = stripe_api.retrieve_subscription(subscription_id)
    customer_id = _ref(data.get("customer"))
    row = Subscription.objects.select_for_update().filter(stripe_customer_id=customer_id).first()
    if row is None:
        logger.warning("Abonnement Stripe d'un client inconnu : ignoré")
        return None
    if expected_user_id is not None and str(row.user_id) != str(expected_user_id):
        logger.warning("client_reference_id ne correspond pas au client Stripe : ignoré")
        return None
    items = ((data.get("items") or {}).get("data") or [{}])
    item = items[0] if items else {}
    # Période : sur l'élément de l'abonnement depuis 2025, à la racine avant
    period_start = data.get("current_period_start") or item.get("current_period_start")
    period_end = data.get("current_period_end") or item.get("current_period_end")
    row.stripe_subscription_id = data.get("id") or subscription_id
    row.status = data.get("status") or ""
    row.price_id = _ref((item.get("price") or {}))
    row.current_period_start = _date(period_start)
    row.current_period_end = _date(period_end)
    row.trial_end = _date(data.get("trial_end"))
    row.trial_used = row.trial_used or bool(data.get("trial_end"))
    row.cancel_at_period_end = bool(data.get("cancel_at_period_end"))
    row.save()
    return row


def handle(event: dict) -> str:
    """Applique un événement déjà vérifié. Renvoie ce qui a été fait (pour le journal), sans donnée personnelle."""
    kind = event.get("type", "")
    obj = (event.get("data") or {}).get("object") or {}
    if kind == "checkout.session.completed":
        if obj.get("mode") != "subscription" or not obj.get("subscription"):
            return "ignored"
        row = apply_subscription(_ref(obj["subscription"]), expected_user_id=obj.get("client_reference_id"))
        return "applied" if row else "unknown_customer"
    if kind in SUBSCRIPTION_EVENTS:
        return "applied" if apply_subscription(_ref(obj.get("id"))) else "unknown_customer"
    if kind in INVOICE_EVENTS:
        subscription_id = _invoice_subscription(obj)
        if not subscription_id:
            return "ignored"
        return "applied" if apply_subscription(subscription_id) else "unknown_customer"
    return "ignored"
