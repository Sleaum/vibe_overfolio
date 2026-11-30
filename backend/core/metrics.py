"""
Métriques Prometheus du backend (voir README, « Surveillance »).

- django-prometheus compte les requêtes, leurs temps et leurs réponses par **nom de vue** (`wealth.views.table_detail`,
  jamais l'adresse : ni onglet, ni paramètre, ni identifiant) et les requêtes à la base. Ses middlewares sont toujours
  là (coût négligeable) ; les chiffres ne sortent que par /metrics.
- Ici, deux jauges pour savoir si gunicorn est saturé : workers démarrés et workers occupés par une requête.
- /metrics ne répond que si METRICS_ENABLED=True (posé par docker-compose.monitoring.yml), et jamais à une requête
  passée par nginx (en-tête X-Forwarded-For ou X-Real-IP, toujours posés par nginx) : Prometheus le lit directement
  sur backend:8000, dans le réseau Docker. nginx ne transmet de toute façon que /api/, /admin/ et /static/.

Plusieurs processus (gunicorn, 3 workers) : avec PROMETHEUS_MULTIPROC_DIR (dossier tmpfs, vidé au démarrage par
gunicorn.conf.py), chaque worker écrit ses compteurs dans ce dossier et /metrics additionne ceux de tous les workers.
Sans lui, /metrics ne montrerait que le worker qui répond. Les jauges sont en mode « livesum » : somme des workers
vivants, un worker arrêté est retiré (child_exit de gunicorn.conf.py).
"""
from django.conf import settings
from django.http import Http404
from prometheus_client import Gauge

WORKERS = Gauge(
    "overfolio_gunicorn_workers",
    "Workers gunicorn démarrés (un par processus vivant).",
    multiprocess_mode="livesum",
)
BUSY_WORKERS = Gauge(
    "overfolio_gunicorn_busy_workers",
    "Workers gunicorn en train de traiter une requête.",
    multiprocess_mode="livesum",
)

PROXY_HEADERS = ("HTTP_X_FORWARDED_FOR", "HTTP_X_REAL_IP")


def worker_started():
    """Appelé par gunicorn dans chaque worker juste après son démarrage (post_fork)."""
    WORKERS.set(1)


class BusyWorkerMiddleware:
    """Une requête en cours = un worker occupé (gunicorn sync : une requête à la fois par worker)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/metrics":
            return self.get_response(request)  # la lecture de Prometheus ne compte pas
        BUSY_WORKERS.inc()
        try:
            return self.get_response(request)
        finally:
            BUSY_WORKERS.dec()


def metrics_view(request):
    """GET /metrics pour Prometheus seulement (réseau Docker). Ailleurs : 404, comme une adresse inconnue."""
    if not getattr(settings, "METRICS_ENABLED", False) or any(request.META.get(name) for name in PROXY_HEADERS):
        raise Http404()
    from django_prometheus.exports import ExportToDjangoView

    return ExportToDjangoView(request)
