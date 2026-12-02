# Accordel — choix interactifs en direct

Cette version est issue de `accordel_web_studio.zip` (dernière version Studio live disponible), pas de la démo scénarisée 900.care. Aucun fichier backend ni message WebSocket n'est modifié. Pas de nouvelle dépendance npm. Les trois critères sont actifs pour chaque nouveau rendez-vous ; aucune catégorie Lumière ni réglage de préparation.

## Intégration dans une branche

Depuis la racine du monorepo, créez `demo/live-triggered-choices` depuis votre branche de travail. Conservez `web/.env.local`, vos photos `web/public/images/bank/` et les crédits existants. L'archive fournit un dossier `web/` : fusionnez-le avec celui du projet (ne pas supprimer les photos). Si vous avez des modifications récentes non présentes dans le Studio fourni, examinez `git diff` avant de valider. Les fichiers d'intégration principaux sont `src/hooks/useLiveMoodboard.ts`, `src/screens/PlayScreen.tsx`, `src/features/live/TriggeredChoices.tsx`, `src/data/triggeredChoices.ts`, `src/data/imageBank.ts`, `src/styles/choices.css` et les adaptations de provenance/export.

`npm install` puis `npm run dev -w web -- --force` depuis la racine. Conservez la configuration WebSocket existante : `VITE_DATA_AI_WS_URL=ws://127.0.0.1:8001/ws/analyse` en local ou URL `wss://` du serveur en production. Pas de variable de mode démo. Le backend reçoit les segments confirmés après filtrage lexical des mots réservés aux choix. Sur Netlify, le backend doit être accessible par WSS pour les résultats live. Les choix locaux restent fonctionnels si le backend est déconnecté mais la reconnaissance vocale du navigateur doit fonctionner (Chrome et localhost/HTTPS ; le service de transcription peut nécessiter Internet).

## Déclencheurs

- Agrumes : agrume, agrumes.
- Sud : sud, Provence, provençal(e), Méditerranée, méditerranéen(ne).
- Peau : peau, sensation sur la peau, texture, mousse, eau fraîche, gel fondant, soyeuse. `gel douche` seul ne déclenche pas la catégorie.

Détection sur les segments vocaux finaux uniquement, insensible à la casse et aux accents, par mots entiers, une indication par catégorie et par rendez-vous, sans ouverture automatique. Ni filtrage des locuteurs ni compréhension de la négation : « je ne veux pas d'agrumes » signale simplement la catégorie au commercial. La sélection est toujours manuelle. Le moteur ne confond pas les sorties LLM avec les paroles prononcées.

Les quatre options de base sont affichées. Recherche FR/EN dans la banque locale : kiwi, port, soyeuse, sable fin, lait, duvet, brume. Un mot absent de la banque n'est pas inventé et ne déclenche pas de recherche à distance supplémentaire ; le WebSocket continue son flux normal, hors mots réservés. Le choix validé rejoint le moodboard, la vue client et le brief HTML ; le remplacer retire l'ancienne option de la catégorie. Les images du backend continuent d'arriver. Les cartes de choix sont exclusivement interactives dans la vue client. Le commercial voit les trois boutons, les mots détectés et les choix validés. Il déclenche, annule et rouvre les scènes et peut retirer un visuel du moodboard. Les choix sont envoyés à l’atelier par BroadcastChannel et validés contre la catégorie et l’identifiant unique de la demande commerciale active. L’atelier renvoie un instantané mis à jour aux vues client. Les deux onglets doivent être ouverts dans le même profil de navigateur et sur la même origine ; le partage entre deux appareils n’est pas pris en charge. Si la liaison locale est indisponible, la vue reste consultable mais les choix sont désactivés. Le client ne peut modifier un choix que si le commercial ouvre une nouvelle scène pendant un rendez-vous actif. L’export HTML ne contient aucun contrôle interactif.

## Banque d'images et crédits — à finaliser avant la démo

Les archives reçues ne contiennent pas la banque de photos citée dans le cahier des charges. Aucun crédit de photo n'a été inventé et aucune photo tierce non vérifiée n'est fournie. `public/images/bank/` attend les JPEG réels (1400 px environ), avec les identifiants ci-dessous et l'extension `.jpg` :

- citron, orange, mandarine, pamplemousse, kiwi
- calanques, village-pierre, oliveraie, marche, port
- mousse-legere, mousse-cremeuse, eau-fraiche, gel-fondant, soyeuse, sable-fin, lait, duvet, brume

En attendant, `public/images/fallback/` contient 19 illustrations originales provisoires en JPEG (1400 × 1000), explicitement signalées. Elles ne sont ni des photographies ni une validation de la règle D4. Remplacer de préférence toutes les illustrations par les vraies photos en déposant celles-ci dans `public/images/bank/`. Pour chaque photo, compléter `PHOTO_CREDITS` dans `src/data/imageBank.ts` avec `author`, `source`, `license`, `licenseUrl`. Vérifier les droits, l'absence de personnes, de peau visible, de logos/packaging et la distinction visuelle des deux mousses.

## Contrôle

`npm test` inclut cinq suites : protocole, agenda, partage, palette et choix. `npm run build -w web` et `npm run lint -w web` depuis la racine après installation. Les tests de logique ne remplacent pas une vérification navigateur/micro avec le vrai backend.

### Test manuel de bout en bout

1. Ouvrir la vue client dans le même navigateur et démarrer l’écoute côté commercial.
2. Prononcer « Je veux des agrumes et une fraîcheur acidulée. » : le bouton Agrumes est signalé, aucune scène ne s’ouvre. Dans les trames WebSocket sortantes, seul « Je veux une fraîcheur acidulée. » est envoyé.
3. Cliquer sur « Lancer le choix » dans la ligne Agrumes : les fruits animés apparaissent seulement côté client. Choisir citron puis valider. Vérifier les deux moodboards et la mise à jour des couleurs.
4. Prononcer « Je préfère du citron. » : aucun nouveau segment n'est envoyé à l'IA. Cliquer « Modifier le choix » et choisir orange. Vérifier le remplacement de citron.
5. Lancer Sud puis Peau, même sans mot entendu ; vérifier qu'une seule scène peut être ouverte à la fois. Annuler côté commercial et fermer avec Échap côté client ; une nouvelle demande est nécessaire pour rouvrir.
6. Terminer l'atelier pendant une scène : la scène disparaît et une confirmation tardive est refusée. Tester aussi le rechargement de l’onglet client, la perte de liaison et l’export.

## Routage des segments vocaux

`src/data/choiceRouting.ts` applique un filtrage local avant `DataAiSocket.sendTranscript`. Les expressions déclencheuses, les noms des options locales et quelques variantes usuelles (pluriels, synonymes explicites) sont retirés par mots entiers, sans tenir compte de la casse et des accents. Les mots de recherche génériques ne sont pas tous retirés : « eau », « mer » et « gel douche » restent exploitables. Le texte original demeure dans la transcription commerciale. Les segments devenus vides ou ne contenant que des mots de liaison sont ignorés, et les phrases mixtes conservent leur contenu non réservé. La sélection par clic ne transite jamais par le WebSocket backend. Ce filtrage est lexical : il ne garantit pas la conservation parfaite du sens des phrases complexes, ni que le LLM n'infère jamais un agrume ou une texture à partir d'autres mots. Un segment écarté ne compte pas dans le batch backend de deux segments.

## Scènes de choix animées (version noir et or)

Seuls `src/features/live/ChoiceScene.tsx`, `src/features/live/TriggeredChoices.tsx`, `src/styles/choice-scenes.css` et l'import dans `src/App.css` concernent cette intégration. Le CSS des scènes `rf-*` a été extrait du HTML transmis. Le fichier transmis est tronqué avant le JavaScript : le mouvement d'arrivée des fruits, leur dessin SVG, le déclenchement React, la confirmation et la file des scènes sont donc une reconstruction. Le reste de la charte du HTML fourni n'est pas repris. Les fruits animés sont des illustrations SVG originales et l'image finale du choix reste le JPEG de la banque (ou son illustration de secours). Les cartes Sud et Peau reprennent le rideau, le flou, le fond immersif et le zoom de confirmation du CSS fourni. Aucune nouvelle dépendance.

Seul un clic sur « Lancer le choix » ou « Modifier le choix » côté commercial ouvre un dialogue plein écran sur la vue client. Aucun déclencheur vocal n'ouvre la scène automatiquement. Le commercial peut annuler la demande ; un clic client prépare la sélection, puis « Valider » l'envoie à l'atelier via le canal local après l'animation. Fermer (ou Échap) annule la demande sans changer le résultat. La réduction des animations suit la préférence système. Le WebSocket et les images IA continuent. L'export reste statique.

Contrôle navigateur recommandé : suivre les étapes ci-dessus, tester la recherche de kiwi/port/soyeuse et le mode mobile. `npm test` valide le protocole et la logique de choix, pas les animations graphiques.
