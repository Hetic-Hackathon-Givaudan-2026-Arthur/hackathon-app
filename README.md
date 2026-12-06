# Accordel — Hackathon Givaudan × HETIC 2026

**Application en production : [https://accordel.netlify.app/](https://accordel.netlify.app/)**

Groupe 02 — Tech-lead : Arthur Guillemin.

Accordel accompagne les rendez-vous de création olfactive. L'application transforme une conversation entre un commercial et son client en un moodboard collaboratif : intentions, mots-clés, images et palette de couleurs. Elle aide à formaliser un brief créatif destiné au parfumeur ; elle ne génère pas de formule de parfum.

## Parcours de démonstration

1. Ouvrir l'application sur un navigateur récent (Chrome recommandé pour la reconnaissance vocale).
2. Créer un atelier depuis l'interface commerciale et ouvrir le lien de partage sur un deuxième appareil.
3. Autoriser le microphone et prononcer deux segments distincts, par exemple : « Nous recherchons un parfum frais, avec des notes d'agrumes. » puis « Nous voulons une ambiance lumineuse et méditerranéenne. »
4. Observer les concepts et les images qui alimentent progressivement le moodboard et la sphère de couleurs.
5. Déclencher un choix visuel, par exemple Agrumes, depuis l'interface commerciale. Sélectionner une option côté client. Le choix enrichit le moodboard synchronisé.
6. Exporter le brief depuis l'interface commerciale.

Le serveur peut être en veille : prévoir un délai au premier accès. Le microphone nécessite une autorisation du navigateur et un contexte sécurisé (HTTPS ou localhost). L'application peut être installée comme PWA sur les navigateurs compatibles ; les fonctions collaboratives et IA nécessitent Internet.

### Ce qui fonctionne réellement et ce qui est simulé

- Réel : transcription côté navigateur, analyse des segments avec Qwen, recherche sémantique d'images existantes, synchronisation des ateliers par WebSocket, choix du client et construction du moodboard.
- Prédéfini : les catégories et options visuelles des choix multiples (Agrumes, Le Sud, Sensation peau). Elles sont issues d'une banque locale et ne sont pas générées dynamiquement par le LLM.
- Cache : les embeddings des images sont précalculés et les images sont optimisées et mises en cache. En revanche, il n'y a pas de cache de réponses LLM ni d'indicateur de provenance « cache/direct » conforme au dispositif du cours. L'inférence textuelle est réalisée en direct sur CPU. C'est un écart assumé à la stratégie de cache recommandée, avec des risques de latence et de consommation de ressources.

## Stack technique

| Brique                | Technologie                                     |
| --------------------- | ----------------------------------------------- |
| Frontend              | React, TypeScript, Vite, vite-plugin-pwa        |
| Reconnaissance vocale | Web Speech API du navigateur                    |
| Backend               | Python 3.12, FastAPI, Uvicorn                   |
| Temps réel            | WebSockets natifs, messages JSON                |
| Analyse textuelle     | Ollama, `qwen2.5:1.5b`                          |
| Recherche visuelle    | SigLIP 2, PyTorch, embeddings de 768 dimensions |
| Données               | PostgreSQL Neon, extension pgvector             |
| Images                | Stockage compatible S3, variantes WebP          |
| Production            | Netlify, Azure Container Apps, Docker, GHCR     |

## Architecture

```mermaid
flowchart TD
  C[Commercial - navigateur] <-->|WSS /ws/session| A[FastAPI]
  U[Client - navigateur] <-->|WSS /ws/session| A
  C <-->|WSS /ws/analyse| A
  A <-->|HTTP interne localhost:11434| O[Ollama - Qwen]
  A --> E[SigLIP 2 - embedding texte]
  E --> P[(Neon - pgvector)]
  P --> A
  A <-->|Images| S[(S3 privé)]
  C -->|HTTPS /api/images/token| A
  U -->|HTTPS /api/images/token| A
```

Le frontend est servi par Netlify ; une fois chargé, le navigateur communique directement avec FastAPI. Le backend regroupe les segments (deux par batch dans la configuration de démo), envoie les résultats textuels puis les résultats visuels. SigLIP compare les concepts avec les vecteurs des images déjà indexées ; pgvector utilise la distance cosinus pour sélectionner les images existantes. Les images ne sont pas générées par l'IA.

`/ws/session` maintient des rooms en mémoire. Le commercial publie l'état du moodboard ; un client reçoit un snapshot complet puis les champs modifiés (deltas). Les choix du client sont relayés vers le commercial. Les URL signées des images sont transmises plutôt que les fichiers Base64 ; le navigateur télécharge les fichiers séparément.

## Démarrage en local

### Prérequis

- Git, Node.js 24 et npm ; Python 3.12 avec `venv`.
- [Ollama](https://ollama.com/download) installé et démarré sur la machine.
- Accès à une base PostgreSQL Neon avec pgvector et au catalogue d'images S3 de l'équipe.
- Une connexion Internet pour les modèles au premier lancement et les services de données.

Docker Desktop est nécessaire pour construire les images de production, mais pas pour ce mode de développement natif. Un Dev Container éventuel doit être configuré pour joindre Ollama sur la machine hôte ; `localhost` dans un conteneur ne désigne pas le Mac hôte.

### 1. Cloner le dépôt

```bash
git clone https://github.com/Hetic-Hackathon-Givaudan-2026-Arthur/hackathon-app.git
cd hackathon-app
npm ci
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
```

Les commandes ci-dessous sont prévues pour macOS/Linux depuis la racine du dépôt, sauf indication contraire. Sous Windows, adapter l'activation de l'environnement virtuel.

### 2. Configurer les variables locales

```bash
cp -n backend/.env.example backend/.env
cp -n web/.env.example web/.env.local
```

Compléter `backend/.env` avec les identifiants **actuels** transmis par l'équipe via un canal sécurisé. Les valeurs d'exemple ne permettent pas d'accéder aux services.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DB?sslmode=require
AWS_ENDPOINT_URL_S3=https://YOUR-S3-ENDPOINT
AWS_ACCESS_KEY_ID=YOUR_KEY
AWS_SECRET_ACCESS_KEY=YOUR_SECRET
AWS_REGION=eu-central-1
ASSETS_BUCKET=unsplash
ASSETS_PREFIX=
CLIP_MODEL=google/siglip2-base-patch16-224
CLIP_MODEL_REVISION=75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2
CLIP_DEVICE=auto
CLIP_INDEX_BATCH_SIZE=8
CLIP_DOWNLOAD_WORKERS=6
ASSETS_AUTO_INDEX=false
ASSETS_REFRESH_SECONDS=120
ASSETS_SEARCH_CANDIDATES=12
ASSETS_IMAGES_PER_BATCH=2
BATCH_SIZE_THRESHOLD=2
VISUAL_USE_LLM2=false
OLLAMA_BASE_URL=http://127.0.0.1:11434
LLM1_MODEL=qwen2.5:1.5b
LLM2_MODEL=qwen2.5:1.5b
```

Utiliser la base Neon et le bucket correspondant au catalogue courant. Une ancienne `DATABASE_URL` peut pointer vers un projet dont le quota est épuisé. Les variables déjà exportées dans le terminal peuvent prendre le dessus sur `.env`.

Dans `web/.env.local` :

```dotenv
DATA_AI_BACKEND_URL=http://127.0.0.1:8001
VITE_DATA_AI_WS_URL=
```

Le proxy Vite relaie `/ws` et `/api/images` vers le backend local. Ne jamais placer un secret dans une variable `VITE_…` : elle est destinée au navigateur.

### 3. Démarrer Ollama (terminal 1)

```bash
ollama serve
```

Si le service est déjà lancé via l'application Ollama, ne pas lancer une seconde instance. Dans un autre terminal :

```bash
ollama pull qwen2.5:1.5b
ollama list
curl -fsS http://127.0.0.1:11434/api/tags
```

### 4. Initialiser le catalogue si nécessaire

Pour une nouvelle base, exécuter `backend/migrations/001_image_vectors.sql` dans le SQL Editor Neon de la base ciblée. Cette migration crée l'extension vector et la table `public.accordel_image_vectors` sans supprimer les données existantes.

Si le catalogue n'est pas encore indexé avec la révision de SigLIP configurée, lancer une indexation incrémentale depuis `backend/`, avec le venv activé :

```bash
python -m scripts.index_images --env-file .env
python -m scripts.search_images "agrumes, fraîcheur, lumière méditerranéenne" --env-file .env
```

Inutile de réindexer à chaque démarrage. Changer de modèle ou de catalogue peut imposer une nouvelle indexation. Le premier chargement de SigLIP télécharge ses poids ; `CLIP_DEVICE=auto` permet d'utiliser notamment MPS sur un Mac Apple Silicon. En production, utiliser CPU et `ASSETS_AUTO_INDEX=false`.

### 5. Démarrer FastAPI (terminal 2)

```bash
source .venv/bin/activate
cd backend
python -m uvicorn entrypoints.websocket_api:app --host 127.0.0.1 --port 8001 --env-file .env
```

API locale : [http://127.0.0.1:8001/docs](http://127.0.0.1:8001/docs). Le document OpenAPI permet de vérifier que le processus répond, mais ne garantit pas que Neon, S3 et Ollama fonctionnent.

### 6. Démarrer React (terminal 3, depuis la racine)

```bash
npm run dev -w web -- --force
```

Application locale : [http://localhost:5173](http://localhost:5173).

Pour un test sur deux appareils, utiliser le lien public de production ou un tunnel HTTPS vers Vite en développement (par exemple `ngrok http 5173`). Garder le proxy local actif. `localhost` désigne la machine de chaque utilisateur et ne peut pas servir de lien distant.

## Tests et diagnostic

```bash
# Depuis la racine du dépôt
npm run test -w web
npm run build -w web
# Depuis backend/, avec le venv activé
python -m unittest discover -s tests
```

| Symptôme                                 | Vérification                                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `ollama.request.failed` / `ConnectError` | Ollama démarré, port 11434, modèle installé, URL correcte                                     |
| `visual.worker.failed` / quota Neon      | Projet et `DATABASE_URL` actuels, quotas et accès à la base                                   |
| Pas d'images pertinentes                 | Vérifier les vecteurs du catalogue, le modèle et sa révision ; tester `scripts.search_images` |
| Les deux écrans ne se synchronisent pas  | Même room, connexion `/ws/session`, URL WebSocket publique et état du serveur                 |
| Images absentes après redémarrage        | Vérifier les URL signées, les secrets et les accès S3 ; recréer un atelier si nécessaire      |

## Déploiement

Le frontend est construit sur Netlify depuis le dépôt GitHub (`npm --workspace web run build`, publication `web/dist`). La branche de production doit être `main` pour le jalon `m3`. En production, le frontend utilise `VITE_DATA_AI_WS_URL=wss://accordel.nicestone-57a93db2.francecentral.azurecontainerapps.io/ws/analyse`.

Le backend est déployé manuellement avec des images Docker Linux AMD64 versionnées, publiées sur GitHub Container Registry (GHCR). Azure Container Apps les récupère lorsqu'une mise à jour est déclenchée. L'Environment `env-accordel-standard` se trouve en France Central, profil Consumption ; la Container App `accordel` regroupe FastAPI (2 vCPU/4 Gio) et Ollama (2 vCPU/4 Gio) au sein d'un réplica. L'ingress expose FastAPI sur le port interne 8000, Ollama communique localement sur 11434. Les secrets sont injectés au démarrage.

Le dimensionnement visé est 0 à 1 réplica, avec réveil à la première sollicitation et état des sessions en mémoire. L'objectif est 0 € déboursé grâce aux crédits étudiants et offres gratuites ; la consommation des crédits et les quotas restent à surveiller. Les machines de développement ne sont pas nécessaires en production.

Pour les commandes de mise à jour, les limites et le retour arrière, voir l'ADR de déploiement dans `docs/adr/`.

## Documentation et limites

- [Indexation des images](backend/README_INDEXATION.md)
- [Optimisation du transfert d'images](backend/README_OPTIMISATION.md)
- [Architecture réseau](backend/README_RESEAU.md)
- [Rétrospective collaboration](docs/retrospectives/collaboration.md)
- [Rétrospective IA](docs/retrospectives/ia.md)

Ce prototype ne propose pas d'authentification complète, de sauvegarde durable des ateliers ni de haute disponibilité. La reconnaissance vocale dépend du navigateur ; les échanges nécessitent une connexion. Utiliser uniquement des données de démonstration non confidentielles. Ne jamais commiter un `.env`, une clé S3, une chaîne PostgreSQL réelle ou un fichier de configuration Azure contenant des secrets.
