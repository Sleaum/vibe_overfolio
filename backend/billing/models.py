from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

# Statuts d'abonnement Stripe qui donnent l'accès complet (core/access.py).
PAID_STATUSES = {"active", "trialing"}

# past_due : le renouvellement (ou le premier paiement après l'essai) a échoué et Stripe retente. Stripe a déjà
# avancé la période d'un an : l'accès reste seulement pendant ce délai après le début de la période impayée, le temps
# des nouvelles tentatives. Ensuite Stripe arrête l'abonnement (réglage du tableau de bord) et le webhook le note.
PAST_DUE_GRACE = timedelta(days=14)

# Abonnement encore ouvert chez Stripe avec une facture impayée : le compte règle sa carte dans le portail (Stripe
# retente alors le paiement) au lieu d'ouvrir un second abonnement.
PAYMENT_PENDING_STATUSES = {"past_due", "unpaid"}

# Abonnement terminé chez Stripe : un nouveau paiement peut en ouvrir un autre.
CLOSED_STATUSES = {"canceled", "incomplete_expired"}

# Abonnement que l'on peut encore résilier (bouton « Résilier mon abonnement », billing/views.py).
CANCELLABLE_STATUSES = {"trialing", "active", "past_due", "unpaid"}


class Subscription(models.Model):
    """
    Abonnement Stripe d'un compte. Écrit uniquement par le webhook (billing/webhooks.py), d'après l'abonnement relu
    chez Stripe ; la session de paiement ne fait que créer la ligne avec le client Stripe. Aucune donnée de carte :
    Stripe garde tout, Overfolio n'a que des identifiants.
    """

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscription")
    stripe_customer_id = models.CharField(max_length=255, unique=True)  # cus_…
    stripe_subscription_id = models.CharField(max_length=255, blank=True, default="", db_index=True)  # sub_…
    status = models.CharField(max_length=30, blank=True, default="")  # active, trialing, past_due, canceled…
    price_id = models.CharField(max_length=255, blank=True, default="")
    current_period_start = models.DateTimeField(null=True, blank=True)  # début de la période en cours
    current_period_end = models.DateTimeField(null=True, blank=True)  # fin de la période en cours (ou de l'essai)
    trial_end = models.DateTimeField(null=True, blank=True)
    trial_used = models.BooleanField(default=False)  # un seul essai gratuit par compte
    cancel_at_period_end = models.BooleanField(default=False)  # résilié : s'arrête à current_period_end
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "abonnement"
        verbose_name_plural = "abonnements"

    def __str__(self):
        return f"{self.user} : {self.status or 'aucun'}"

    def is_paid(self, now=None) -> bool:
        if self.status in PAID_STATUSES:
            return True
        if self.status == "past_due" and self.current_period_start:
            return (now or timezone.now()) <= self.current_period_start + PAST_DUE_GRACE
        return False


class StripeEvent(models.Model):
    """Événements de webhook déjà traités : un événement renvoyé par Stripe n'est appliqué qu'une fois."""

    event_id = models.CharField(max_length=255, unique=True)  # evt_…
    type = models.CharField(max_length=100)
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "événement Stripe"
        verbose_name_plural = "événements Stripe"
        ordering = ["-received_at"]

    def __str__(self):
        return f"{self.event_id} ({self.type})"
