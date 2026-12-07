from django.core.management.base import BaseCommand

from benchmarks.yahoo import BENCHMARKS, update_benchmarks


class Command(BaseCommand):
    help = "Ajoute les cours manquants des ETF de comparaison de la page Performance (Yahoo Finance)."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="interroge Yahoo même si les cours semblent à jour")

    def handle(self, *args, **options):
        update = update_benchmarks(force=options["force"])
        for key, item in BENCHMARKS.items():
            symbol = item["symbol"]
            if symbol in update.errors:
                self.stderr.write(self.style.WARNING(f"{symbol} : {update.errors[symbol]} (les cours en base restent utilisés)"))
            else:
                self.stdout.write(f"{symbol} : {update.added.get(symbol, 0)} cours ajoutés")
