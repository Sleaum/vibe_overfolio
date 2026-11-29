from django.contrib import admin

from .models import StripeEvent, Subscription


# Consultation seulement : ces tables ne sont écrites que par le webhook Stripe (billing/webhooks.py)
class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Subscription)
class SubscriptionAdmin(ReadOnlyAdmin):
    list_display = ("user", "status", "current_period_end", "cancel_at_period_end", "trial_used", "updated_at")
    list_filter = ("status",)


@admin.register(StripeEvent)
class StripeEventAdmin(ReadOnlyAdmin):
    list_display = ("received_at", "type", "event_id")
    list_filter = ("type",)
