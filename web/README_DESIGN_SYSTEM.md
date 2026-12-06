# Accordel — adaptation du design system Klein

Cette archive est une version complète du dossier `web/` fourni dans `web(8).zip`. La couche visuelle s'appuie sur le kit `accordel-kit (1).zip` : fond blanc quadrillé, encre `#141833`, bleu Klein `#2b3fe0`, police Instrument Sans, Newsreader et IBM Plex Mono, repères de coupe, boutons pleins et polaroids.

## Intégration

- `src/styles/accordel-kit.css` : feuille du kit d'origine.
- `src/styles/accordel-theme.css` : adaptation aux composants existants et à leurs contraintes responsive.
- Agenda, fiche client, vue commerciale, vue client compacte, fenêtres de choix et brief HTML exporté harmonisés.
- Sphère dynamique conservée : les couleurs suivent toujours les images ; seuls les tons initiaux et le contexte graphique sont adaptés.
- Les choix restent les mêmes ; les cartes présentent les images existantes, avec les illustrations de secours et l'animation de coupe des agrumes au survol.
- Les actions existantes sont conservées, y compris le retour à la préparation, le partage, la pause, la fin de session et l'export. Le consentement conserve son texte et sa condition de validation. Les maquettes du kit sont adaptées au parcours existant : aucun nouveau bouton métier fictif ni fausse fenêtre de visioconférence.
- Les polices sont chargées via Google Fonts, comme dans le kit ; les familles de secours restent utilisables hors connexion.

Les hooks métier, les services WebSocket, les contrats de payloads, les données, le routage, la configuration proxy et les scripts de test sont inchangés. Seules les références aux styles du brief HTML et les couleurs/icônes du manifeste PWA ont été adaptées. `.env.local` conserve uniquement la configuration réseau locale d'origine. Ne commitez pas de secrets. Les `node_modules`, les fichiers `__MACOSX` et les caches de build sont exclus.

## Démarrage

Depuis le dépôt existant, remplacez le dossier `web/` (gardez une sauvegarde et vos éventuels réglages locaux). Utilisez la version de Node et le gestionnaire de paquets déjà prévus par le projet. Si les dépendances sont installées au niveau du monorepo, réinstallez-les depuis sa racine selon le lockfile existant.

```bash
npm run dev -w web
```

Ou, pour le dossier frontend autonome, `cd web`, `npm ci`, puis `npm run dev`. Les URLs publiques et le proxy sont inchangés. Le backend n'a pas besoin d'être modifié pour ce changement visuel.

## Vérification

- Les sept suites existantes de `npm test` ont réussi dans l'environnement de travail.
- Aperçus statiques des composants TSX rendus avec des données de test : 1440 × 900 et 390 × 844. Ce ne sont pas des tests React/serveur de bout en bout.
- Le build Vite complet n'a pas pu être validé ici : les dépendances npm nécessaires ne sont pas présentes et le registre npm est inaccessible depuis cet environnement.
- Les polices distantes n'ont pas pu être chargées dans les aperçus hors connexion.
