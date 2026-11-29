"""
Lanceur des tests (settings.TEST_RUNNER).

- ALLOWED_EMAILS vaut `*` pendant les tests : les comptes de test sont autorisés quelle que soit leur adresse,
  et le .env de la machine ne change pas les résultats.
- API_LOGIN_REQUIRED est coupé : les tests écrits avant que l'API soit réservée aux comptes appellent encore
  l'API sans session (configuration du site). Les tests de l'accès (core/tests_access.py) le rétablissent
  avec @override_settings(API_LOGIN_REQUIRED=True).
"""
import os

from django.test.runner import DiscoverRunner
from django.test.utils import override_settings


class Runner(DiscoverRunner):
    def setup_test_environment(self, **kwargs):
        super().setup_test_environment(**kwargs)
        self._allowed_emails = os.environ.get("ALLOWED_EMAILS")
        os.environ["ALLOWED_EMAILS"] = "*"
        self._open_api = override_settings(API_LOGIN_REQUIRED=False)
        self._open_api.enable()

    def teardown_test_environment(self, **kwargs):
        self._open_api.disable()
        if self._allowed_emails is None:
            os.environ.pop("ALLOWED_EMAILS", None)
        else:
            os.environ["ALLOWED_EMAILS"] = self._allowed_emails
        super().teardown_test_environment(**kwargs)
