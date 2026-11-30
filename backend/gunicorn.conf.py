"""
Réglages de gunicorn lus au démarrage (fichier gunicorn.conf.py du dossier courant, /app dans le conteneur).

Surveillance (docker-compose.monitoring.yml) : avec PROMETHEUS_MULTIPROC_DIR, chaque worker écrit ses compteurs dans
ce dossier (tmpfs) et /metrics les additionne (core/metrics.py). Le dossier est vidé au démarrage (les chiffres de
`migrate` ou d'un ancien démarrage ne comptent pas), et un worker arrêté est retiré des jauges. Sans cette variable,
ces fonctions ne font rien.
"""
import os
import shutil


def _multiproc_dir():
    return os.environ.get("PROMETHEUS_MULTIPROC_DIR", "")


def on_starting(server):
    directory = _multiproc_dir()
    if not directory:
        return
    os.makedirs(directory, exist_ok=True)
    for name in os.listdir(directory):  # le contenu seulement : le dossier est le point de montage du tmpfs
        path = os.path.join(directory, name)
        if os.path.isdir(path):
            shutil.rmtree(path, ignore_errors=True)
        else:
            os.remove(path)


def post_fork(server, worker):
    if not _multiproc_dir():
        return
    from core.metrics import worker_started

    worker_started()


def child_exit(server, worker):
    if not _multiproc_dir():
        return
    from prometheus_client import multiprocess

    multiprocess.mark_process_dead(worker.pid)
