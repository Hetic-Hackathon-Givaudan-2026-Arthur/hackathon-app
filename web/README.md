# Accordel — frontend

Compagnon créatif pour les rendez-vous de création de fragrance. L'agenda utilise encore des rendez-vous fictifs ; les intentions, mots-clés et images du rendez-vous proviennent **uniquement du backend réel**. Aucun résultat de démonstration n'est injecté dans l'application.

## Démarrage

Prérequis : Node compatible avec la version de Vite verrouillée (Node 24 LTS conseillé), npm, Chrome sur localhost ou HTTPS pour la reconnaissance vocale. Le backend FastAPI, Ollama et le stockage S3 doivent être configurés séparément. Le dossier web ne contient aucun secret ni code backend.

Depuis la racine du monorepo (npm workspaces) :

```sh
npm install
npm run dev -w web
```

Si le dossier web est utilisé seul : `cd web`, `npm ci`, `npm run dev`. Ouvrir http://localhost:5173. En monorepo, le lockfile racine est prioritaire ; le lockfile de web est fourni pour une utilisation autonome.

Les valeurs par défaut suffisent si FastAPI est lancé sur `127.0.0.1:8001`. Pour une autre configuration, copier `.env.example` dans `.env.local` et adapter les deux variables :

- `DATA_AI_BACKEND_URL` : cible du proxy Vite, côté serveur de développement.
- `VITE_DATA_AI_WS_URL` : adresse WebSocket publique, optionnelle ; par défaut `/ws/analyse` sur l'origine du frontend. En HTTPS, utiliser `wss://`.

Ne jamais placer de clé S3, de mot de passe, ni de `DATABASE_URL` dans le frontend. En production, configurer le reverse proxy pour `/ws/analyse` (upgrade WebSocket) ou fournir l'URL publique à la compilation. Le proxy Vite n'est pas un serveur de production.

## Architecture

```text
src/
  App.tsx                   Navigation préparation / rendez-vous / vue client
  screens/                  Composition des pages
  components/               Layout, marque, icônes, visuels et provenance partagés
  features/
    appointments/           Agenda, fiche client, adaptateur de données
      meetingSource.ts      Contrat MeetingSource et composition du fournisseur
      mockMeetings.ts        Seules données métier fictives de l'application
      useMeetings.ts         Chargement, actualisation, annulation
    live/                   Panneaux d'écoute, résultats, actions, partage
  hooks/                    Reconnaissance vocale et état du rendez-vous réel
  services/                 WebSocket, codec du protocole, partage, export
  types/                    Contrats métier frontend
  styles/                   CSS par responsabilité (ordre défini dans App.css)
  assets/                   Logo embarqué dans le brief HTML
scripts/                    Tests de contrat sans navigateur ni services distants
```

### Brancher la future source de rendez-vous

`MeetingSource` expose `label` et `listByDate(date: string, signal?: AbortSignal): Promise<CrmClient[]>`. La date est au format local `YYYY-MM-DD`. L'adaptateur actuel renvoie les quatre rendez-vous fictifs existants uniquement pour aujourd'hui ; les autres dates sont volontairement vides. Pour une API/CRM réelle, implémenter un adaptateur qui transforme les données reçues vers `CrmClient` (`src/types/client.ts`), gère les erreurs HTTP et respecte `AbortSignal`, puis remplacer `meetingSource` dans `src/features/appointments/meetingSource.ts`. Aucune modification des composants d'agenda n'est nécessaire. Ne pas exposer les jetons CRM au navigateur ; utiliser un service serveur autorisé. Aucun endpoint CRM n'a été inventé.

Le choix d'une fiche réinitialise le consentement ; le démarrage du rendez-vous nécessite une fiche disponible et l'accord du client. La navigation entre les jours ne crée pas de rendez-vous artificiels.

### Contrat live (conservé)

`useSpeechRecognition` envoie uniquement les transcriptions finales à `useLiveMoodboard`. `DataAiSocket` utilise le codec `liveProtocol.ts` pour communiquer sur `/ws/analyse` :

```json
{
  "session_id": "session",
  "segment_id": "segment-1",
  "text": "Je souhaite une fragrance boisée."
}
```

Les événements `analysis_result`, `visual_result` (descripteurs suivis des trames binaires) et `error` sont décodés sans changer le contrat. Le backend définit le nombre de segments par analyse ; le frontend n'impose plus de nombre dans son texte. Le compteur indique les segments pris en charge par le transport local, pas un accusé de réception serveur. La reconnexion conserve les segments non envoyés, mais les segments déjà envoyés ne peuvent pas être confirmés/rejoués de manière fiable sans protocole d'ACK. Terminer coupe le micro mais garde le socket ouvert pour les résultats en cours. Le backend ne fournit pas de commande de flush : un lot incomplet peut rester sans analyse. Quitter la page ferme le socket et arrête le micro.

### Images, partage et export

Les cartes restent petites même lorsqu'une seule image arrive : 180 px maximum dans le moodboard et 220 px dans la vue client. La grille s'adapte aux petits écrans ; les images gardent un ratio fixe sans être agrandies à toute la largeur. Le contenu binaire original est conservé pour le brief.

Le partage ouvre une vue locale en lecture seule pour une visio, avec synchronisation entre onglets du même navigateur via localStorage. Il n'est pas un lien distant. Un seul instantané de partage est conservé localement (le dernier rendez-vous partagé) ; chaque rendez-vous dispose d’un identifiant de partage distinct. Un ancien onglet affiche une vue vide si un autre rendez-vous remplace son instantané. Le stockage est limité par le navigateur ; si le quota est dépassé, exporter directement le brief HTML. Le fichier HTML est autonome (logo, styles et images reçues intégrés). Les résultats peuvent contenir des informations confidentielles : traiter les exports et le stockage local en conséquence, vider les données du site si nécessaire.

## Vérifications

Depuis le dossier web :

```sh
npm test            # protocole live, source agenda, partage local
npm run lint        # analyse statique ESLint
npm run build       # tests + compilation TypeScript + build Vite/PWA
```

Dans le monorepo : `npm test -w web`, `npm run lint -w web`, `npm run build -w web`.

Test manuel : choisir un rendez-vous parfum → cocher le consentement → démarrer l'écoute → parler en segments distincts → recevoir une analyse et des images → vérifier que la première image reste compacte → terminer → partager ou exporter. Vérifier aussi le refus du micro, la reconnexion et la suppression de visuels.

## Limites de cette livraison

Les trois suites de tests de contrat passent sans dépendances externes. L'installation npm et le build complet n'ont pas pu être validés dans l'environnement de préparation (paquets absents du cache). La validation du rendu dans Chrome et l'intégration réelle Ollama/S3 restent à effectuer sur la machine de développement. Aucun fichier backend n'a été modifié.

## Expérience sensorielle — Accordel Studio

- Ouvrir **Vue client** dès le début du rendez-vous, puis démarrer l’écoute dans l’onglet opérateur. Les deux onglets doivent être sur la même origine et dans le même profil de navigateur. Pour une visio, partager l’onglet client ; pas de synchronisation entre appareils sans service distant.
- Les images réelles du flux existant se développent par masque, mise au point et balayage lumineux. Les cartes déjà présentes restent montées ; les nouvelles sont ajoutées à la suite. Taille maximale conservée : 180 px opérateur, 220 px client.
- `src/features/experience/palette.ts` extrait trois couleurs du dernier visuel à partir d’un canvas de 48 × 48 pixels. Les images du protocole sont des data URLs ; pour une URL distante sans CORS, la palette neutre prend le relais. Les couleurs représentent les images, pas une analyse chimique ou une mesure olfactive.
- La vue client est en lecture seule, avec agrandissement des visuels et plein écran si le navigateur l’autorise. L’état `finished` déclenche la révélation ; les résultats encore en cours continuent à arriver. Le partage local utilise BroadcastChannel et localStorage (cache de réouverture, limité par le quota du navigateur). Si le cache est saturé, garder l’atelier ouvert ou exporter.
- L’export HTML reprend les couleurs et la composition, sans animation ni contrôle interactif. Les réglages système de réduction des mouvements sont respectés dans l’application.
- Direction artistique inspirée de l’identité publique « Human by nature » de Givaudan : https://www.givaudan.com/our-company/about-givaudan/our-brand. Il ne s’agit pas de la charte interne officielle ; le logo Accordel reste inchangé.
- Aucun changement Python, WebSocket, format de messages, reconnaissance vocale, API ou dépendance npm. Les rendez-vous fictifs existants restent limités à l’agenda.

Vérifier après installation : `npm test`, `npm run lint`, `npm run build`. Conserver son `.env.local` existant hors du ZIP.
