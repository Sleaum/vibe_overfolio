---
description: Revue de code complète d'Overfolio (développeur et architecte experts), sans modifier de fichier. Argument facultatif : le périmètre (dossier, fichier ou thème).
argument-hint: "[périmètre : frontend/, backend/accounts, sécurité…]"
---

# Revue de code complète du projet Overfolio

## Rôle
Tu mènes cette revue avec deux casquettes :
1. **Développeur expert** (Vue 3, JavaScript/TypeScript, ECharts, Python, Django, Django REST Framework, PostgreSQL) : qualité du code ligne à ligne.
2. **Architecte expert** : découpage, dépendances, flux de données, sécurité, exploitation, évolutivité.

## Périmètre
Périmètre demandé : $ARGUMENTS
Vide : tout le dépôt. Sinon, limite la revue à ce dossier, ce fichier ou ce thème, en lisant le reste seulement pour comprendre.

## Contexte
- Dépôt : Overfolio (public). Frontend `frontend/` (Vue 3, Vite, Tailwind, ECharts, vue-i18n, vitest). Backend `backend/` (Django, DRF, PostgreSQL). Déploiement : `docker compose` (nginx, caddy, backend, frontend ; variantes `docker-compose.prod.yml`, `docker-compose.https.yml`, surveillance `docker-compose.monitoring*.yml` et `monitoring/`, sauvegardes `backup/backup.sh`).
- Lis d'abord `README.md` et `CLAUDE.md` : ils fixent les conventions. Toute violation de `CLAUDE.md` est un constat.
- Fonctions clés : synchronisation d'un Google Sheet ou d'un fichier Excel vers la base, graphiques de patrimoine, simulations, portefeuilles modèles, connexion Google, abonnement Stripe, niveaux d'accès (membre / accès complet / propriétaire).

## Règles de la revue
- **Ne modifie aucun fichier.** Tu lis, tu analyses, tu rapportes.
- Chaque constat cite **fichier et ligne(s)**, montre l'extrait concerné, explique **pourquoi** c'est un problème et propose **une correction concrète** (extrait de code si utile).
- **Vérifie avant d'affirmer** : relis le code appelant et appelé, cherche les usages (`grep`), lance les tests (`cd frontend && npm run build`, `cd backend && python manage.py test`) si c'est possible. Pas de constat spéculatif présenté comme certain ; marque « à vérifier » ce que tu n'as pas pu confirmer.
- Pas de remarque de goût sans gain réel. Pas de réécriture générale proposée sans raison.
- Ne recopie jamais un secret, un jeton ou une donnée personnelle trouvés dans le dépôt ou l'historique git : signale seulement leur emplacement.

## Points à examiner

### 1. Nommage et lisibilité
- Fonctions, variables, composants, fichiers bien nommés : le nom dit ce que ça fait, sans ambiguïté ni abréviation obscure. Verbes pour les actions, noms pour les valeurs, booléens lisibles (`is…`, `has…`).
- Cohérence des noms entre frontend, backend et API (mêmes mots pour les mêmes choses).
- Fonctions trop longues ou qui font plusieurs choses ; imbrication profonde ; conditions complexes à extraire.
- Commentaires utiles (le pourquoi), à jour, ni redondants avec le code ni obsolètes.

### 2. Paramètres et interfaces
- Paramètres utiles seulement : pas de paramètre jamais passé, toujours identique ou ignoré.
- Trop de paramètres : regrouper en objet ? Valeurs par défaut sensées ? Paramètres booléens qui cachent deux fonctions ?
- Props et événements Vue : types, `required`, valeurs par défaut, noms clairs ; pas de mutation de prop.
- API REST : routes, méthodes HTTP, codes de retour, format d'erreur (`code` de `backend/core/errors.py`), cohérence entre les vues.

### 3. Redondance et code mort
- Code dupliqué (logique, constantes, textes, styles) entre fichiers ou entre frontend et backend : proposer l'emplacement unique.
- Code mort : fonctions, exports, composants, clés i18n, routes, champs de modèle, dépendances npm/pip inutilisés.
- Calculs refaits plusieurs fois (même donnée chargée deux fois, `computed` recalculés inutilement, requêtes répétées).

### 4. Respect des conventions du projet (`CLAUDE.md`)
- Couleurs uniquement via `lib/theme.js` et `lib/palette.js` ; classes de couleur, jamais de valeur en dur (sauf `// couleur fixe`).
- Aucun texte en dur : clés présentes dans `fr.json`, `en.json` et `th.json` ; noms de menus en anglais via `MENU_NAMES`.
- Nombres, dates, montants via `lib/format.js` ; montants via `formatAmount` / `money` / `axisAmountFormatter` (masquage Privacy).
- Préférences via `lib/preferences.js`, jamais `localStorage` direct ; réglages multi-appareils dans le profil.
- Requêtes via `request()` de `lib/api.js` (CSRF), jamais `fetch` direct ; pas d'`authentication_classes([])`.
- `SheetConfig` / `SheetTable` toujours filtrés par propriétaire (`config.request_owner`).
- Conventions générales : style du langage (PEP 8, ESLint/Prettier si présents), structure des dossiers, imports.

### 5. Sécurité
- Contrôle d'accès : chaque vue DRF a la bonne permission (`FullAccess` par défaut, `SignedIn` seulement là où c'est voulu) ; une donnée d'un compte n'est jamais lisible ou modifiable par un autre (IDOR) ; garde du routeur frontend cohérente avec le serveur.
- Authentification Google/OAuth : `state`, redirections (`next`) limitées au site, jetons de rafraîchissement chiffrés, révocation.
- Stripe : vérification de signature du webhook, idempotence, aucune décision de paiement prise côté client.
- Injections : SQL brut, `eval`, `v-html`, formules Excel/CSV, fichiers importés (taille, type, contenu, zip bomb).
- CSRF, CORS, cookies (`Secure`, `HttpOnly`, `SameSite`), en-têtes de sécurité (CSP, HSTS, X-Frame-Options) dans nginx/caddy/Django.
- Secrets : rien dans le dépôt ni dans l'historique git (rappel : une clé `keysave` y est restée) ; `.env` et clés exclus ; rien de sensible dans les logs ou la console.
- Limitation de débit (throttles) sur les routes coûteuses ou sensibles ; messages d'erreur sans fuite d'information interne.
- Dépendances : versions vulnérables connues (`npm audit`, `pip-audit`), versions non épinglées.

### 6. Architecture
- Séparation des responsabilités : vues fines, logique métier dans des modules testables, composants Vue sans logique métier lourde (dans `lib/`).
- Dépendances entre modules : cycles, couplage fort, modules « fourre-tout » trop gros à découper.
- Flux de données : source de vérité unique (profil, préférences, tables), état partagé réactif maîtrisé, invalidation des données après synchronisation.
- Points de fragilité pour l'avenir annoncé dans `CLAUDE.md` (API réservée aux comptes connectés, réglages par propriétaire).

### 7. Performance
- Backend : requêtes N+1, `select_related` / `prefetch_related`, index manquants, transactions, grosses tables chargées en mémoire, cache.
- Frontend : taille du bundle et découpage par route (lazy loading), ECharts importé à la carte, re-rendus inutiles, listes longues sans pagination ou virtualisation, fuites (écouteurs, `ResizeObserver`, timers non nettoyés).

### 8. Fiabilité et gestion d'erreurs
- Erreurs réseau, Google Sheets ou Stripe indisponibles : messages clairs, aucun état incohérent, reprise possible.
- Cas limites : feuille vide, colonnes manquantes, devises inconnues, dates invalides, montants nuls ou négatifs, division par zéro, fuseaux horaires.
- Concurrence : deux synchronisations en même temps, double clic, verrous.

### 9. Tests
- Couverture des fonctions critiques (calculs financiers, accès, synchronisation, webhooks) ; cas limites testés ; tests fragiles ou qui testent l'implémentation plutôt que le comportement.
- Tests manquants les plus rentables à ajouter (liste priorisée).

### 10. Accessibilité, i18n et UX
- Accessibilité : rôles ARIA, labels, focus visible, navigation clavier, contrastes en clair et sombre, alternatives textuelles des graphiques.
- i18n : phrases construites par concaténation, pluriels, formats de dates et nombres selon la langue.
- Cohérence de l'interface : composants réutilisés plutôt que recréés.

### 11. Données, base et conformité
- Migrations : réversibles, sans perte, compatibles avec les données en production.
- Intégrité : contraintes d'unicité, `on_delete`, valeurs par défaut, champs JSON validés.
- Données personnelles (RGPD) : minimisation, suppression d'un compte et de ses données, durée de conservation, export.

### 12. Exploitation et déploiement
- Dockerfiles (image de base, utilisateur non-root, couches, taille), `docker compose` (healthchecks, redémarrage, volumes, réseau), configuration nginx/caddy (timeouts, compression, cache des fichiers statiques).
- Configuration par variables d'environnement, valeurs par défaut sûres (`DEBUG=False`, `ALLOWED_HOSTS`).
- Journaux exploitables, supervision (Prometheus, Grafana, Alertmanager dans `monitoring/` : alertes utiles, seuils), sauvegarde et restauration de PostgreSQL (`backup/backup.sh` : fréquence, rotation, restauration testée).
- Documentation : README à jour avec le code (arborescence, API, schémas).

## Format de la réponse
1. **Synthèse** (10 lignes max) : état général, 3 forces, 3 risques principaux.
2. **Constats**, triés par gravité puis par domaine, chacun avec :
   - Gravité : 🔴 Critique (faille, perte de données, calcul faux) · 🟠 Majeur · 🟡 Mineur · 🔵 Suggestion
   - Domaine (1 à 12), fichier:ligne, extrait, problème, impact, correction proposée, effort (S / M / L), certitude (confirmé / à vérifier).
3. **Plan d'action** : les 10 corrections à faire en premier, chacune pensée comme une PR indépendante (titre de PR en français).
4. **Questions ouvertes** : ce qui demande une décision du propriétaire du projet.
