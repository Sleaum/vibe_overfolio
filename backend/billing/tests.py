"""
Abonnement Stripe : session de paiement, portail, webhook (signature, doublon, chaque événement), droits qui en
découlent, suppression d'un compte abonné, refus d'une clé réelle avec DEBUG. Stripe est simulé : aucune clé ni
aucun appel réseau.
"""
import io
import json
import time
from datetime import timedelta
from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.models import GoogleAccount
from core.access import FULL, MEMBER, level_of

from . import config, stripe_api
from .models import StripeEvent, Subscription

SECRET = "whsec_test_secret"
ENV = {"STRIPE_SECRET_KEY": "sk_test_x", "STRIPE_WEBHOOK_SECRET": SECRET, "STRIPE_PRICE_ID": "price_annual", "STRIPE_TRIAL_DAYS": "30"}
NOW = int(time.time())


def account(email="alice@gmail.com"):
    user = get_user_model().objects.create_user(username=f"google-{email}", email=email)
    GoogleAccount.objects.create(user=user, sub=f"sub-{email}", email=email)
    return user


def stripe_subscription(status="active", customer="cus_1", period_start=NOW - 86400, trial_end=None, cancel=False):
    """Abonnement tel que Stripe le renvoie (API récente : période sur l'élément)."""
    item = {"price": {"id": "price_annual"}, "current_period_start": period_start, "current_period_end": period_start + 365 * 86400}
    return {
        "id": "sub_1",
        "customer": customer,
        "status": status,
        "trial_end": trial_end,
        "cancel_at_period_end": cancel,
        "items": {"data": [item]},
    }


def signed(payload: str, secret=SECRET):
    timestamp = int(time.time())
    signature = stripe.WebhookSignature._compute_signature(f"{timestamp}.{payload}", secret)
    return f"t={timestamp},v1={signature}"


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False, API_LOGIN_REQUIRED=True)
class WebhookTests(TestCase):
    def post(self, event, secret=SECRET, signature=None):
        payload = json.dumps(event)
        return self.client.post(
            "/api/billing/webhook/",
            data=payload,
            content_type="application/json",
            HTTP_STRIPE_SIGNATURE=signature if signature is not None else signed(payload, secret),
        )

    def event(self, kind, obj, event_id="evt_1"):
        return {"id": event_id, "object": "event", "type": kind, "data": {"object": obj}}

    def setUp(self):
        self.user = account()
        self.row = Subscription.objects.create(user=self.user, stripe_customer_id="cus_1")

    def test_signature_is_required_and_checked(self):
        event = self.event("customer.subscription.updated", {"id": "sub_1"})
        self.assertEqual(self.post(event, signature="").status_code, 400)
        self.assertEqual(self.post(event, secret="whsec_autre").status_code, 400)
        self.assertEqual(self.post(event, signature="t=1,v1=faux").status_code, 400)
        self.assertFalse(StripeEvent.objects.exists())

    def test_webhook_needs_no_session_nor_csrf_but_only_post(self):
        self.assertEqual(self.client.get("/api/billing/webhook/").status_code, 405)

    @mock.patch.object(stripe_api, "retrieve_subscription", return_value=stripe_subscription())
    def test_checkout_completed_opens_access_after_rereading_stripe(self, retrieve):
        self.assertEqual(level_of(self.user), MEMBER)
        obj = {"id": "cs_1", "mode": "subscription", "subscription": "sub_1", "customer": "cus_1", "client_reference_id": str(self.user.pk)}
        self.assertEqual(self.post(self.event("checkout.session.completed", obj)).status_code, 200)
        retrieve.assert_called_once_with("sub_1")
        self.row.refresh_from_db()
        self.assertEqual((self.row.status, self.row.stripe_subscription_id, self.row.price_id), ("active", "sub_1", "price_annual"))
        self.assertIsNotNone(self.row.current_period_end)
        self.assertEqual(level_of(self.user), FULL)

    @mock.patch.object(stripe_api, "retrieve_subscription", return_value=stripe_subscription())
    def test_client_reference_of_another_account_is_ignored(self, retrieve):
        other = account("bob@gmail.com")
        obj = {"mode": "subscription", "subscription": "sub_1", "client_reference_id": str(other.pk)}
        self.assertEqual(self.post(self.event("checkout.session.completed", obj)).status_code, 200)
        self.row.refresh_from_db()
        self.assertEqual(self.row.status, "")
        self.assertEqual(level_of(other), MEMBER)

    def test_payload_content_is_never_trusted(self):
        """Le statut vient de Stripe (relu), pas du corps reçu : un « active » dans l'événement ne compte pas."""
        with mock.patch.object(stripe_api, "retrieve_subscription", return_value=stripe_subscription(status="canceled")):
            self.post(self.event("customer.subscription.updated", {"id": "sub_1", "status": "active", "customer": "cus_1"}))
        self.row.refresh_from_db()
        self.assertEqual(self.row.status, "canceled")
        self.assertEqual(level_of(self.user), MEMBER)

    def test_same_event_is_applied_once(self):
        with mock.patch.object(stripe_api, "retrieve_subscription", return_value=stripe_subscription()) as retrieve:
            event = self.event("customer.subscription.created", {"id": "sub_1"})
            self.assertEqual(self.post(event).status_code, 200)
            self.assertEqual(self.post(event).status_code, 200)
        self.assertEqual(retrieve.call_count, 1)
        self.assertEqual(StripeEvent.objects.count(), 1)

    def test_each_handled_event(self):
        cases = [
            ("customer.subscription.created", {"id": "sub_1"}, stripe_subscription(status="trialing", trial_end=NOW + 30 * 86400), FULL),
            ("invoice.paid", {"parent": {"subscription_details": {"subscription": "sub_1"}}}, stripe_subscription(), FULL),
            # Renouvellement impayé : délai de grâce depuis le début de la nouvelle période, pas jusqu'à sa fin (un an)
            ("invoice.payment_failed", {"subscription": "sub_1"}, stripe_subscription(status="past_due", period_start=NOW - 2 * 86400), FULL),
            ("customer.subscription.updated", {"id": "sub_1"}, stripe_subscription(status="past_due", period_start=NOW - 20 * 86400), MEMBER),
            ("customer.subscription.deleted", {"id": "sub_1"}, stripe_subscription(status="canceled"), MEMBER),
        ]
        for n, (kind, obj, data, level) in enumerate(cases):
            with mock.patch.object(stripe_api, "retrieve_subscription", return_value=data):
                self.assertEqual(self.post(self.event(kind, obj, event_id=f"evt_{n}")).status_code, 200, kind)
            self.assertEqual(level_of(self.user), level, kind)
        self.row.refresh_from_db()
        self.assertTrue(self.row.trial_used)

    def test_unknown_events_and_customers_are_ignored(self):
        with mock.patch.object(stripe_api, "retrieve_subscription") as retrieve:
            self.assertEqual(self.post(self.event("charge.refunded", {"id": "ch_1"})).status_code, 200)
            retrieve.assert_not_called()
        self.assertFalse(StripeEvent.objects.exists())
        with mock.patch.object(stripe_api, "retrieve_subscription", return_value=stripe_subscription(customer="cus_inconnu")):
            self.assertEqual(self.post(self.event("customer.subscription.updated", {"id": "sub_9"})).status_code, 200)
        self.row.refresh_from_db()
        self.assertEqual(self.row.status, "")

    def test_stripe_down_is_retried_later(self):
        with mock.patch.object(stripe_api, "retrieve_subscription", side_effect=stripe_api.StripeUnavailable("APIConnectionError")):
            self.assertEqual(self.post(self.event("customer.subscription.updated", {"id": "sub_1"})).status_code, 500)
        self.assertFalse(StripeEvent.objects.exists())  # pas gardé : Stripe renverra l'événement

    @mock.patch.dict("os.environ", {"STRIPE_WEBHOOK_SECRET": ""})
    def test_refused_when_not_configured(self):
        self.assertEqual(self.post(self.event("invoice.paid", {})).status_code, 503)


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False, API_LOGIN_REQUIRED=True)
class CheckoutTests(TestCase):
    def setUp(self):
        self.user = account()
        self.client.force_login(self.user)

    @mock.patch.object(stripe_api, "create_checkout_session", return_value={"id": "cs_1", "url": "https://checkout.stripe.com/c/cs_1"})
    @mock.patch.object(stripe_api, "create_customer", return_value={"id": "cus_1"})
    def test_session_is_tied_to_the_account_with_the_server_price_and_one_trial(self, create_customer, create_session):
        response = self.client.post("/api/billing/checkout/", {"price": "price_pirate", "trial_period_days": 999}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"url": "https://checkout.stripe.com/c/cs_1"})
        create_customer.assert_called_once_with("alice@gmail.com", self.user.pk)
        params = create_session.call_args.args[0]
        self.assertEqual(params["mode"], "subscription")
        self.assertEqual(params["customer"], "cus_1")
        self.assertEqual(params["client_reference_id"], str(self.user.pk))
        self.assertEqual(params["line_items"], [{"price": "price_annual", "quantity": 1}])
        self.assertEqual(params["subscription_data"]["trial_period_days"], 30)
        self.assertTrue(params["success_url"].endswith("/abonnement?checkout=success"))
        self.assertEqual(Subscription.objects.get().stripe_customer_id, "cus_1")
        # Deuxième passage : même client, plus d'essai si l'essai a déjà servi
        Subscription.objects.update(trial_used=True, status="canceled")
        with mock.patch.object(stripe_api, "list_subscriptions", return_value=[stripe_subscription(status="canceled")]):
            self.client.post("/api/billing/checkout/")
        self.assertEqual(create_customer.call_count, 1)
        self.assertNotIn("trial_period_days", create_session.call_args.args[0]["subscription_data"])

    @mock.patch.dict("os.environ", {"SITE_URL": "https://overfolio.duckdns.org/"})
    @mock.patch.object(stripe_api, "create_checkout_session", return_value={"url": "u"})
    @mock.patch.object(stripe_api, "create_customer", return_value={"id": "cus_1"})
    def test_return_addresses_use_site_url(self, _customer, create_session):
        self.client.post("/api/billing/checkout/")
        self.assertEqual(create_session.call_args.args[0]["cancel_url"], "https://overfolio.duckdns.org/abonnement?checkout=cancel")

    def test_already_paid(self):
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="active")
        self.assertEqual(self.client.post("/api/billing/checkout/").json()["code"], "already_subscribed")

    def test_unpaid_renewal_goes_to_the_portal_not_a_second_subscription(self):
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="past_due")
        late = stripe_subscription(status="past_due", period_start=NOW - 20 * 86400)
        with mock.patch.object(stripe_api, "list_subscriptions", return_value=[late]):
            response = self.client.post("/api/billing/checkout/")
        self.assertEqual((response.status_code, response.json()["code"]), (409, "payment_pending"))
        self.assertEqual(level_of(self.user), MEMBER)

    @mock.patch.object(stripe_api, "create_checkout_session")
    def test_paid_before_the_webhook_arrives_no_second_subscription(self, create_session):
        """Retour de Stripe plus rapide que le webhook : l'abonnement ouvert chez Stripe est recopié, pas de second paiement."""
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1")
        with mock.patch.object(stripe_api, "list_subscriptions", return_value=[stripe_subscription(status="trialing")]) as listed:
            response = self.client.post("/api/billing/checkout/")
        listed.assert_called_once_with("cus_1")
        self.assertEqual((response.status_code, response.json()["code"]), (409, "already_subscribed"))
        create_session.assert_not_called()
        self.assertEqual(level_of(self.user), FULL)

    @mock.patch.object(stripe_api, "list_subscriptions", side_effect=stripe_api.StripeUnavailable("APIConnectionError"))
    @mock.patch.object(stripe_api, "create_checkout_session")
    def test_no_new_payment_when_stripe_cannot_be_checked(self, create_session, _listed):
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="canceled")
        self.assertEqual(self.client.post("/api/billing/checkout/").json()["code"], "billing_unavailable")
        create_session.assert_not_called()

    @mock.patch.object(stripe_api, "list_subscriptions", return_value=[stripe_subscription(status="trialing", customer="cus_autre")])
    @mock.patch.object(stripe_api, "create_checkout_session", return_value={"url": "u"})
    def test_subscription_of_another_customer_is_not_copied(self, _session, _listed):
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1")
        self.assertEqual(self.client.post("/api/billing/checkout/").status_code, 200)
        self.assertEqual(level_of(self.user), MEMBER)

    @mock.patch.dict("os.environ", {"STRIPE_PRICE_ID": ""})
    def test_not_configured(self):
        self.assertEqual(self.client.post("/api/billing/checkout/").status_code, 503)

    @mock.patch.object(stripe_api, "create_customer", side_effect=stripe_api.StripeUnavailable("APIConnectionError"))
    def test_stripe_down(self, _customer):
        response = self.client.post("/api/billing/checkout/")
        self.assertEqual((response.status_code, response.json()["code"]), (502, "billing_unavailable"))
        self.assertFalse(Subscription.objects.exists())

    def test_visitors_and_blocked_accounts_are_refused(self):
        self.client.logout()
        self.assertEqual(self.client.post("/api/billing/checkout/").status_code, 401)

    def test_csrf_is_required_with_a_session(self):
        client = self.client_class(enforce_csrf_checks=True)
        client.force_login(self.user)
        self.assertEqual(client.post("/api/billing/checkout/").status_code, 403)

    @mock.patch.object(stripe_api, "create_portal_session", return_value={"url": "https://billing.stripe.com/p/1"})
    def test_portal(self, create_portal):
        self.assertEqual(self.client.post("/api/billing/portal/").json()["code"], "no_customer")
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="active")
        self.assertEqual(self.client.post("/api/billing/portal/").json(), {"url": "https://billing.stripe.com/p/1"})
        self.assertEqual(create_portal.call_args.args[0], "cus_1")
        self.assertIsNone(create_portal.call_args.args[2])

    @mock.patch.object(stripe_api, "create_portal_session", return_value={"url": "https://billing.stripe.com/p/1"})
    def test_cancel_goes_straight_to_the_cancellation_screen(self, create_portal):
        row = Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", stripe_subscription_id="sub_1", status="trialing")
        response = self.client.post("/api/billing/portal/", {"flow": "cancel"}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        flow = create_portal.call_args.args[2]
        self.assertEqual((flow["type"], flow["subscription_cancel"]["subscription"]), ("subscription_cancel", "sub_1"))
        self.assertTrue(flow["after_completion"]["redirect"]["return_url"].endswith("/abonnement?resiliation=ok"))
        # Déjà résilié, ou terminé : rien à résilier
        for status, cancel_at_period_end in (("active", True), ("canceled", False)):
            row.status, row.cancel_at_period_end = status, cancel_at_period_end
            row.save()
            response = self.client.post("/api/billing/portal/", {"flow": "cancel"}, content_type="application/json")
            self.assertEqual((response.status_code, response.json()["code"]), (409, "nothing_to_cancel"))
        response = self.client.post("/api/billing/portal/", {"flow": "autre"}, content_type="application/json")
        self.assertEqual(response.json()["code"], "invalid_flow")

    def test_me_tells_the_subscription(self):
        body = self.client.get("/api/auth/me/").json()
        self.assertEqual((body["subscription"], body["trial_days"]), (None, 30))
        Subscription.objects.create(
            user=self.user, stripe_customer_id="cus_1", status="trialing", trial_end=timezone.now() + timedelta(days=30)
        )
        body = self.client.get("/api/auth/me/").json()
        self.assertTrue(body["billing"])
        self.assertEqual((body["level"], body["subscription"]["status"], body["subscription"]["paid"]), ("full", "trialing", True))
        self.assertNotIn("cus_1", json.dumps(body))  # aucun identifiant Stripe envoyé au navigateur
        Subscription.objects.update(trial_used=True, status="canceled")
        body = self.client.get("/api/auth/me/").json()
        self.assertEqual((body["level"], body["subscription"]["paid"], body["trial_days"]), ("member", False, 0))


@mock.patch.dict("os.environ", ENV)
class DeleteSubscriberTests(TestCase):
    def run_delete(self):
        call_command("access", "delete", "alice@gmail.com", "--noinput", stdout=io.StringIO())

    @mock.patch("accounts.drive.revoke")
    def test_delete_cancels_at_stripe_first(self, _revoke):
        user = account()
        Subscription.objects.create(user=user, stripe_customer_id="cus_1", status="active")
        with mock.patch.object(stripe_api, "delete_customer") as delete_customer:
            self.run_delete()
        delete_customer.assert_called_once_with("cus_1")
        self.assertFalse(Subscription.objects.exists())

    @mock.patch("accounts.drive.revoke")
    def test_nothing_is_deleted_when_stripe_is_down(self, _revoke):
        user = account()
        Subscription.objects.create(user=user, stripe_customer_id="cus_1", status="active")
        with mock.patch.object(stripe_api, "delete_customer", side_effect=stripe_api.StripeUnavailable("x")):
            with self.assertRaises(CommandError):
                self.run_delete()
        self.assertTrue(get_user_model().objects.filter(pk=user.pk).exists())


class SafeModeTests(TestCase):
    def test_live_key_with_debug_is_refused(self):
        with mock.patch.dict("os.environ", {"STRIPE_SECRET_KEY": "sk_live_x"}):
            self.assertIn("refus de démarrer", config.unsafe_mode_message(debug=True))
            self.assertEqual(config.unsafe_mode_message(debug=False), "")
        with mock.patch.dict("os.environ", {"STRIPE_SECRET_KEY": "sk_test_x"}):
            self.assertEqual(config.unsafe_mode_message(debug=True), "")

    def test_trial_days(self):
        for value, expected in (("30", 30), ("0", 0), ("abc", 30), ("-5", 0)):
            with mock.patch.dict("os.environ", {"STRIPE_TRIAL_DAYS": value}):
                self.assertEqual(config.trial_days(), expected)

    def test_stripe_errors_reveal_no_detail(self):
        def boom(*args, **kwargs):
            raise stripe.AuthenticationError("Invalid API Key provided: sk_test_secret")

        with self.assertRaises(stripe_api.StripeUnavailable) as raised:
            stripe_api._call(boom)
        self.assertNotIn("sk_test", str(raised.exception))


PRICE = {"id": "price_annual", "active": True, "type": "recurring", "livemode": False, "unit_amount": 4900,
         "currency": "eur", "recurring": {"interval": "year", "interval_count": 1}}
ENDPOINT = {"url": "https://overfolio.example.org/api/billing/webhook/", "status": "enabled",
            "enabled_events": sorted(__import__("billing.webhooks", fromlist=["HANDLED"]).HANDLED)}
PORTAL = {"active": True, "features": {name: {"enabled": True} for name in ("subscription_cancel", "payment_method_update", "invoice_history")}}


@mock.patch.dict("os.environ", {**ENV, "SITE_URL": "https://overfolio.example.org"})
class BillingCheckTests(TestCase):
    def run_check(self, price=PRICE, endpoints=(ENDPOINT,), portal=PORTAL):
        out = io.StringIO()
        with mock.patch.object(stripe_api, "retrieve_price", return_value=price), \
                mock.patch.object(stripe_api, "list_webhook_endpoints", return_value=list(endpoints)), \
                mock.patch.object(stripe_api, "default_portal_configuration", return_value=portal):
            try:
                call_command("billing_check", stdout=out)
            except CommandError as exc:
                return False, out.getvalue() + str(exc)
        return True, out.getvalue()

    def test_ready(self):
        ok, out = self.run_check()
        self.assertTrue(ok, out)
        self.assertIn("49.00 EUR par an", out)
        self.assertNotIn("sk_test", out)
        self.assertNotIn(SECRET, out)

    def test_each_problem_is_reported(self):
        cases = [
            ({"price": {**PRICE, "recurring": {"interval": "month", "interval_count": 1}}}, "pas un abonnement annuel"),
            ({"price": {**PRICE, "active": False}}, "archivé"),
            ({"price": {**PRICE, "livemode": True}}, "même mode"),
            ({"endpoints": ()}, "aucun endpoint"),
            ({"endpoints": ({**ENDPOINT, "enabled_events": ["invoice.paid"]},)}, "checkout.session.completed"),
            ({"endpoints": ({**ENDPOINT, "status": "disabled"},)}, "désactivé"),
            ({"portal": None}, "jamais enregistré"),
            ({"portal": {**PORTAL, "features": {}}}, "résiliation"),
        ]
        for kwargs, expected in cases:
            ok, out = self.run_check(**kwargs)
            self.assertFalse(ok, expected)
            self.assertIn(expected, out)

    def test_immediate_cancellation_is_flagged(self):
        portal = {**PORTAL, "features": {**PORTAL["features"], "subscription_cancel": {"enabled": True, "mode": "immediately"}}}
        ok, out = self.run_check(portal=portal)
        self.assertTrue(ok, out)
        self.assertIn("résiliation immédiate", out)

    def test_all_events_wildcard_is_accepted(self):
        ok, out = self.run_check(endpoints=({**ENDPOINT, "enabled_events": ["*"]},))
        self.assertTrue(ok, out)

    def test_unreadable_price_means_refused_key(self):
        with mock.patch.object(stripe_api, "retrieve_price", side_effect=stripe_api.StripeUnavailable("AuthenticationError")), \
                mock.patch.object(stripe_api, "list_webhook_endpoints", return_value=[ENDPOINT]), \
                mock.patch.object(stripe_api, "default_portal_configuration", return_value=PORTAL):
            with self.assertRaises(CommandError):
                call_command("billing_check", stdout=io.StringIO())

    @mock.patch.dict("os.environ", {"STRIPE_PRICE_ID": ""})
    def test_not_configured(self):
        with self.assertRaises(CommandError):
            call_command("billing_check", stdout=io.StringIO())


class StartupCheckTests(TestCase):
    def ids(self, env):
        from django.core.checks import run_checks

        keys = {"STRIPE_SECRET_KEY": "", "STRIPE_WEBHOOK_SECRET": "", "STRIPE_PRICE_ID": "", "OPEN_SIGNUP": "False"}
        with mock.patch.dict("os.environ", {**keys, **env}):
            return [message.id for message in run_checks()]

    def test_open_signup_without_stripe(self):
        self.assertIn("overfolio.W002", self.ids({"OPEN_SIGNUP": "True"}))
        self.assertNotIn("overfolio.W002", self.ids({**ENV, "OPEN_SIGNUP": "True"}))
        self.assertNotIn("overfolio.W002", self.ids({}))

    def test_incomplete_stripe_settings(self):
        self.assertIn("overfolio.W003", self.ids({"STRIPE_SECRET_KEY": "sk_test_x"}))
        self.assertNotIn("overfolio.W003", self.ids(ENV))
        self.assertNotIn("overfolio.W003", self.ids({}))
