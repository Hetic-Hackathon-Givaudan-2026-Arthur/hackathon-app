# Correctif — choix client direct, décembre 2026

À installer avec `accordel_backend_choix_direct.zip`. Conserver les fichiers `.env` du projet. Les animations, micros, images existantes, WebP optimisés du catalogue distant, deltas et export sont conservés.

## Parcours

1. Le commercial lance un moment de choix après détection d'une catégorie.
2. Le client sélectionne son visuel, puis le bouton Valider lance l'animation et transmet le choix.
3. Le navigateur commercial ajoute automatiquement l'image sélectionnée et le mot associé à son moodboard. Aucune confirmation humaine du commercial. Son état est synchronisé vers tous les clients ; la scène se ferme automatiquement.

## Cause corrigée

`openChoiceRequest()` génère un nonce `32 caractères hexadécimaux:catégorie` (ex. `...:fruit`). Le backend précédent exigeait un nonce sans suffixe et écartait silencieusement les actions. Le serveur corrigé accepte les suffixes `fruit`, `sud`, `peau` correspondant à la catégorie et les anciens nonces sans suffixe. Les identifiants de salles et les jetons d'authentification restent stricts. Un message invalide donne un accusé `rejected` explicite.

`choice-receipt:forwarded` est un accusé de relais, pas une demande de validation humaine. `interaction.lastDecision` confirme techniquement l'application automatique. Les choix en transit restent en mémoire 20 s maximum et sont retransmis si nécessaire avec le même nonce ; le commercial ignore les doublons. La scène reste ouverte pendant une reconnexion. En cas d'échec, la vue client se débloque et affiche une erreur. La durée de 20 s concerne uniquement le réseau, pas une décision humaine.

## Installation et vérification

- Remplacer les dossiers web et backend, conserver `backend/.env` et `web/.env.local`. Aucun changement d'index ou de bucket.
- En développement avec ngrok : `DATA_AI_BACKEND_URL=http://127.0.0.1:8001`, `VITE_DATA_AI_WS_URL=`. Redémarrer backend et frontend, garder Ollama et ngrok actifs.
- Fermer les anciens onglets, recharger les deux navigateurs, créer un nouvel atelier et partager son nouveau lien. Si une ancienne version PWA reste en cache, désinscrire son service worker dans DevTools puis recharger.
- Tester Agrumes (notamment pamplemousse), Sud, sensations peau ; vérifier l'image des deux côtés et la fermeture de la scène, sans clic commercial supplémentaire. Vérifier également une coupure réseau brève, puis une reconnexion.
- `atelier.choice.forwarded` indique un relais réussi, `atelier.choice.rejected` un message invalide, `atelier.choice.closed` une demande périmée, `atelier.choice.waiting` l'absence de commercial disponible. Un ancien lien vers une salle inconnue peut produire `waiting` / fermeture 4004 ; ce problème est distinct du format des choix.

## Tests

`npm test` (sept suites), `npm run check:session-network -- http://127.0.0.1:8001/` (test de deux WebSockets avec le vrai générateur d'identifiants, résolution du choix, construction d'image et publication simulée côté commercial). Les tests réseau ne pilotent pas l'interface React. Build React complet et test visuel via ngrok à effectuer sur la machine de développement.
