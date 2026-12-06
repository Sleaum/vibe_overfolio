FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Pas d'outils de compilation : toutes les dépendances ont des paquets précompilés (psycopg2-binary, cryptography…)
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && pip install --no-cache-dir -r requirements.txt

# Compte sans droits root pour le site. staticfiles/ lui appartient : un volume neuf monté là reprend ces droits
# (volume static_files de docker-compose.yml), et collectstatic peut y écrire au démarrage.
RUN useradd --create-home --uid 1000 app && mkdir -p /app/staticfiles && chown app:app /app/staticfiles

COPY --chown=app:app . .

USER app

# collectstatic est lancé au démarrage du conteneur (commande du service backend dans docker-compose.yml)

EXPOSE 8000
CMD ["gunicorn", "overfolio.wsgi:application", "--bind", "0.0.0.0:8000"]
