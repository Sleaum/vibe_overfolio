"""Limites de requêtes de l'API (core/throttles.py) : 429 au-delà, compteurs dans le cache partagé."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.throttling import SimpleRateThrottle

RATES = {"anon": "2/min", "user": "100/min", "sync": "1/hour"}


@mock.patch.object(SimpleRateThrottle, "THROTTLE_RATES", RATES)
class ThrottleTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_visitors_are_limited_per_address(self):
        statuses = [self.client.get("/api/auth/me/").status_code for _ in range(3)]
        self.assertEqual(statuses, [200, 200, 429])
        # une autre adresse IP (dernière entrée de X-Forwarded-For, ajoutée par nginx) a son propre compteur
        self.assertEqual(self.client.get("/api/auth/me/", HTTP_X_FORWARDED_FOR="203.0.113.9").status_code, 200)

    def test_address_sent_by_the_client_is_not_trusted(self):
        for _ in range(2):
            self.client.get("/api/auth/me/", HTTP_X_FORWARDED_FOR="198.51.100.1, 203.0.113.5")
        # même adresse vue par nginx (la dernière), autre valeur inventée devant : même compteur
        response = self.client.get("/api/auth/me/", HTTP_X_FORWARDED_FOR="192.0.2.77, 203.0.113.5")
        self.assertEqual(response.status_code, 429)

    def test_sync_has_its_own_limit_per_account(self):
        self.client.force_login(get_user_model().objects.create_user("alice"))
        self.client.post("/api/data/sync/")
        response = self.client.post("/api/data/sync/")
        self.assertEqual(response.status_code, 429)
        self.assertNotIn("sync_too_soon", response.content.decode())  # limite de DRF, pas le verrou de 10 s
        self.assertEqual(self.client.get("/api/data/").status_code, 200)  # le reste de l'API répond encore
