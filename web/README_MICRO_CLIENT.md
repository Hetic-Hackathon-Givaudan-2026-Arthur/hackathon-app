# Vue client — microphone, sphère et choix automatiques

Cette version remplace le pilotage manuel des choix décrit dans README_CHOIX_LIVE.md. Aucun changement de backend, de protocole WebSocket, de dépendance npm ou de configuration Azure/Neon.

1. Dans le rendez-vous commercial, démarrer la session. La vue client s'ouvre si elle n'a pas déjà été ouverte (sinon utiliser Vue client). Garder les deux onglets ouverts dans le même profil Chrome, sur la même origine HTTPS ou localhost.
2. Dans la vue client, cliquer sur Activer mon micro et autoriser Chrome. Le commercial reçoit le texte confirmé et provisoire via BroadcastChannel. Le texte confirmé est filtré selon les règles existantes puis envoyé au WebSocket par le commercial. Le texte complet est visible côté commercial, pas dans les snapshots client ni dans le stockage local.
3. Dire « agrumes », « le sud » ou « sensation sur la peau » : les scènes correspondantes s'ouvrent automatiquement, une par une, dans la vue client. Chaque catégorie s'ouvre au maximum une fois par rendez-vous, même si le mot est répété ; fermer la scène passe à la suivante. Aucun bouton de choix n'est affiché sur la vue commerciale. Les mots réservés restent locaux ; les autres mots continuent vers l'IA. Les résultats sélectionnés rejoignent les images.
4. Pause/fin côté commercial arrête le micro client. Après une pause, reprendre côté commercial puis réactiver le micro côté client. Le client peut aussi couper son micro lui-même. Une perte de connexion locale désactive la capture après le délai de détection de connexion.
5. La palette est calculée sur l'ensemble des sources d'images présentes, avec trois familles de couleurs pondérées et mise en cache des échantillons. Les retraits et choix locaux recalculent cette palette ; l'export HTML utilise la même méthode. La sphère est une composition CSS en relief, sans WebGL.

Limite : BroadcastChannel ne synchronise pas deux appareils ou deux profils de navigateur différents. Le microphone est celui du navigateur qui affiche la vue client (sur le même appareil dans cette architecture) ; il ne distingue pas automatiquement les locuteurs. Un seul onglet client avec microphone actif est recommandé. La reconnaissance vocale dépend du service du navigateur ; aucun audio brut n'est transmis par notre code.

## Validation locale

Depuis la racine du monorepo : `npm run build -w web`. Les tests incluent les messages de capture, la file des choix, le filtrage et la palette. Tester ensuite les deux onglets avec un vrai micro, la pause, la fin, les trois mots-clés, le retrait d'images et l'export. Le déploiement Netlify doit conserver VITE_DATA_AI_WS_URL.
