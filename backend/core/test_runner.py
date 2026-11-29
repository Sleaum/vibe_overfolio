"""
Lanceur des tests (settings.TEST_RUNNER).

- ACCESS_EVERYONE_FOR_TESTS est mis : tout compte de test connecté a un accès complet (sauf bloqué), sans
  accès gratuit à créer. Les tests des droits (core/tests_access.py) le coupent.
- OWNER_EMAILS et ALLOWED_EMAILS sont vidés : le .env de la machine ne change pas les résultats.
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
        self._saved_env = {name: os.environ.pop(name, None) for name in ("OWNER_EMAILS", "ALLOWED_EMAILS")}
        self._open_api = override_settings(API_LOGIN_REQUIRED=False, ACCESS_EVERYONE_FOR_TESTS=True)
        self._open_api.enable()

    def teardown_test_environment(self, **kwargs):
        self._open_api.disable()
        for name, value in self._saved_env.items():
            if value is not None:
                os.environ[name] = value
        super().teardown_test_environment(**kwargs)
