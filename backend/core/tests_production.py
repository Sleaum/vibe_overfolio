"""Réglages de production : admin Django coupé par défaut (ADMIN_ENABLED)."""
from django.test import SimpleTestCase


class AdminDisabledTests(SimpleTestCase):
    def test_admin_answers_404_without_admin_enabled(self):
        self.assertEqual(self.client.get("/admin/").status_code, 404)
        self.assertEqual(self.client.get("/admin/login/").status_code, 404)
