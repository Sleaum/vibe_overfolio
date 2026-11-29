"""
Supprime les données « du site » : celles sans propriétaire, gardées du temps où le site marchait sans connexion.

    python manage.py delete_site_data            liste ce qui sera supprimé, puis demande confirmation
    python manage.py delete_site_data --dry-run  liste seulement
    python manage.py delete_site_data --noinput  supprime sans demander (script)

Le site est réservé aux comptes connectés : plus personne ne voit ces données. Sont supprimés la configuration
GoogleSheet du site, ses tables recopiées (et leurs lignes), son historique de portfolio et son profil.
Les données des comptes et les taux de change (communs) ne sont pas touchés. Suppression définitive.
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from googlesheet.models import SheetConfig, SheetRow, SheetTable
from profiles.models import Profile
from wealth.models import PortfolioDay


def site_querysets():
    """Données sans propriétaire, dans l'ordre de suppression (les lignes avant leurs tables)."""
    return [
        ("lignes des tables du site", SheetRow.objects.filter(table__user__isnull=True)),
        ("tables du site", SheetTable.objects.filter(user__isnull=True)),
        ("jours de portfolio du site", PortfolioDay.objects.filter(user__isnull=True)),
        ("configuration GoogleSheet du site", SheetConfig.objects.filter(user__isnull=True)),
        ("profil du site", Profile.objects.filter(user__isnull=True)),
    ]


class Command(BaseCommand):
    help = "Supprime définitivement les données du site sans compte (configuration, tables, historique, profil)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Liste ce qui serait supprimé, sans rien supprimer.")
        parser.add_argument("--noinput", action="store_true", help="Supprime sans demander de confirmation.")

    def handle(self, *args, **options):
        counts = [(label, queryset.count()) for label, queryset in site_querysets()]
        if not any(count for _, count in counts):
            self.stdout.write("Aucune donnée du site : rien à supprimer.")
            return
        for label, count in counts:
            self.stdout.write(f"  {label} : {count}")
        if options["dry_run"]:
            self.stdout.write("Simulation : rien n'a été supprimé.")
            return
        if not options["noinput"]:
            answer = input("Supprimer définitivement ces données ? Les comptes ne sont pas touchés. Tape « oui » : ")
            if answer.strip().lower() != "oui":
                self.stdout.write("Annulé : rien n'a été supprimé.")
                return
        with transaction.atomic():
            for _, queryset in site_querysets():
                queryset.delete()
        self.stdout.write(self.style.SUCCESS("Données du site supprimées."))
