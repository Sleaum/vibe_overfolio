from django.urls import path

from . import views

urlpatterns = [
    path("", views.profile_list),
    path("<str:profile>/data/<str:name>/", views.table_detail),
]
