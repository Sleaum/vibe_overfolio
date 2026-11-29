from django.urls import path

from . import views

urlpatterns = [
    path("checkout/", views.checkout),
    path("portal/", views.portal),
    path("webhook/", views.webhook),
]
