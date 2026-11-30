"""
Surveillance (core/metrics.py, gunicorn.conf.py, nginx) : /metrics fermé par défaut et jamais servi par nginx,
requêtes classées par nom de vue, workers occupés, dossier des métriques vidé au démarrage de gunicorn.
"""
import importlib.util
import os
import re
import tempfile
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase, TestCase, override_settings

from core.metrics import BUSY_WORKERS, BusyWorkerMiddleware

BACKEND = Path(__file__).resolve().parent.parent
NGINX = BACKEND.parent / "nginx"


@override_settings(METRICS_ENABLED=True)
class MetricsViewTests(TestCase):
    def test_closed_without_metrics_enabled(self):
        with override_settings(METRICS_ENABLED=False):
            self.assertEqual(self.client.get("/metrics").status_code, 404)

    def test_open_to_prometheus(self):
        response = self.client.get("/metrics")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"overfolio_gunicorn_busy_workers", response.content)
        self.assertIn(b"django_http_requests_latency_seconds_by_view_method", response.content)

    def test_never_through_nginx(self):
        for header in ("HTTP_X_FORWARDED_FOR", "HTTP_X_REAL_IP"):
            self.assertEqual(self.client.get("/metrics", **{header: "203.0.113.7"}).status_code, 404, header)

    def test_routes_are_labelled_by_view_name_never_by_address(self):
        self.client.get("/api/data/onglet-secret-42/?currency=THB")
        body = self.client.get("/metrics").content.decode()
        self.assertIn('view="wealth.views.table_detail"', body)
        self.assertNotIn("onglet-secret-42", body)
        self.assertNotIn("currency=THB", body)


class BusyWorkerTests(SimpleTestCase):
    def value(self):
        return BUSY_WORKERS._value.get()

    def test_busy_during_the_request_only(self):
        seen = []
        middleware = BusyWorkerMiddleware(lambda request: seen.append(self.value()) or "réponse")
        before = self.value()
        request = mock.Mock(path="/api/data/")
        self.assertEqual(middleware(request), "réponse")
        self.assertEqual(seen, [before + 1])
        self.assertEqual(self.value(), before)

    def test_freed_after_an_error(self):
        def boom(request):
            raise RuntimeError("erreur de la vue")

        before = self.value()
        with self.assertRaises(RuntimeError):
            BusyWorkerMiddleware(boom)(mock.Mock(path="/api/data/"))
        self.assertEqual(self.value(), before)

    def test_prometheus_scrape_does_not_count(self):
        seen = []
        BusyWorkerMiddleware(lambda request: seen.append(self.value()))(mock.Mock(path="/metrics"))
        self.assertEqual(seen, [self.value()])


class NginxNeverServesMetricsTests(SimpleTestCase):
    def config(self, name):
        return (NGINX / name).read_text(encoding="utf-8")

    def test_only_api_admin_and_static_reach_django(self):
        locations = re.findall(r"location\s+(=\s+|~\s+)?(\S+)\s*\{([^}]*)\}", self.config("default.conf"))
        proxied = sorted(path for _, path, body in locations if "proxy_pass" in body)
        self.assertEqual(proxied, ["/admin/", "/api/", "/api/auth/google/"])

    def test_metrics_answers_404_at_nginx(self):
        self.assertRegex(self.config("default.conf"), r"location\s*=\s*/metrics\s*\{\s*return 404;\s*\}")

    def test_stub_status_only_for_docker_network(self):
        config = self.config("stub-status.conf")
        self.assertIn("listen 8080;", config)
        self.assertIn("deny all;", config)
        allowed = re.findall(r"allow\s+([^;]+);", config)
        self.assertTrue(allowed)
        for network in allowed:
            self.assertRegex(network, r"^(10\.|172\.16\.|192\.168\.|127\.0\.0\.1)", network)


class GunicornHooksTests(SimpleTestCase):
    def hooks(self):
        spec = importlib.util.spec_from_file_location("gunicorn_conf", BACKEND / "gunicorn.conf.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_metrics_directory_is_emptied_at_start(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "counter_123.db").write_bytes(b"ancien")
            Path(directory, "sous-dossier").mkdir()
            with mock.patch.dict(os.environ, {"PROMETHEUS_MULTIPROC_DIR": directory}):
                self.hooks().on_starting(server=None)
            self.assertEqual(os.listdir(directory), [])

    def test_nothing_happens_without_the_variable(self):
        hooks = self.hooks()
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("PROMETHEUS_MULTIPROC_DIR", None)
            hooks.on_starting(server=None)
            hooks.post_fork(server=None, worker=None)
            hooks.child_exit(server=None, worker=None)
