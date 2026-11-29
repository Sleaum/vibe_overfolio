"""
Réglages Stripe, lus dans le .env (jamais ailleurs). Sans dépendance à Django : settings.py s'en sert au démarrage.

  STRIPE_SECRET_KEY      clé secrète (sk_test_… pour essayer, sk_live_… en réel). Secret.
  STRIPE_WEBHOOK_SECRET  secret de signature du webhook (whsec_…). Secret.
  STRIPE_PRICE_ID        prix de l'abonnement créé dans Stripe (price_…) : le seul prix accepté, jamais envoyé par
                         le navigateur.
  STRIPE_TRIAL_DAYS      jours d'essai gratuit au premier abonnement d'un compte (30 par défaut ; 0 : sans essai).
  SITE_URL               adresse publique du site (https://overfolio.duckdns.org), pour les retours depuis Stripe.
                         docker-compose.https.yml la tire de DOMAIN. Vide : l'adresse de la requête (développement).
"""
import os

LIVE_PREFIXES = ("sk_live_", "rk_live_")


def secret_key() -> str:
    return os.getenv("STRIPE_SECRET_KEY", "").strip()


def webhook_secret() -> str:
    return os.getenv("STRIPE_WEBHOOK_SECRET", "").strip()


def price_id() -> str:
    return os.getenv("STRIPE_PRICE_ID", "").strip()


def trial_days() -> int:
    try:
        return max(0, min(730, int(os.getenv("STRIPE_TRIAL_DAYS", "30"))))
    except ValueError:
        return 30


def site_url() -> str:
    return os.getenv("SITE_URL", "").strip().rstrip("/")


def is_configured() -> bool:
    """Les trois réglages sont là : le paiement est proposé."""
    return bool(secret_key() and webhook_secret() and price_id())


def is_live() -> bool:
    return secret_key().startswith(LIVE_PREFIXES)


def unsafe_mode_message(debug: bool) -> str:
    """Message d'erreur si la configuration est dangereuse (clé réelle avec DEBUG), sinon ''."""
    if debug and is_live():
        return (
            "STRIPE_SECRET_KEY est une clé réelle (sk_live_…) alors que DEBUG=True : refus de démarrer. "
            "En développement, utilise une clé de test (sk_test_…) ; en production, DEBUG=False."
        )
    return ""
