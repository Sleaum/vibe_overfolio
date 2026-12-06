"""
Aide aux tests : un compte connecté par test.

L'API exige une session (core/access.py). SignedInTestCase crée un compte (`self.user`, accès complet grâce à
ACCESS_EVERYONE_FOR_TESTS du lanceur) et le connecte avant chaque test : ses tables, sa configuration GoogleSheet et
son profil sont ceux que l'API lit et écrit. Les tables créées par un test lui appartiennent (`user=self.user`).
"""
from django.contrib.auth import get_user_model
from django.test import TestCase


def make_user(email="toi@example.com"):
    return get_user_model().objects.create_user(username=email, email=email)


class SignedInMixin:
    """`sheet` : configuration GoogleSheet enregistrée pour le compte avant chaque test ({"sheet_id", "sync_tabs"…})."""

    email = "toi@example.com"
    sheet = None

    def setUp(self):
        super().setUp()
        self.user = make_user(self.email)
        self.client.force_login(self.user)
        if self.sheet:
            from googlesheet.models import SheetConfig

            SheetConfig.objects.create(user=self.user, **self.sheet)


class SignedInTestCase(SignedInMixin, TestCase):
    pass
