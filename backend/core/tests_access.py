"""API réservée aux comptes connectés dont l'adresse figure dans ALLOWED_EMAILS (core/access.py)."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings

from accounts.models import GoogleAccount
from accounts.tests import CLAIMS, ENV, GoogleLoginTests

# Routes de l'API (GET) qui exigent un compte ; les routes de connexion restent ouvertes
PROTECTED = ["/api/data/", "/api/data/history/", "/api/sheet-config/", "/api/sheet-config/tabs/", "/api/profile/", "/api/fx/currencies/"]


def account(email="alice@gmail.com"):
    user = get_user_model().objects.create_user(username=f"google-{email}", email=email)
    GoogleAccount.objects.create(user=user, sub=f"sub-{email}", email=email)
    return user


@override_settings(API_LOGIN_REQUIRED=True)
class LoginRequiredTests(TestCase):
    def test_every_route_refuses_visitors_with_401(self):
        for url in PROTECTED:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 401, url)
            self.assertEqual(response.json()["code"], "login_required", url)
        response = self.client.post("/api/data/sync/")
        self.assertEqual(response.status_code, 401)

    def test_login_routes_stay_open(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 200)
        self.assertEqual(self.client.get("/api/auth/google/start/").status_code, 302)

    @mock.patch.dict("os.environ", {"ALLOWED_EMAILS": "Alice@Gmail.com, bob@gmail.com"})
    def test_allowed_account_gets_in(self):
        self.client.force_login(account("alice@gmail.com"))
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)

    @mock.patch.dict("os.environ", {"ALLOWED_EMAILS": "bob@gmail.com"})
    def test_session_of_an_address_removed_from_the_list_is_refused(self):
        self.client.force_login(account("alice@gmail.com"))
        response = self.client.get("/api/profile/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "email_not_allowed")

    @mock.patch.dict("os.environ", {"ALLOWED_EMAILS": ""})
    def test_empty_list_closes_the_site(self):
        self.client.force_login(account("alice@gmail.com"))
        self.assertEqual(self.client.get("/api/profile/").status_code, 403)

    @mock.patch.dict("os.environ", {"ALLOWED_EMAILS": "*"})
    def test_star_opens_to_every_google_account(self):
        self.client.force_login(account("carol@example.org"))
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)


@override_settings(API_LOGIN_REQUIRED=True)
@mock.patch.dict("os.environ", ENV, clear=False)
class AllowedEmailsAtLoginTests(TestCase):
    login_as = GoogleLoginTests.login_as
    start = GoogleLoginTests.start

    @mock.patch.dict("os.environ", {"ALLOWED_EMAILS": "bob@gmail.com"})
    def test_other_address_is_refused_without_creating_an_account(self):
        response = self.login_as(CLAIMS)
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], "/newpage?error=email_not_allowed")
        self.assertFalse(GoogleAccount.objects.exists())
        self.assertFalse(self.client.get("/api/auth/me/").json()["authenticated"])

    @mock.patch.dict("os.environ", {"ALLOWED_EMAILS": "alice@gmail.com"})
    def test_allowed_address_signs_in(self):
        response = self.login_as(CLAIMS)
        self.assertEqual(response["Location"], "/graphiques")
        self.assertTrue(self.client.get("/api/auth/me/").json()["authenticated"])
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)
