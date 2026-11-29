"""
Appels à Stripe, regroupés ici (les tests les remplacent). Chaque fonction renvoie un dictionnaire simple.
Bibliothèque officielle `stripe`, client explicite (StripeClient) : la clé n'est jamais mise dans une variable globale.
"""
import stripe

from . import config


class StripeUnavailable(Exception):
    """Stripe refuse ou ne répond pas : rien n'a été fait de notre côté."""


def _client():
    return stripe.StripeClient(config.secret_key(), max_network_retries=2)


def _plain(obj):
    return obj.to_dict() if hasattr(obj, "to_dict") else dict(obj)


def _call(fn, *args, **kwargs):
    try:
        return _plain(fn(*args, **kwargs))
    except stripe.StripeError as exc:
        # Ni la clé ni le corps de la réponse dans le message : seulement le type d'erreur
        raise StripeUnavailable(exc.__class__.__name__) from None


def create_customer(email: str, user_id: int) -> dict:
    return _call(_client().v1.customers.create, params={"email": email, "metadata": {"user_id": str(user_id)}})


def create_checkout_session(params: dict) -> dict:
    return _call(_client().v1.checkout.sessions.create, params=params)


def create_portal_session(customer_id: str, return_url: str, flow_data: dict | None = None) -> dict:
    """Portail client ; `flow_data` mène directement à un parcours (par exemple la résiliation)."""
    params = {"customer": customer_id, "return_url": return_url}
    if flow_data:
        params["flow_data"] = flow_data
    return _call(_client().v1.billing_portal.sessions.create, params=params)


def retrieve_subscription(subscription_id: str) -> dict:
    return _call(_client().v1.subscriptions.retrieve, subscription_id)


def list_subscriptions(customer_id: str) -> list[dict]:
    """Abonnements du client chez Stripe, terminés compris (les plus récents d'abord)."""
    page = _call(_client().v1.subscriptions.list, params={"customer": customer_id, "status": "all", "limit": 10})
    return list(page.get("data") or [])


def retrieve_price(price_id: str) -> dict:
    return _call(_client().v1.prices.retrieve, price_id)


def list_webhook_endpoints() -> list[dict]:
    page = _call(_client().v1.webhook_endpoints.list, params={"limit": 100})
    return list(page.get("data") or [])


def default_portal_configuration() -> dict | None:
    """Réglages du portail client enregistrés dans le tableau de bord (None s'il n'a jamais été enregistré)."""
    page = _call(_client().v1.billing_portal.configurations.list, params={"is_default": True, "limit": 1})
    data = page.get("data") or []
    return data[0] if data else None


def delete_customer(customer_id: str) -> dict:
    """Supprime le client chez Stripe : ses abonnements en cours sont résiliés aussitôt."""
    return _call(_client().v1.customers.delete, customer_id)


def construct_event(payload: bytes, signature: str) -> dict:
    """Événement du webhook, après vérification de la signature (stripe.SignatureVerificationError sinon)."""
    return _plain(stripe.Webhook.construct_event(payload, signature, config.webhook_secret()))
