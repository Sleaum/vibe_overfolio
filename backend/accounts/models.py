from django.conf import settings
from django.db import models


class GoogleAccount(models.Model):
    """
    Compte Google rattaché à un utilisateur Django (connexion « Continuer avec Google »).

    L'utilisateur est retrouvé par `sub`, l'identifiant Google stable du compte, jamais par l'e-mail
    (une adresse peut changer ou être réattribuée). E-mail, nom et photo sont remis à jour à chaque connexion.
    """

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="google_account")
    sub = models.CharField(max_length=255, unique=True)
    email = models.EmailField(max_length=320)
    name = models.CharField(max_length=255, blank=True, default="")
    picture = models.URLField(max_length=1000, blank=True, default="")
    # Mode 3 de la page GoogleSheet : jeton de rafraîchissement Google (scope drive.file), chiffré (accounts/drive.py).
    # Jamais renvoyé au navigateur ; vide = accès non accordé ou retiré.
    drive_refresh_token = models.TextField(blank=True, default="")
    drive_authorized_at = models.DateTimeField(null=True, blank=True)
    # Dernière requête du compte, à la minute près (accounts/middleware.py) : page Admin du propriétaire (ownerpanel)
    last_seen = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "compte Google"
        verbose_name_plural = "comptes Google"

    def __str__(self):
        return self.email


class Access(models.Model):
    """
    Exception d'accès décidée par le propriétaire du site (commande `manage.py access`, core/access.py) :
    accès complet gratuit, avec ou sans date de fin, ou blocage.

    Rattachée au compte (`user`) dès qu'il existe. Pour une adresse qui ne s'est encore jamais connectée, elle attend
    sous son `email` (en minuscules, `user` vide) et se rattache au compte à sa première connexion avec Google,
    qui exige une adresse vérifiée. Sans ligne ici, un compte connecté est « membre » (core/access.py).
    """

    FREE = "free"
    BLOCKED = "blocked"
    STATUSES = [(FREE, "accès gratuit"), (BLOCKED, "bloqué")]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="access_override"
    )
    email = models.EmailField(max_length=320, blank=True, default="")  # adresse de la décision (minuscules)
    status = models.CharField(max_length=10, choices=STATUSES)
    until = models.DateField(null=True, blank=True)  # accès gratuit : dernier jour inclus ; vide = sans fin
    note = models.CharField(max_length=200, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "accès"
        verbose_name_plural = "accès"
        constraints = [
            # Une seule décision en attente par adresse
            models.UniqueConstraint(fields=["email"], condition=models.Q(user__isnull=True), name="uniq_access_pending_email"),
            models.CheckConstraint(condition=models.Q(user__isnull=False) | ~models.Q(email=""), name="access_user_or_email"),
        ]

    def __str__(self):
        return f"{self.email or self.user} : {self.get_status_display()}"


class AccessLog(models.Model):
    """
    Historique des droits : qui, quoi, quand, d'où (commande, migration, Stripe). Jamais modifié, sauf à la
    suppression d'un compte (RGPD) : l'adresse de ses lignes est alors effacée.
    """

    GRANT = "grant"
    REVOKE = "revoke"
    BLOCK = "block"
    UNBLOCK = "unblock"
    CLAIM = "claim"
    DELETE = "delete"
    ACTIONS = [
        (GRANT, "accès gratuit accordé"),
        (REVOKE, "accès gratuit retiré"),
        (BLOCK, "bloqué"),
        (UNBLOCK, "débloqué"),
        (CLAIM, "décision rattachée au compte"),
        (DELETE, "compte supprimé"),
    ]
    COMMAND = "command"
    MIGRATION = "migration"
    LOGIN = "login"
    ORIGINS = [(COMMAND, "commande access"), (MIGRATION, "migration"), (LOGIN, "connexion")]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    email = models.CharField(max_length=320, blank=True, default="")
    action = models.CharField(max_length=10, choices=ACTIONS)
    origin = models.CharField(max_length=10, choices=ORIGINS)
    note = models.CharField(max_length=200, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "historique des droits"
        verbose_name_plural = "historique des droits"
        ordering = ["-created_at", "-pk"]

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.email} : {self.get_action_display()}"
