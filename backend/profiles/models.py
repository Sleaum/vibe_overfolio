from django.conf import settings
from django.db import models


class Profile(models.Model):
    """
    Réglages d'une personne, gardés en base (couleurs des types d'actifs, mode clair ou sombre, devises, cible…).

    Un profil par compte connecté, créé au premier appel (`current_profile` dans services.py). Le profil sans
    utilisateur (`user` vide) est celui du site : l'API exigeant une connexion, il ne sert plus qu'aux tests.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    # Couleur choisie par type d'actif : {"crypto": "#f9ab00", …} (type en minuscules)
    asset_colors = models.JSONField(default=dict, blank=True)
    # Mode clair ou sombre choisi avec le bouton de l'en-tête ; vide = suivre le réglage du système
    theme = models.CharField(max_length=10, blank=True, default="", choices=[("light", "clair"), ("dark", "sombre")])
    # Devises affichées dans « Patrimoine par devise » : ["EUR", "USD"…] ; vide = toutes celles disponibles
    chart_currencies = models.JSONField(default=list, blank=True)
    # Devise d'affichage des pages Charts et Simulation (menu de l'en-tête) : code ISO ; vide = euro.
    # Gardée ici pour un compte connecté ; un visiteur la garde dans son navigateur (lib/preferences.js).
    display_currency = models.CharField(max_length=3, blank=True, default="")
    # Périodes de la page Volatility, en mois : [1, 3, 12…] ; vide = 1 mois, 3 mois et 1 an.
    # Gardées ici pour un compte connecté ; un visiteur les garde dans son navigateur (lib/preferences.js).
    volatility_months = models.JSONField(default=list, blank=True)
    # Périodes du graphique « Variation des prix par sous-type » de Snapshot, en jours : [30, 90, 365…] ; vide = défaut
    performance_days = models.JSONField(default=list, blank=True)
    # Cible de la page Models > Target : {"year": 2040, "basis": "types" ou "classes", "types": {type: %},
    # "classes": {classe: %}, "monthly": versement mensuel, "monthlyEnd": dernière année des versements, "rate": intérêt
    # composé moyen en % par an, "withdrawal": retrait par an, "withdrawalStart": première année des retraits,
    # "withdrawalGrowth": hausse des retraits en % par an} (chaque valeur peut être null) ; vide = rien de réglé.
    # Validée par _clean_target (views.py).
    model_target = models.JSONField(default=dict, blank=True)
    # Bouton Privacy (montants masqués), dans le menu du compte : gardé ici pour un compte connecté ; un visiteur le
    # garde dans son navigateur (lib/preferences.js)
    privacy = models.BooleanField(default=False)
    # Langue du site (fr, en, th), dans le menu du compte ; vide = langue du navigateur. Gardée ici pour un compte
    # connecté ; un visiteur la garde dans son navigateur (lib/preferences.js)
    language = models.CharField(max_length=5, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "profil"
        verbose_name_plural = "profils"

    @classmethod
    def site_profile(cls):
        """Profil du site (sans utilisateur) : celui des visiteurs non connectés."""
        return cls.objects.filter(user__isnull=True).order_by("pk").first() or cls.objects.create()

    @classmethod
    def copy_site_profile(cls, user):
        """Profil d'un nouveau compte : reprend une fois les réglages du profil du site, s'il en reste un."""
        site = cls.objects.filter(user__isnull=True).order_by("pk").first()  # jamais recréé (delete_site_data)
        if site is None:
            return cls.objects.get_or_create(user=user)[0]
        profile, _ = cls.objects.update_or_create(
            user=user,
            defaults={
                "asset_colors": dict(site.asset_colors or {}),
                "theme": site.theme,
                "chart_currencies": list(site.chart_currencies or []),
            },
        )
        return profile

    def __str__(self):
        return f"Profil de {self.user}" if self.user_id else "Profil du site"
