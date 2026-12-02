# Accordel — vue client compacte

Version fondée sur `web(7).zip`. Aucune modification du backend, du contrat WebSocket, du stockage Neon ou des dépendances npm.

## Vue en direct

- En-tête léger : logo, entreprise, état de la session, micro et plein écran. Le grand bloc de présentation est supprimé.
- Ordinateur : moodboard à gauche ; sphère 3D et palette globale, mots et inspirations à droite. Les quatre zones sont visibles dans la fenêtre. Chaque liste peut défiler indépendamment lorsque son contenu dépasse l'espace disponible.
- Les nouveaux visuels et les nouvelles idées apparaissent en tête, avec les animations de révélation existantes. Aucun défilement forcé de la page : le client peut examiner les anciens éléments sans perdre la sphère.
- Mobile : moodboard au-dessus, sphère compacte et deux colonnes de texte en dessous. Les fenêtres exceptionnellement basses (moins de 431 px) autorisent un défilement normal pour éviter de rendre les contrôles inaccessibles.
- Le micro reste à activation volontaire, ses états et ses erreurs sont transmis comme auparavant. Les scènes de choix restent des dialogues déclenchés par le commercial. Les choix validés sont déjà représentés dans le moodboard et les mots, donc leur bloc récapitulatif redondant est supprimé.
- L'export HTML final garde sa mise en page éditoriale imprimable.

## Partage

Le bouton « Partager la vue client » publie l'état de la session et copie son URL dans le presse-papiers. Un indicateur « Lien copié » confirme la réussite ; si la permission est refusée, un champ permet la copie manuelle. Le démarrage de la session ne force plus l'ouverture d'une fenêtre.

**Limite existante :** le lien utilise toujours BroadcastChannel et localStorage. Il synchronise les onglets ou fenêtres de la même origine, dans le même profil de navigateur, sur le même appareil. Il ne constitue pas un lien collaboratif à distance. Ne pas fermer l'onglet commercial. Une synchronisation multi-appareils nécessiterait un relais serveur ; elle n'a pas été ajoutée ici.

## Ressources

Les quatre photos AVIF de la catégorie Sud présentes dans le ZIP source sont préservées, dans `bank` et `fallback`. Les chemins sont adaptés à leurs extensions réelles. Le port reste une illustration JPG. Les crédits des photos fournies par l'équipe doivent être complétés avant diffusion.

## Vérification

- `npm test` : cinq suites réussies, avec tests supplémentaires de copie du lien et chemins AVIF.
- Analyse syntaxique : 44 fichiers TS/TSX, 12 feuilles CSS.
- Contrôle dans Chromium sur un assemblage HTML représentatif avec les vraies feuilles de style et les photos du ZIP (pas l'application React compilée) : 1366×768, 1280×720, 1024×600, 390×844, 320×568 ; aucune page ne dépasse la fenêtre, les zones sont visibles et les photos décodées.
- Build TypeScript/Vite complet et lint non exécutés : dépendances absentes du ZIP, cache npm incomplet et accès au registre non abouti dans cet environnement.
- Le fonctionnement réel du presse-papiers, des micros, de la synchronisation entre onglets et des scènes doit être vérifié sur l'application démarrée.

Depuis la racine du monorepo : `npm ci --no-audit --no-fund --prefer-offline`, `npm run dev -w web`, puis `npm run build -w web`.
