from django.contrib import admin

from .models import Access, AccessLog, GoogleAccount


@admin.register(GoogleAccount)
class GoogleAccountAdmin(admin.ModelAdmin):
    list_display = ("email", "name", "created_at", "updated_at")
    search_fields = ("email", "name")
    readonly_fields = ("sub", "drive_authorized_at", "created_at", "updated_at")
    exclude = ("drive_refresh_token",)  # jeton chiffré du mode 3 : ni affiché ni modifiable


# Droits : consultation seulement. Ils se changent avec `manage.py access`, qui écrit l'historique
# (l'admin est d'ailleurs coupé en production : ADMIN_ENABLED).
@admin.register(Access)
class AccessAdmin(admin.ModelAdmin):
    list_display = ("email", "user", "status", "until", "note", "updated_at")
    list_filter = ("status",)
    search_fields = ("email", "note")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AccessLog)
class AccessLogAdmin(AccessAdmin):
    list_display = ("created_at", "email", "action", "origin", "note")
    list_filter = ("action", "origin")
