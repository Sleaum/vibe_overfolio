"""
La configuration Google Sheet est lue une seule fois par requête (config.load_settings), puis passée telle quelle.
Avant : 3 à 5 lectures de googlesheet_sheetconfig par requête (une par appel à access_mode, sheet_id, doc_name…).
"""
import json
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from core.testing import SignedInTestCase

from . import config
from .models import SheetConfig
from .tests import PUBLIC_SHEET, fake_download, xlsx_bytes


def config_reads(queries):
    return sum(1 for q in queries if q["sql"].lstrip().upper().startswith("SELECT") and "googlesheet_sheetconfig" in q["sql"])


# Cache en mémoire : le cache partagé (table django_cache) ajouterait ses requêtes, celles des limites de requêtes
@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class OneConfigReadTests(SignedInTestCase):
    sheet = PUBLIC_SHEET
    def setUp(self):
        super().setUp()
        cache.clear()
        # Taux BCE : rien à télécharger pendant ces tests (le nombre de requêtes ne dépend pas du réseau)
        patcher = mock.patch("wealth.currencies.update_rates", return_value=mock.Mock(latest=None, error=None))
        patcher.start()
        self.addCleanup(patcher.stop)

    def count(self, call):
        with CaptureQueriesContext(connection) as context:
            response = call()
        return response, context.captured_queries

    def test_load_settings_is_one_query_and_its_properties_none(self):
        with self.assertNumQueries(1):
            settings = config.load_settings(self.user)
            (settings.mode, settings.sheet_id, settings.doc_name, settings.tabs, settings.source)

    def test_get_sheet_config(self):
        # Avant : 3 lectures de la configuration (saved_config, current_values, compte de service proposé). Les autres
        # requêtes sont celles de la session et des droits du compte.
        response, queries = self.count(lambda: self.client.get("/api/sheet-config/"))
        self.assertEqual(response.json()["source"], "page")
        self.assertEqual(config_reads(queries), 1)

    def test_sync(self):
        # Avant : 25 requêtes, dont 5 lectures de la configuration. Après : 1 lecture ; les 20 autres sont l'écriture
        # de l'onglet (table, lignes), le calcul des devises et le total du jour de portfolio.
        with fake_download(xlsx_bytes()):
            response, queries = self.count(lambda: self.client.post("/api/data/sync/"))
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(config_reads(queries), 1)
        self.assertLessEqual(len(queries), 30)  # écriture de l'onglet, devises, total du jour, session et droits

    def test_every_route_reads_the_config_at_most_once(self):
        values = self.client.get("/api/sheet-config/").json()["values"]
        routes = [
            ("GET tabs", lambda: self.client.get("/api/sheet-config/tabs/")),
            ("POST sync d'un onglet", lambda: self.client.post("/api/data/portfolio/sync/")),
            ("GET data", lambda: self.client.get("/api/data/")),
            ("PUT config", lambda: self.client.put("/api/sheet-config/", json.dumps(values), content_type="application/json")),
            ("PUT tabs", lambda: self.client.put("/api/sheet-config/tabs/", json.dumps({"sync_tabs": "portfolio"}), content_type="application/json")),
            ("DELETE config", lambda: self.client.delete("/api/sheet-config/")),
        ]
        with fake_download(xlsx_bytes()):
            for name, call in routes:
                response, queries = self.count(call)
                self.assertLess(response.status_code, 300, name)
                self.assertLessEqual(config_reads(queries), 1, name)
            response, queries = self.count(lambda: self.client.get("/api/sheet-config/"))
        self.assertEqual(response.json()["mode"], "none")  # effacée par la dernière route
        self.assertEqual(config_reads(queries), 1)
