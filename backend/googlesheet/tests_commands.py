"""Commandes sync_sheets (par compte) et delete_site_data (données sans compte)."""
import io
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase

from accounts.models import GoogleAccount
from profiles.models import Profile
from wealth.models import PortfolioDay

from .models import SheetConfig, SheetRow, SheetTable
from .sync import TabResult as SyncResult


def account(email, sheet=True):
    user = get_user_model().objects.create_user(username=f"google-{email}", email=email)
    GoogleAccount.objects.create(user=user, sub=f"sub-{email}", email=email)
    if sheet:
        SheetConfig.objects.create(user=user, method="public_link", sheet_id="1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEF", sync_tabs="portfolio")
    return user


def ok(tab="portfolio"):
    return SyncResult(tab=tab, ok=True, rows=3, columns=["date", "amount"], header_row=1)


class SyncSheetsCommandTests(TestCase):
    def run_command(self, *args):
        out = io.StringIO()
        call_command("sync_sheets", *args, stdout=out)
        return out.getvalue()

    def test_an_account_or_all_is_required(self):
        with self.assertRaises(CommandError):
            call_command("sync_sheets")

    @mock.patch("googlesheet.management.commands.sync_sheets.sync_sheets", return_value=[ok()])
    def test_syncs_the_account_of_the_address(self, sync):
        alice = account("alice@gmail.com")
        account("bob@gmail.com")
        output = self.run_command("--email", "Alice@Gmail.com")
        sync.assert_called_once()
        self.assertEqual(sync.call_args.args[0].owner, alice)
        self.assertIn("portfolio : 3 lignes", output)

    def test_unknown_address(self):
        with self.assertRaisesMessage(CommandError, "Aucun compte"):
            self.run_command("--email", "personne@gmail.com")

    @mock.patch("googlesheet.management.commands.sync_sheets.sync_sheets", return_value=[ok()])
    def test_all_takes_active_accounts_with_a_sheet(self, sync):
        alice = account("alice@gmail.com")
        account("sans-feuille@gmail.com", sheet=False)
        bob = account("bob@gmail.com")
        bob.is_active = False  # compte désactivé dans l'admin
        bob.save()
        SheetConfig.objects.create(sheet_id="site", sync_tabs="portfolio")  # site : jamais synchronisé
        self.run_command("--all")
        self.assertEqual([call.args[0].owner for call in sync.call_args_list], [alice])

    @mock.patch("googlesheet.management.commands.sync_sheets.sync_sheets")
    def test_a_failure_is_reported_after_the_other_accounts(self, sync):
        sync.side_effect = [[SyncResult(tab="portfolio", ok=False, message="introuvable")], [ok()]]
        account("alice@gmail.com")
        account("bob@gmail.com")
        with self.assertRaisesMessage(CommandError, "alice@gmail.com"):
            self.run_command("--all")
        self.assertEqual(sync.call_count, 2)


class DeleteSiteDataTests(TestCase):
    def setUp(self):
        self.alice = account("alice@gmail.com")
        for owner in (None, self.alice):
            table = SheetTable.objects.create(user=owner, name="portfolio", columns=["date"], row_count=1)
            SheetRow.objects.create(table=table, position=0, data={"date": "2026-01-01"})
            PortfolioDay.objects.create(user=owner, day="2026-01-01", assets=1, liabilities=0)
        SheetConfig.objects.create(sheet_id="site", sync_tabs="portfolio")
        Profile.objects.create(theme="dark")
        Profile.objects.get_or_create(user=self.alice)

    def run_command(self, *args, answer=None):
        out = io.StringIO()
        with mock.patch("builtins.input", return_value=answer or ""):
            call_command("delete_site_data", *args, stdout=out)
        return out.getvalue()

    def assert_site_data(self, present):
        for model in (SheetTable, PortfolioDay, SheetConfig, Profile):
            self.assertEqual(model.objects.filter(user__isnull=True).exists(), present, model.__name__)
        self.assertEqual(SheetRow.objects.filter(table__user__isnull=True).exists(), present)

    def assert_account_untouched(self):
        self.assertTrue(SheetTable.objects.filter(user=self.alice).exists())
        self.assertTrue(SheetRow.objects.filter(table__user=self.alice).exists())
        self.assertTrue(PortfolioDay.objects.filter(user=self.alice).exists())
        self.assertTrue(SheetConfig.objects.filter(user=self.alice).exists())
        self.assertTrue(Profile.objects.filter(user=self.alice).exists())

    def test_dry_run_lists_and_keeps_everything(self):
        output = self.run_command("--dry-run")
        self.assertIn("tables du site : 1", output)
        self.assert_site_data(True)

    def test_asks_for_confirmation(self):
        self.assertIn("Annulé", self.run_command(answer="non"))
        self.assert_site_data(True)
        self.run_command(answer="oui")
        self.assert_site_data(False)
        self.assert_account_untouched()

    def test_noinput_deletes_site_data_only(self):
        self.run_command("--noinput")
        self.assert_site_data(False)
        self.assert_account_untouched()
        self.assertIn("rien à supprimer", self.run_command("--noinput"))

    def test_a_new_account_no_longer_recreates_the_site_profile(self):
        self.run_command("--noinput")
        bob = get_user_model().objects.create_user(username="bob")
        Profile.objects.get_or_create(user=bob)  # comme à la première connexion (accounts.services)
        self.assertTrue(Profile.objects.filter(user=bob).exists())
        self.assertFalse(Profile.objects.filter(user__isnull=True).exists())
