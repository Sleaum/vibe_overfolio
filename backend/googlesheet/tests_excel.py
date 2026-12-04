"""Mode 3 de la page GoogleSheet : fichier Excel importé depuis l'ordinateur (services.check_excel_file, config.save_excel, POST /api/sheet-config/excel/)."""
import io
import zipfile
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from core.tests_access import account
from fx.ecb import Update

from . import config, services
from .models import SheetConfig, SheetTable, SheetWorkbook
from .sync import sync_sheets
from .tests import xlsx_bytes

URL = "/api/sheet-config/excel/"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
NO_RATES = mock.patch("wealth.currencies.update_rates", return_value=Update())


def upload(content=None, name="Mon patrimoine.xlsx"):
    return SimpleUploadedFile(name, xlsx_bytes() if content is None else content, content_type=XLSX)


class CheckExcelFileTests(TestCase):
    def assert_refused(self, content, code):
        with self.assertRaises(services.ExcelFileError) as caught:
            services.check_excel_file(content)
        self.assertEqual(caught.exception.code, code)
        self.assertEqual(caught.exception.status, 400)

    def test_workbook_is_opened(self):
        self.assertEqual(services.check_excel_file(xlsx_bytes()).worksheet_titles(), ["portfolio", "budget"])

    def test_refused_files(self):
        self.assert_refused(b"", "excel_file_required")
        self.assert_refused(b"\xd0\xcf\x11\xe0 ancien .xls", "excel_not_xlsx")
        self.assert_refused("Date;Asset\n2026-11-14;fiat\n".encode(), "excel_not_xlsx")  # un .csv
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:  # une archive zip, mais pas un classeur (.ods, .docx…)
            archive.writestr("content.xml", "<office/>")
        self.assert_refused(buffer.getvalue(), "excel_not_xlsx")
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("xl/workbook.xml", "pas du xml")
        self.assert_refused(buffer.getvalue(), "excel_unreadable")

    def test_size_limits(self):
        with mock.patch.object(services, "EXCEL_MAX_BYTES", 100):
            self.assert_refused(xlsx_bytes(), "excel_too_big")
        with mock.patch.object(services, "EXCEL_MAX_UNZIPPED", 100):
            self.assert_refused(xlsx_bytes(), "excel_too_big")


class SaveExcelTests(TestCase):
    def test_excel_mode_keeps_the_tabs_and_the_file(self):
        config.save_tabs("portfolio, budget")
        settings = config.save_excel("C:\\Users\\moi\\patrimoine.xlsx", xlsx_bytes())
        self.assertEqual((settings.mode, settings.doc_name, settings.document), ("excel", "patrimoine.xlsx", "excel"))
        self.assertEqual(settings.tabs, ["portfolio", "budget"])
        workbook = SheetWorkbook.objects.get(user=None)
        self.assertEqual((workbook.name, workbook.size), ("patrimoine.xlsx", len(xlsx_bytes())))
        self.assertEqual(config.public_view(settings)["excel"]["name"], "patrimoine.xlsx")
        self.assertNotIn("content", config.public_view(settings)["excel"])

    def test_a_new_import_replaces_the_file(self):
        config.save_excel("janvier.xlsx", xlsx_bytes())
        config.save_excel("février.xlsx", xlsx_bytes())
        self.assertEqual(list(SheetWorkbook.objects.values_list("name", flat=True)), ["février.xlsx"])

    def test_other_modes_and_reset_delete_the_file(self):
        config.save_excel("patrimoine.xlsx", xlsx_bytes())
        settings = config.save({"sheet_id": "id-public"})
        self.assertEqual(settings.mode, "public_link")
        self.assertFalse(SheetWorkbook.objects.exists())
        self.assertIsNone(config.public_view(settings)["excel"])
        config.save_excel("patrimoine.xlsx", xlsx_bytes())
        config.reset()
        self.assertFalse(SheetWorkbook.objects.exists())

    def test_excel_mode_without_file(self):
        SheetConfig.objects.create(method="excel", doc_name="", sync_tabs="portfolio")
        self.assertEqual(config.load_settings().mode, "none")
        SheetConfig.objects.update(doc_name="perdu.xlsx")
        with self.assertRaises(services.SheetNotFound) as caught:
            services.open_spreadsheet(config.load_settings())
        self.assertEqual(caught.exception.code, "excel_file_missing")

    def test_stored_file_is_read_like_a_sheet(self):
        settings = config.save_excel("patrimoine.xlsx", xlsx_bytes())
        with NO_RATES:
            results = sync_sheets(settings, tabs=["portfolio", "absent"])
        self.assertEqual([(r.ok, r.code) for r in results], [(True, ""), (False, "tab_not_found")])
        table = SheetTable.objects.get(name="portfolio")
        self.assertEqual((table.source, table.header_row, table.row_count), ("excel", 2, 2))
        self.assertEqual(table.rows.first().data["Date"], "2026-11-14")


@override_settings(API_LOGIN_REQUIRED=True, ACCESS_EVERYONE_FOR_TESTS=False)
class UploadTests(TestCase):
    """Route d'import : ouverte aux membres (page GoogleSheet), pour leur propre compte seulement."""

    def setUp(self):
        cache.clear()
        self.member = account()
        self.client.force_login(self.member)
        config.save_tabs("portfolio, budget", self.member)

    def post(self, file=None, **headers):
        with NO_RATES:
            return self.client.post(URL, {"file": file or upload()}, headers=headers)

    def test_import_saves_the_file_and_reads_the_tabs(self):
        response = self.post(**{"X-Sheet-Scope": "account"})
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["config"]["mode"], "excel")
        self.assertEqual(body["config"]["values"]["doc_name"], "Mon patrimoine.xlsx")
        self.assertEqual(body["config"]["excel"]["name"], "Mon patrimoine.xlsx")
        self.assertEqual([(tab["name"], tab["ok"]) for tab in body["sync"]["tabs"]], [("portfolio", True), ("budget", True)])
        self.assertEqual(body["sync"]["saved"], 2)
        self.assertEqual(SheetTable.objects.get(user=self.member, name="portfolio").row_count, 2)
        self.assertFalse(SheetTable.objects.filter(user=None).exists())  # jamais dans les données du site
        self.assertTrue(SheetWorkbook.objects.filter(user=self.member).exists())

        # Puis « Tout actualiser » et « Proposer les onglets du document » relisent le fichier gardé
        cache.clear()
        with NO_RATES:
            self.assertEqual(self.client.post("/api/data/sync/").json()["saved"], 2)
        self.assertEqual(self.client.get("/api/sheet-config/tabs/").json()["tabs"], ["portfolio", "budget"])

    def test_tables_of_the_previous_sheet_are_removed(self):
        SheetTable.objects.create(user=self.member, name="stock", source="id-google", row_count=1)
        response = self.post()
        self.assertEqual(response.json()["sync"]["removed"], ["stock"])
        self.assertFalse(SheetTable.objects.filter(user=self.member, name="stock").exists())

    def test_bad_file_changes_nothing(self):
        response = self.post(upload(b"Date;Asset\n", name="patrimoine.csv"))
        self.assertEqual((response.status_code, response.json()["code"]), (400, "excel_not_xlsx"))
        self.assertFalse(SheetWorkbook.objects.exists())
        self.assertNotEqual(config.load_settings(self.member).mode, "excel")

    def test_missing_file(self):
        response = self.client.post(URL, {})
        self.assertEqual((response.status_code, response.json()["code"]), (400, "excel_file_required"))

    def test_scope_header_is_checked(self):
        response = self.post(**{"X-Sheet-Scope": "site"})
        self.assertEqual((response.status_code, response.json()["code"]), (409, "scope_changed"))
        self.assertFalse(SheetWorkbook.objects.exists())

    def test_signed_out(self):
        self.client.logout()
        self.assertEqual(self.post().status_code, 401)
        self.assertFalse(SheetWorkbook.objects.exists())
