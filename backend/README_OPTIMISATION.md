# Accordel – optimisation réseau et images (multi-machines)

## À conserver

- Le `.env` réel du backend (hors Git), le bucket courant, `DATABASE_URL`, `ASSETS_PREFIX`, `CLIP_MODEL` et `CLIP_MODEL_REVISION` exactement comme lors de l'indexation. Aucun secret n'est livré.
- Les originaux et leurs ETags, les lignes pgvector, les animations, choix et microphones. Pas de migration ni réindexation nécessaire pour la conversion.
- `ASSETS_AUTO_INDEX=false` pour l'atelier. Un seul processus/réplique backend, comme dans la version précédente.

## Préparation des variantes (Neon Object Storage, pas PostgreSQL)

Après remplacement du backend, depuis la racine du dépôt :

```bash
source .venv/bin/activate
cd backend
python -m pip install -r requirements.txt
python -m scripts.optimize_images --env-file .env
python -m scripts.optimize_images --env-file .env --apply --limit 10 --workers 4
python -m scripts.optimize_images --env-file .env --apply --workers 4
```

La première commande du script est une simulation (listage seulement). La deuxième crée dix variantes de test si disponibles. La troisième complète les variantes manquantes. Les résultats sont écrits sous `__accordel_optimized/v1/` dans **le même bucket**, à partir de la clé + ETag de l'original. Les photos sources ne sont jamais remplacées, déplacées ni supprimées. Les variantes sont exclues des futures recherches et indexations SigLIP. Le script ne se connecte pas à PostgreSQL et ne nécessite ni Ollama ni GPU. Les variantes déjà présentes sont ignorées ; relancer après interruption. Si un original change, réindexer cet original normalement puis relancer le script : sa nouvelle version aura une nouvelle clé dérivée. Les anciennes variantes ne sont pas supprimées automatiquement. Les objets AVIF restent exclus si le catalogue d'origine ne les indexait pas.

WebP : grand côté <= 1200 px, proportions et orientation conservées, qualité initiale 80, adaptation vers une cible de 250 000 octets (pas une garantie absolue), métadonnées EXIF retirées, première image des GIF animés. Le résumé affiche les compteurs et octets d'entrée/sortie, uniquement pour les images converties pendant ce lancement. Prévoir un surcroît d'espace S3 ; vérifier le quota du projet. Les originaux sont toujours stockés. Un échec individuel n'arrête pas tout le traitement ; consulter `failed` et relancer.

## Nouveau transport

- `/ws/analyse` annonce `image_url` (chemin signé) au lieu d'émettre les bytes pour les images S3. `byte_length=0` et `url_count=1` sont donc normaux dans les logs de livraison. L'ancien transport binaire reste compris par le nouveau frontend pour les autres adaptateurs/tests.
- `GET /api/images/<jeton>` sert uniquement les variantes correspondant aux originaux sélectionnés. Les deux navigateurs chargent les WebP via HTTP(S). Cache local serveur limité à 16 Mio/128 images et cache HTTP privé d'une heure. Variante absente : création à la demande à partir de l'original (plus lente que la préconversion). Si l'original a changé depuis l'indexation, réindexer cet original.
- Les URLs signées sont valides 24 à 48 h selon l'heure de création. Le jeton est une capacité partageable, pas un secret AWS ; éviter de publier des liens sensibles. `ASSETS_URL_SECRET` facultatif : générer `python -c 'import secrets; print(secrets.token_hex(32))'` et stocker comme secret backend. Sans configuration, un secret est généré au démarrage ; les anciennes URLs cessent de fonctionner après redémarrage. L'export HTML réembarque les images et reste autonome si réalisé avant expiration.
- CORS autorisé sur la seule route d'images pour la palette et l'export depuis Netlify. L'ancien endpoint d'analyse reste tel quel au niveau authentification ; ne pas exposer durablement sans contrôle d'accès et limitation de débit. Les images en cache ne se retrouvent pas publiquement listées.
- `/ws/session` négocie le mode delta : état complet à la première connexion et après reconnexion ; ensuite, seulement les champs modifiés (la liste de références d'images si elle change, pas les fichiers). La reconnexion reste automatique. Une ancienne vue sans delta peut toujours lire les états complets, mais utiliser les deux ZIP ensemble pour bénéficier des URLs.
- Les déconnexions pendant les livraisons sont interceptées ; les résultats envoyés à une connexion fermée ne sont pas garantis rejoués. Le partage récupère son état serveur, pas une garantie de livraison IA exactement une fois.

## Ollama

Options facultatives : `OLLAMA_NUM_PREDICT=384`, `OLLAMA_KEEP_ALIVE=15m`, `OLLAMA_TIMEOUT_SECONDS=30`. La limite de tokens réduit le risque de génération interminable mais une réponse trop longue peut être tronquée ; ajuster si nécessaire. Le modèle reste chaud plus longtemps (mémoire). Une erreur d'analyse est signalée sans fermer volontairement le WebSocket. Aucune promesse de temps de réponse cloud.

## Local / ngrok

Dans `web/.env.local` :

```
DATA_AI_BACKEND_URL=http://127.0.0.1:8001
VITE_DATA_AI_WS_URL=
```

Démarrer Ollama, puis le backend (`python -m uvicorn entrypoints.websocket_api:app --host 127.0.0.1 --port 8001 --env-file .env`), puis Vite (`npm run dev -w web -- --force`, depuis la racine). Ngrok continue vers 5173. Le proxy Vite transmet `/ws` et `/api/images`. Ouvrir le domaine HTTPS ngrok des deux côtés et partager un nouveau lien client.

## Azure / Netlify

Reconstruire et déployer l'image Docker backend avec ces modifications ; conserver les secrets Azure et les variables du nouveau bucket et du modèle épinglé, `CLIP_DEVICE=cpu`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, `ASSETS_AUTO_INDEX=false`. Une seule réplique, un seul worker. Réutiliser l'image Ollama existante. Côté Netlify, rebuild avec `VITE_DATA_AI_WS_URL=wss://<backend-azure>/ws/analyse`. Les deux WebSockets et les URLs d'images utiliseront ce même backend HTTPS. Pas de réindexation lors du déploiement. Préchauffer les modèles et vérifier les ressources/coûts avant un test réel. L'état des ateliers reste en mémoire : ne pas redémarrer pendant l'atelier.

## Vérification

- `python -m unittest discover -s tests` (définir `LLM1_MODEL` et `LLM2_MODEL` pour les tests si besoin ; pas d'appel distant nécessaire).
- `npm test` puis `npm run build -w web` depuis la racine. `npm run check:session-network -- http://127.0.0.1:8001/` depuis web vérifie deux sockets réelles, les deltas et l'arrivée tardive.
- Dans Chrome > Network : `/ws/analyse` doit envoyer un JSON avec `image_url`; `/api/images/...` doit répondre `200 image/webp`; pas de frames binaires pour les nouvelles images S3. `/ws/session` transmet des `snapshot-patch` après le premier état. Ouvrir une nouvelle vue client pour contrôler la récupération complète. Vérifier la palette, les choix et l'export HTML hors ligne. Comparer les temps d'Ollama et de recherche dans les logs ; comparer séparément taille et temps de téléchargement WebP dans le navigateur.

Tests livrés : 26 tests Python (S3 simulé, conversion Pillow réelle, signature et CORS via HTTP TestClient, exclusion du catalogue, relai WS), six suites frontend, test réseau Node/FastAPI à deux connexions. Typecheck ciblé du protocole TS réussi ; build React complet non exécuté dans le conteneur de préparation faute de dépendance npm en cache. Pas d'accès ni de modification du vrai bucket ou de la vraie base, ni de benchmark Azure/ngrok réel.
