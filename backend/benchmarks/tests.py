import datetime
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings

from core.testing import SignedInTestCase
from fx.models import ExchangeRate

from . import yahoo
from .models import BenchmarkPrice

# 2026-12-03 et 2026-12-04 à 8 h, heure de Londres (gmtoffset 0) ; un jour sans cours (None)
CHART = {
    "chart": {
        "result": [
            {
                "meta": {"currency": "USD", "symbol": "CSPX.L", "gmtoffset": 0},
                "timestamp": [1796284800, 1796371200, 1796457600],
                "indicators": {"quote": [{"close": [700.0, 705.0, None]}], "adjclose": [{"adjclose": [700.5, 705.5, None]}]},
            }
        ],
        "error": None,
    }
}


class ParseTests(TestCase):
    def test_adjusted_close_by_local_day(self):
        currency, rows = yahoo.parse_chart(CHART)
        self.assertEqual(currency, "USD")
        self.assertEqual(rows, [(datetime.date(2026, 12, 3), 700.5), (datetime.date(2026, 12, 4), 705.5)])

    def test_pence_become_pounds(self):
        payload = {"chart": {"result": [{**CHART["chart"]["result"][0], "meta": {"currency": "GBp", "gmtoffset": 0}}]}}
        currency, rows = yahoo.parse_chart(payload)
        self.assertEqual(currency, "GBP")
        self.assertAlmostEqual(rows[0][1], 7.005)

    def test_unexpected_answer_raises(self):
        with self.assertRaises(Exception):
            yahoo.parse_chart({"chart": {"result": None, "error": {"code": "Not Found"}}})


@override_settings(BENCHMARKS_FETCH=True)
class UpdateTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_full_history_then_never_raises(self):
        with mock.patch.object(yahoo, "_fetch", return_value=CHART) as fetch:
            update = yahoo.update_benchmarks(["sp500"], today=datetime.date(2026, 12, 5))
        fetch.assert_called_once_with("CSPX.L", True)
        self.assertEqual(update.added, {"CSPX.L": 2})
        self.assertEqual(update.error, "")
        with mock.patch.object(yahoo, "_fetch", side_effect=OSError("réseau")):
            update = yahoo.update_benchmarks(["sp500"], force=True, today=datetime.date(2026, 12, 8))
        self.assertEqual(update.error, "benchmarks_unreachable")
        self.assertEqual(BenchmarkPrice.objects.count(), 2)  # les cours en base restent

    def test_checked_once_per_hour(self):
        with mock.patch.object(yahoo, "_fetch", return_value=CHART) as fetch:
            yahoo.update_benchmarks(["sp500"], today=datetime.date(2026, 12, 8))
            yahoo.update_benchmarks(["sp500"], today=datetime.date(2026, 12, 8))
        self.assertEqual(fetch.call_count, 1)

    @override_settings(BENCHMARKS_FETCH=False)
    def test_switched_off(self):
        with mock.patch.object(yahoo, "_fetch") as fetch:
            yahoo.update_benchmarks(["sp500"])
        fetch.assert_not_called()


class ViewTests(SignedInTestCase):
    def setUp(self):
        super().setUp()
        day = datetime.date(2026, 12, 3)
        BenchmarkPrice.objects.create(symbol="CSPX.L", date=day, close=116.0, currency="USD")
        BenchmarkPrice.objects.create(symbol="C40.PA", date=day, close=50.0, currency="EUR")
        ExchangeRate.objects.create(date=day, currency="USD", rate="1.16")

    def test_converted_into_display_currency(self):
        body = self.client.get("/api/benchmarks/?ids=sp500,cac40&currency=EUR&from=2026-12-01").json()
        series = {item["id"]: item for item in body["series"]}
        self.assertEqual(series["sp500"]["points"], [["2026-12-03", 100.0]])
        self.assertEqual(series["cac40"]["points"], [["2026-12-03", 50.0]])
        self.assertEqual(len(body["available"]), 5)

    def test_usd(self):
        body = self.client.get("/api/benchmarks/?ids=cac40&currency=USD").json()
        self.assertEqual(body["series"][0]["points"], [["2026-12-03", 58.0]])

    def test_unknown_benchmark(self):
        response = self.client.get("/api/benchmarks/?ids=dax")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_benchmark")
