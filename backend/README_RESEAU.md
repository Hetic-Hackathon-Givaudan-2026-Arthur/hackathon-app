# Accordel — atelier partagé entre deux machines

Cette version remplace le canal local BroadcastChannel par un relais WebSocket dédié `/ws/session`. Le WebSocket `/ws/analyse`, Ollama, SigLIP, le modèle épinglé, le catalogue Neon/S3 et la mise en page compacte restent en place. Voir README_OPTIMISATION.md pour le nouveau transport d’images par URL et les deltas. Aucun nouveau paquet, aucune migration, aucune réindexation.

## Installation pour le test ngrok

1. Arrêter Vite et Uvicorn (laisser Ollama et ngrok actifs). Sauvegarder impérativement `backend/.env` hors du dossier backend, puis remplacer les dossiers `web` et `backend` par ceux des deux ZIP. Remettre le `.env` backend actuel : les ZIP ne contiennent aucun secret. Garder la même base et le nouveau bucket déjà indexé.
2. Dans `web/.env.local`, mettre :

```dotenv
DATA_AI_BACKEND_URL=http://127.0.0.1:8001
VITE_DATA_AI_WS_URL=
```

L'URL vide utilise automatiquement l'origine de la page : `ws://localhost:5173` en local, `wss://<domaine-ngrok>` à distance. Le proxy Vite `/ws` redirige les deux routes vers FastAPI, et `/api/images` les WebP. Pour un frontend Netlify séparé, garder `VITE_DATA_AI_WS_URL=wss://<backend-azure>/ws/analyse` : le partage utilise le même domaine et `/ws/session`.

3. Depuis la racine (si nécessaire, `npm ci --no-audit --no-fund --prefer-offline`) :

```bash
source .venv/bin/activate
cd backend
python -m uvicorn entrypoints.websocket_api:app --host 127.0.0.1 --port 8001 --env-file .env
```

Dans un deuxième terminal, à la racine :

```bash
npm run dev -w web -- --force
```

Ngrok doit toujours pointer vers le port 5173. Ne pas arrêter le tunnel s'il fonctionne. Si nécessaire : `ngrok http 5173`. Le port backend reste privé, accessible via le proxy Vite.

4. **Le commercial ouvre la page HTTPS ngrok, et non localhost.** Préparer le rendez-vous, démarrer la session, puis cliquer « Partager la vue client ». Envoyer le NOUVEAU lien complet avec `#client-live-...` au collègue. Ne pas utiliser un ancien lien créé avec BroadcastChannel. Le commercial doit rester sur sa page.
5. Le collègue ouvre le lien dans Chrome, voit « En direct », autorise le microphone et clique sur le micro. Le commercial peut activer le sien indépendamment. Utiliser des casques pour éviter que les deux micros captent la même voix. Le commercial reçoit les transcriptions des deux micros et les transmet au même WebSocket IA. Les choix sont toujours déclenchés par le commercial après détection d'un mot-clé.

## Vérification

Le backend doit montrer `WebSocket /ws/session [accepted]` et `atelier.join role=commercial clients=0`, puis `atelier.join role=client clients=1`. Le commercial voit le nombre de vues client connectées. Les logs habituels de `/ws/analyse` restent identiques. Tester parole, mots, images, palette, sélection, pause, reprise, fin et actualisation de la vue client. Un rafraîchissement du commercial crée un nouvel atelier : partager un nouveau lien.

Test réseau sans micro ni IA : depuis `web`, `npm run check:session-network -- http://127.0.0.1:8001/` ou utiliser l'URL publique ngrok. Il ouvre de vrais WebSockets indépendants et vérifie l'arrivée tardive, l’URL image et les mises à jour différentielles, le micro (message de transcription simulé), le choix, la pause et la fin. Tests unitaires : `npm test` dans web, `python -m unittest discover -s tests -p test_session_share.py -v` dans backend.

## Architecture et limites

- Un jeton aléatoire du commercial, jamais dans le lien, dérive un identifiant public d'atelier de 128 bits. Les invités ne peuvent pas publier d'instantané. Toute personne possédant le lien peut rejoindre cet atelier : ne pas partager publiquement. Ce n'est pas une authentification utilisateur complète.
- Dernier instantané conservé en RAM du serveur ; en cas de coupure, les clients se reconnectent automatiquement. Les états vides expirent après 30 minutes ou sont évincés si nécessaire. Un redémarrage serveur perd son cache mais le commercial encore ouvert le republie automatiquement ; fermer/recharger sa page perd son état. Les phrases prononcées pendant une coupure ne sont pas garanties.
- Limites du relais : 8 ateliers actifs/récents, 4 vues client par atelier, instantané complet limité à environ 64 Mio de caractères JSON (incluant les images base64). Les images sont transférées par morceaux de 256 Kio ; les instantanés intermédiaires sont coalescés. Pour les très longues sessions, préférer ultérieurement un stockage d'images + URLs et une synchronisation différentielle.
- Un seul processus Uvicorn et une seule réplique backend (sur Azure `max-replicas=1`), pas de stockage partagé Redis. Aucun besoin de toucher à Neon pour le partage. Pour un futur déploiement distribué, un bus partagé et une authentification seront nécessaires.
- Reconnaissance vocale toujours fournie par le navigateur (Chrome, HTTPS ou localhost). Ce sont les transcriptions, pas les flux audio bruts, qui transitent. Pas de diarisation. Les deux micros réels et le tunnel ngrok de l'équipe nécessitent une validation manuelle.
- Pour des tests privés, fermer ngrok à la fin ; les routes IA existantes restent publiques et sans authentification dédiée quand le tunnel est ouvert.
