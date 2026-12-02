# Accordel — transport d'images optimisé

Utiliser avec le ZIP backend optimisé. Les images S3 sont maintenant des URLs HTTP(S) signées, les WebSockets transportent les métadonnées et les mises à jour différentielles des champs du moodboard. La vue client, les deux micros, le pilotage des choix, la palette et l'export HTML autonome sont conservés. Le navigateur calcule la palette sur les images WebP avec CORS, l'export les intègre au fichier au moment du téléchargement.

En local et ngrok, `.env.local` :

```
DATA_AI_BACKEND_URL=http://127.0.0.1:8001
VITE_DATA_AI_WS_URL=
```

Le proxy Vite prend en charge `/ws` et `/api/images`. En production séparée Netlify, utiliser `VITE_DATA_AI_WS_URL=wss://<backend-azure>/ws/analyse`. L'URL HTTP des images est résolue depuis l'origine du WebSocket IA. Redémarrer Vite / reconstruire Netlify après le changement de config. Garder la même origine HTTPS des deux vues et générer un nouveau lien de partage.

Contrôle : `npm test` (six suites), `npm run build -w web` depuis la racine, puis test réel à deux appareils. Voir `backend/README_OPTIMISATION.md` pour le script de préconversion et les tests. Les URLs sont temporaires ; exporter le brief avant expiration. Pas de nouvelles dépendances npm. Le build complet n'a pas été vérifié dans l'environnement de préparation (cache npm incomplet).
