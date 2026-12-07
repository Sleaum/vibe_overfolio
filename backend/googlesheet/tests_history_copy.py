from unittest import mock

from django.test import SimpleTestCase

from core.testing import SignedInTestCase

from . import history_copy
from .services import SheetError

PORTFOLIO = [
    ["#", "Date", "Asset", "Instrument", "Quantity", "Assets Master Currency"],
    [1, "2026-12-01", "public equity", "IWDA", 10, 1000],
    [2, "2026-12-01", "crypto", "BTC", 0.1, 9000],
    ["", "", "", "", "", ""],
]
HISTORY = [
    ["Date", "Asset", "Instrument", "Quantity", "Assets Master Currency"],
    ["2026-11-01", "public equity", "IWDA", 10, 950],
    ["", "", "", "", ""],
]


class Sheet:
    def __init__(self, sheet_id, values, rows=1000, cols=26):
        self.id, self.values, self.row_count, self.col_count = sheet_id, values, rows, cols

    def get_all_values(self, **kwargs):
        return self.values


class Document:
    def __init__(self, portfolio=PORTFOLIO, history=HISTORY, history_rows=1000):
        self.sheets = {"portfolio": Sheet(1, portfolio), "history": Sheet(2, history, rows=history_rows)}
        self.batches = []

    def worksheet(self, title):
        import gspread

        if title not in self.sheets:
            raise gspread.exceptions.WorksheetNotFound(title)
        return self.sheets[title]

    def batch_update(self, body):
        self.batches.append(body)


class PlanTests(SimpleTestCase):
    def test_rows_without_column_a_under_last_history_row(self):
        plan = history_copy.plan_copy(Document())
        self.assertEqual(plan.as_dict()["source_range"], "portfolio!B2:F3")
        self.assertEqual((plan.rows, plan.width, plan.start), (2, 5, 2))
        self.assertEqual(plan.mismatches, [])
        self.assertEqual(plan.dates, ["2026-12-01"])
        self.assertEqual(plan.duplicates, 0)
        paste = history_copy.copy_requests(plan)[-1]["copyPaste"]
        self.assertEqual(paste["pasteType"], "PASTE_VALUES")
        self.assertEqual(paste["source"], {"sheetId": 1, "startRowIndex": 1, "endRowIndex": 3, "startColumnIndex": 1, "endColumnIndex": 6})
        self.assertEqual(paste["destination"], {"sheetId": 2, "startRowIndex": 2, "endRowIndex": 4, "startColumnIndex": 0, "endColumnIndex": 5})

    def test_grows_history_grid_when_full(self):
        plan = history_copy.plan_copy(Document(history_rows=3))
        self.assertEqual(history_copy.copy_requests(plan)[0], {"appendDimension": {"sheetId": 2, "dimension": "ROWS", "length": 1}})

    def test_mismatched_headers_and_duplicates(self):
        history = [HISTORY[0][:2] + ["Ticker"] + HISTORY[0][3:], ["2026-12-01", "x", "y", 1, 1]]
        plan = history_copy.plan_copy(Document(history=history))
        self.assertEqual(plan.mismatches, [{"source": "D · Instrument", "target": "C · Ticker"}])
        self.assertEqual(plan.duplicates, 1)

    def test_empty_portfolio(self):
        with self.assertRaises(SheetError) as caught:
            history_copy.plan_copy(Document(portfolio=PORTFOLIO[:1]))
        self.assertEqual(caught.exception.code, "history_copy_no_rows")


class ViewTests(SignedInTestCase):
    URL = "/api/data/history-copy/"

    def test_google_account_only(self):
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "history_copy_google_only")

    def _google(self, document):
        settings = mock.Mock(mode="google", tabs=["portfolio"], owner=self.user)
        return (
            mock.patch("googlesheet.data_views.config.load_settings", return_value=settings),
            mock.patch.object(history_copy, "open_spreadsheet", return_value=document),
        )

    def test_preview_then_copy_then_duplicate_refused(self):
        document = Document()
        load, open_ = self._google(document)
        with load, open_:
            preview = self.client.get(self.URL).json()
            self.assertEqual(preview["rows"], 2)
            body = self.client.post(self.URL, {"rows": 2}, content_type="application/json").json()
        self.assertTrue(body["copied"])
        self.assertFalse(body["synced"])  # history pas dans la liste des onglets
        self.assertEqual(len(document.batches), 1)

        document = Document(history=HISTORY[:2] + [["2026-12-01", "public equity", "IWDA", 10, 1000]])
        load, open_ = self._google(document)
        with load, open_, mock.patch("googlesheet.data_views.cache.add", return_value=True):
            response = self.client.post(self.URL, {"rows": 2}, content_type="application/json")
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.json()["code"], "history_copy_duplicate")
            response = self.client.post(self.URL, {"rows": 2, "confirm_duplicate": True}, content_type="application/json")
            self.assertEqual(response.status_code, 200)

    def test_changed_since_preview(self):
        load, open_ = self._google(Document())
        with load, open_:
            response = self.client.post(self.URL, {"rows": 5}, content_type="application/json")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "history_copy_changed")
