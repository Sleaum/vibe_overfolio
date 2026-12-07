from django.urls import path

from .views import benchmarks

urlpatterns = [
    path("", benchmarks),
]
