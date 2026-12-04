"""
Feuilles de démo écrites en base, pour que les graphiques les lisent exactement comme une vraie feuille
(GET /api/demo/<profil>/data/<onglet>/ : mêmes calculs que GET /api/data/<onglet>/, wealth/views.py).

Chaque profil a son propriétaire : un compte Django à part (`demo-<profil>`), inactif, sans mot de passe utilisable ni
compte Google. Il ne peut pas se connecter, n'apparaît pas dans la page Admin (qui ne compte que les comptes Google)
et ne sert qu'à ranger les tables du profil (SheetTable.user), à côté de celles du site et des vrais comptes.

Les tables sont écrites à la première demande, puis refaites au premier passage de chaque mois (leurs relevés suivent
le calendrier) ou quand les profils changent (profiles.VERSION). Ensuite, comme après une synchronisation, le signal
tables_synced laisse wealth calculer les devises et le total du jour.
"""
import datetime
from typing import Optional

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from googlesheet.models import SheetTable
from googlesheet.signals import tables_synced
from googlesheet.sync import save_table

from .profiles import Profile, VERSION, build_tables

USERNAME_PREFIX = "demo-"


def is_demo_user(user) -> bool:
    return bool(user is not None and (getattr(user, "username", "") or "").startswith(USERNAME_PREFIX) and not user.is_active)


def source_of(profile: Profile, today: datetime.date) -> str:
    """Origine écrite sur les tables (SheetTable.source) : profil, version des profils et mois des relevés."""
    return f"demo:{profile.id}:v{VERSION}:{today:%Y-%m}"


def _demo_user(profile: Profile):
    user, created = get_user_model().objects.get_or_create(
        username=f"{USERNAME_PREFIX}{profile.id}", defaults={"is_active": False}
    )
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
    return user


def demo_owner(profile: Profile, today: Optional[datetime.date] = None):
    """Propriétaire des tables du profil, avec des tables à jour pour le mois de `today` (aujourd'hui par défaut)."""
    today = today or timezone.localdate()
    source = source_of(profile, today)
    user = _demo_user(profile)
    if _up_to_date(user, source):
        return user
    with transaction.atomic():
        # Verrou sur le compte du profil : deux premières visites en même temps n'écrivent les tables qu'une fois
        user = get_user_model().objects.select_for_update().get(pk=user.pk)
        if _up_to_date(user, source):
            return user
        tables = build_tables(profile, today)
        for name, (columns, rows) in tables.items():
            save_table(name, 1, columns, rows, source, user)
        SheetTable.objects.filter(user=user).exclude(name__in=tables).delete()
    # Comme après une synchronisation (googlesheet/sync.py) : devises et total du jour (wealth/signals.py)
    tables_synced.send(sender=SheetTable, owner=user, tabs=list(tables))
    return user


def _up_to_date(user, source: str) -> bool:
    tables = SheetTable.objects.filter(user=user)
    return tables.exists() and not tables.exclude(source=source).exists()
