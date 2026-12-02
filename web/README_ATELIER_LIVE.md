# Accordel — atelier éditorial, choix pilotés et deux microphones

Base : archive `accordel_web_micro_client.zip`. Backend de référence : `backend(3).zip`, consulté mais non modifié. Aucun secret n'est livré.

## Démarrage

Conserver la configuration locale du projet et le lockfile racine du monorepo. Depuis la racine :

```sh
npm ci --no-audit --no-fund --prefer-offline
npm run dev -w web
```

Ouvrir un rendez-vous, démarrer, ouvrir la vue client dans le même navigateur et le même profil. Autoriser puis activer chaque micro avec son bouton. La pause et la fin arrêtent les deux micros ; après une pause, réactiver volontairement ceux qui sont nécessaires.

## Parcours

- Une transcription finale venant de l'une ou l'autre fenêtre détecte les catégories, mais ne déclenche jamais une scène côté client.
- Le bouton de catégorie apparaît côté commercial. Un clic crée une requête unique et ouvre la scène client. Une seule scène à la fois. Fermer sans valider permet au commercial de la reproposer. Une sélection validée rejoint le moodboard et la palette globale.
- Les fruits entiers sont affichés au repos, la coupe est déclenchée au survol ou au focus ; une sélection recompose le fruit. SVG et emplacements agrandis, marges de sécurité pour les translations. Les illustrations préexistantes et les images de la banque restent inchangées.
- Les deux microphones transmettent des segments finaux, pas l'audio brut. Les segments de la vue client transitent via BroadcastChannel vers le commercial. Le commercial possède l'unique WebSocket et l'identifiant de session, avec une séquence de segments commune. Les mots déclencheurs restent dans le texte envoyé, conformément à la dernière demande (remplace l'ancien filtrage).
- Le backend fourni valide strictement `session_id`, `segment_id`, `text`. Le nom du micro est visible côté commercial uniquement, ce n'est pas une identification du locuteur.
- Le design réduit les encadrements, supprime les grands panneaux opaques et privilégie la typographie, les séparateurs fins, le vide et la couleur évolutive.

## Vérification manuelle indispensable

1. Prononcer « agrumes » : bouton côté commercial seulement.
2. Cliquer sur le bouton : scène côté client, agrumes entiers non rognés, animation de coupe au survol/focus. Valider : image et palette synchronisées.
3. Prononcer « Provence » et « texture » pendant une scène : boutons disponibles côté commercial, pas de deuxième scène avant fermeture de la première.
4. Activer les deux microphones, vérifier l'arrivée de segments des deux sources sur la transcription commerciale et le WebSocket. Tester aussi pause et fin.
5. Vérifier en petit écran et en plein écran, ainsi que l'export et la reconnexion.

## Limites

BroadcastChannel ne synchronise que des fenêtres du même navigateur/profil/origine ; pas deux appareils distants. La reconnaissance vocale Web Speech dépend du navigateur et peut limiter deux captures simultanées ; deux fenêtres sur le même appareil peuvent capter la même parole. Le texte n'est pas une diarisation et aucune déduplication approximative des paroles n'est appliquée. Les segments en attente suivent les règles de la file WebSocket existante. Les anciens README de choix/micro décrivent des versions précédentes ; ce document fait foi pour cette version.
