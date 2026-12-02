# Accordel – recherche directe SigLIP 2 + Neon pgvector

## Architecture et compatibilité

S3 (images originales) → SigLIP 2 (encodeur image) → Neon (vecteurs 768 dimensions). Pendant un rendez-vous : transcription → LLM1 Ollama → mots-clés visuels + intention → SigLIP 2 (encodeur texte) → recherche cosinus SQL → images S3 → WebSocket existant `/ws/analyse`. Aucun captioning, aucune écriture de JSON dans S3. LLM2 est optionnel (`VISUAL_USE_LLM2=true`), désactivé par défaut pour la latence. LLM1 et ses données textuelles restent inchangés côté WebSocket ; ses mots-clés sont conservés en interne pour la recherche. Les vecteurs sont associés à une version immuable du modèle et à un catalogue (endpoint, bucket, préfixe). Les anciens vecteurs EmbeddingGemma ne sont pas compatibles : une nouvelle vectorisation est nécessaire. L'ancien fichier JSON S3 n'est ni lu ni modifié.

Les modèles se choisissent dans le fichier `.env` : `LLM1_MODEL` pour l'analyse, `LLM2_MODEL` pour la reformulation visuelle optionnelle, et `CLIP_MODEL` avec `CLIP_MODEL_REVISION` pour la recherche d'images. Le modèle SigLIP sélectionné doit produire des vecteurs de 768 dimensions. Après en avoir changé, réindexer le catalogue avec le script ci-dessous. Les noms et valeurs de départ sont dans le fichier racine `.env.example`.

## 1. Garder la configuration de l'équipe

Sauvegarder le `.env` LOCAL ACTUEL (nouveau bucket), puis remplacer le dossier backend et recopier ce fichier. L'archive ne contient volontairement aucun identifiant. `.env.example` documente les variables ; ne pas écraser le vrai `.env`. Le `DATABASE_URL` doit être une chaîne PostgreSQL Neon standard avec SSL (`sslmode=require`), pointant vers la base et la branche choisies. Garder les variables AWS/S3 et Ollama actuelles. Éviter les secrets dans Git ou dans le frontend. Si vous avez déjà partagé des identifiants en clair, les renouveler et mettre à jour les environnements.

## 2. Initialiser Neon

Dans https://console.neon.tech : ouvrir le projet, sélectionner la branche et la base correspondant à `DATABASE_URL`, ouvrir SQL Editor, exécuter le contenu de `migrations/001_image_vectors.sql` avec un rôle autorisé. La migration crée l'extension et une seule table dédiée, sans supprimer ni modifier les autres tables. Si l'utilisateur applicatif est différent du créateur, lui donner SELECT/INSERT/UPDATE/DELETE sur `public.accordel_image_vectors` et USAGE sur le schéma `public` (selon votre politique de droits). Vérifier que le compte applicatif a accès à la table.

```sql
SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';
SELECT bucket, model_id, count(*) AS indexed_count
FROM public.accordel_image_vectors
GROUP BY bucket, model_id ORDER BY bucket, model_id;
```

Recherche exacte cosinus par défaut : adaptée à quelques centaines d'images. Le modèle a 768 dimensions. Pas d'index HNSW prématuré, ni nouveau service de base de données. Le SQL utilise des paramètres, isole les catalogues et exclut les images déjà montrées à la session.

## 3. Installer (Python 3.12 recommandé)

Depuis la racine `hackaton-app` :

```bash
source .venv/bin/activate
cd backend
python -m pip install -r requirements.txt
```

SigLIP 2 est téléchargé automatiquement depuis Hugging Face au premier usage (~1,5 Go de poids, plus dépendances), puis mis en cache. Pas besoin de `ollama pull` pour le modèle visuel. Le modèle et le prétraitement sont identiques sur Mac, GPU distant et Azure. `CLIP_DEVICE=auto` sélectionne CUDA, puis MPS (Apple Silicon), puis CPU. En cas d'opérateur MPS non supporté, essayer `PYTORCH_ENABLE_MPS_FALLBACK=1`, ou `CLIP_DEVICE=cpu`. Pour limiter la RAM, `CLIP_INDEX_BATCH_SIZE=2` ou 4. Sur GPU, tester 16 ou 32 selon la mémoire. Laisser `ASSETS_AUTO_INDEX=false` pour éviter la concurrence entre indexation et analyse pendant une démo.

## 4. Indexer le catalogue

Arrêter l'ancien backend et toute indexation de l'ancien système avant de migrer. Exécuter un seul indexeur par catalogue à la fois (le CLI ou le worker automatique, pas les deux simultanément). Le script est incrémental par clé S3 et ETag et télécharge plusieurs images à la fois. Il commit chaque lot en SQL ; une relance réutilise les lots déjà enregistrés. Les images supprimées ou modifiées sont retirées du catalogue SQL au prochain scan complet, puis les images modifiées sont réindexées. Une image illisible ou un téléchargement échoué est signalé, pas compté comme indexé ; relancer après correction. Le script ne supprime jamais les objets S3.

```bash
python -m scripts.index_images --env-file .env
# alias compatible : python -m scripts.index_clip_images --env-file .env
```

Le premier log `indexed_count=0` est attendu pour ce nouveau modèle. Exemple de sortie (illustratif) :

```text
visual.index.loaded indexed_count=0
visual.image_catalog.scanned prefix= image_count=674
visual.encoder.loading model=google/siglip2-base-patch16-224 device=mps
visual.encoder.ready ...
visual.index.batch_committed indexed_count=8 total=674 failed_count=0
...
```

En fin de traitement, le résumé JSON doit avoir `pending_count=0`, `failed_count=0`, et un nombre indexé égal au nombre d'images. Un code de sortie non nul signale un catalogue vide ou incomplet. Les mêmes commandes fonctionneront après l'ajout de nouvelles images, sans retraiter les objets dont l'ETag est inchangé. Pour déporter l'indexation, utiliser le même dossier backend et les mêmes variables (via secrets) sur une machine GPU compatible, `CLIP_DEVICE=cuda`, puis arrêter la machine une fois l'indexation finie. Le serveur lit les vecteurs dans Neon ; aucun transfert manuel de l'index.

## 5. Tester avant la démo

```bash
python -m scripts.search_images "bergamote, agrumes, lumière méditerranéenne" --env-file .env
python -m scripts.search_images "jasmin, fleurs blanches, bois de santal" --env-file .env
```

Cette commande interroge le vrai modèle et Neon sans Ollama ni frontend et affiche les clés des images classées. Comparer les résultats à la banque réelle ; le modèle ne comprend pas une odeur directement, mais rapproche texte et concepts visuels. Les scores cosinus ne sont pas des probabilités. Puis démarrer Ollama et le backend :

```bash
python -m uvicorn entrypoints.websocket_api:app --host 127.0.0.1 --port 8001 --env-file .env
```

Le backend préchauffe SigLIP en tâche asynchrone au lancement. Attendre `visual.search.ready` avant un rendez-vous. La recherche ne liste pas le bucket et ne déclenche pas d'indexation. La première requête peut attendre le chargement du modèle. Frontend : depuis la racine `npm run dev -w web -- --force`. Le protocole JSON + trames binaires est inchangé ; deux images distinctes par analyse par défaut, envoyées progressivement. La recherche SQL exclut celles déjà proposées à la session (mémoire du processus).

## 6. Déploiement

Le Dockerfile utilise PyTorch CPU pour Linux, contexte à la racine du dépôt (`docker build -f backend/Dockerfile .`). Injecter les variables via les secrets Azure, jamais par COPY du `.env`. Ollama doit être accessible à `OLLAMA_BASE_URL` (par exemple sidecar). Le modèle SigLIP doit également être disponible côté backend pour encoder les requêtes texte ; prévoir le cache Hugging Face (`HF_HOME` sur un volume persistant ou téléchargement lors du build) et suffisamment de RAM pour les deux modèles. Le GPU n'est pas obligatoire pour la recherche temps réel. Indexer en local ou sur GPU séparé ; `ASSETS_AUTO_INDEX=false` en production. Mesurer la latence CPU et la RAM avant de sélectionner la taille d'instance Azure. Pour la démo, une seule réplique backend, car les sessions, la file et la déduplication sont en mémoire ; un déploiement multi-réplique demanderait une gestion distribuée des sessions. Ne pas exposer l'application publiquement sans authentification : le WebSocket historique ne la met pas en œuvre. Pour une démo publique, protéger l'accès au niveau de l'infrastructure.

## 7. Tests et limites

`python -m unittest discover -s tests -v` : tests unitaires avec faux encodeur, stockage et base simulés, validation des paramètres SQL et contrat WebSocket. La connexion à votre Neon, l'inférence réelle avec le modèle et la latence sur votre Mac/Azure doivent être validées sur votre environnement. Aucune migration n'a été exécutée à distance. Le pipeline d'indexation et la recherche peuvent partager le GPU si le mode automatique est activé ; la recherche peut alors attendre le lot d'inférence en cours. Ne pas interpréter le temps estimé comme une garantie.
