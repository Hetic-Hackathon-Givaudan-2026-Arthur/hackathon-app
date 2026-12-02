# Comment fonctionne l'application en coulisses

**Guide d'architecture simple — backend**

Ce document explique le fonctionnement du serveur de l'application avec des mots simples. Il est destiné aux personnes qui utilisent ou pilotent le projet, sans connaissance du code.

## 1. Objectif

L'application écoute la transcription de paroles prononcées pendant un rendez-vous. Elle doit :

1. Comprendre les idées importantes ;
2. Envoyer rapidement ces idées à l'écran ;
3. Rechercher des images associées ;
4. Envoyer ces images dès qu'elles sont trouvées ;
5. Conserver suffisamment d'informations pour savoir ce qui s'est passé.

Le texte arrive en priorité. La recherche d'images doit être plus lente que l'analyse du texte sans bloquer celle-ci.

## 2. Vue d'ensemble

```mermaid
flowchart LR
    A["Application de transcription"] --> B["Point d'entrée WebSocket"]
    B --> C["Rassemblement des phrases"]
    C --> D["Compréhension du texte"]
    D --> E["Résultat textuel"]
    D --> F["Demande de recherche d'images"]
    F --> G["Recherche dans le catalogue"]
    G --> H["Récupération des images"]
    H --> I["Application affichée à l'utilisateur"]
    E --> I
```

On peut comparer le système à une petite équipe :

- le point d'entrée accueille les phrases ;
- l'ordonnanceur rassemble les phrases ;
- une première intelligence artificielle comprend le texte ;
- une deuxième étape recherche les images ;
- le catalogue mémorise les images disponibles ;
- le gestionnaire de livraison les affiche sur l'application.

## 3. Le parcours d'une phrase

### Étape 1 — Le texte arrive

Le navigateur transmet les phrases confirmées au serveur par une connexion permanente appelée WebSocket.

Chaque segment contient :

- l'identifiant de la conversation ;
- l'identifiant de la phrase ;
- le texte prononcé.

La phrase est reçue une seule fois grâce à son identifiant. Si elle arrive deux fois, elle n'est pas traitée une deuxième fois.

### Étape 2 — Les phrases sont réunies

Le serveur ne lance pas forcément une analyse après chaque mot. Il attend plusieurs phrases afin d'avoir assez de contexte.

Dans la configuration actuelle, cinq phrases déclenchent une analyse. Ce nombre peut être modifié.

### Étape 3 — Le texte est analysé

Une première intelligence artificielle, appelée **LLM 1**, lit l'ensemble des phrases. Elle extrait :

- une idée principale ;
- des détails utiles ;
- des mots ou idées visuelles ;
- un niveau de confiance : élevé, moyen ou faible.

Le niveau de confiance indique à quel point le résultat semble certain. Il ne s'agit pas d'une garantie.

### Étape 4 — Le résultat textuel est envoyé

Le serveur crée un identifiant unique pour cette analyse. Cet identifiant permet de relier le texte aux futures images.

Le résultat textuel est envoyé immédiatement à l'application. Il ne doit pas attendre la recherche d'images.

### Étape 5 — Une recherche d'images est lancée

En parallèle, une demande de recherche est mise dans une file d'attente. Cette file conserve les demandes et les traite dans leur ordre d'arrivée.

Le serveur peut alors poursuivre l'analyse de nouvelles phrases pendant que les images sont recherchées.

### Étape 6 — Les images sont sélectionnées

Le système utilise le catalogue d'images disponible.

Chaque image du catalogue est déjà préparée pour être comparée à une description textuelle. Le texte de l'analyse est transformé en recherche visuelle, puis les images les plus proches sont sélectionnées.

Une deuxième intelligence artificielle, appelée **LLM 2**, peut améliorer la formulation de la recherche. Elle est désactivée par défaut afin de réduire le temps de réponse.

### Étape 7 — Les images sont livrées

Les informations concernant les images arrivent d'abord sous forme de liste : nom, type de fichier et taille.

Les fichiers eux-mêmes sont ensuite envoyés sur la même connexion WebSocket. Ils ne sont pas placés dans une adresse publique ou dans le texte envoyé au navigateur.

L'application associe chaque image à son identifiant d'analyse, puis l'affiche avec le bon texte.

## 4. Comment les informations restent liées

Chaque analyse utilise trois identifiants importants :

| Identifiant   | Rôle                                                                |
| ------------- | ------------------------------------------------------------------- |
| `session_id`  | Identifie une conversation ou une réunion.                          |
| `segment_id`  | Identifie une phrase reçue.                                         |
| `analysis_id` | Identifie un résultat textuel et toutes les images correspondantes. |

Même si les images arrivent après le texte, elles peuvent retrouver leur bonne place grâce à `analysis_id`.

## 5. Fonctionnement en cas de problème

### Une phrase arrive deux fois

L'application reconnaît son identifiant et ignore le doublon.

### Une image est impossible à ouvrir

Cette image est ignorée et l'application essaie une autre proposition.

### La recherche visuelle échoue

Le texte a déjà été envoyé. La panne visuelle ne doit pas refaire attendre ni supprimer l'analyse textuelle.

### La connexion est coupée

Les résultats sont conservés dans un gestionnaire de livraison interne appelé outbox. Dans sa version actuelle, cet outbox est en mémoire. Il aide à organiser les envois pendant une utilisation locale, mais il n'est pas encore une solution durable après un redémarrage du serveur.

## 6. Organisation du backend

Le backend est organisé en plusieurs blocs ayant chacun une mission claire.

```text
backend/
  entrypoints/   Réception des demandes venant de l'application
  application/   Enchaînement des étapes et règles générales
  domain/        Identifiants, règles métier et objets d'analyse
  llm/           Adaptation des deux intelligences artificielles
  pipelines/     Traitement du texte et recherche des images
  infrastructure/ Connexion aux modèles, fichiers, catalogue et livraison
  composition/   Assemblage de tous les composants au démarrage
```

Cette organisation évite de mélanger les responsabilités. Par exemple :

- la connexion WebSocket ne comprend pas toute la logique métier ;
- l'analyse du texte ne connaît pas les détails de stockage des images ;
- le fournisseur d'intelligence artificielle peut être remplacé sans réécrire toute l'application ;
- les règles de correspondance restent indépendantes des outils techniques.

## 7. Composants principaux

| Élément                   | Fonction simple                                                                 |
| ------------------------- | ------------------------------------------------------------------------------- |
| Point d'entrée WebSocket  | Reçoit les phrases et renvoie les réponses.                                     |
| Politique de regroupement | Décide quand cinq phrases peuvent devenir une analyse.                          |
| Orchestrateur             | Dirige les étapes sans comprendre les détails techniques.                       |
| LLM 1                     | Transforme les phrases en idée, détails, mots visuels et confiance.             |
| File d'attente locale     | Conserve les demandes de recherche d'images.                                    |
| LLM 2                     | Peut reformuler la recherche visuelle, mais reste optionnel.                    |
| Catalogue d'images        | Enregistre les images disponibles et leur version utilisable pour la recherche. |
| Recherche d'images        | Trouve les images les plus proches du texte.                                    |
| Stockage S3               | Conserve les fichiers des images.                                               |
| Base Neon / pgvector      | Conserve les informations permettant de comparer les images au texte.           |
| Outbox                    | Organise les événements à livrer.                                               |
| WebSocket                 | Transmet au navigateur le texte, les informations des images et les fichiers.   |

## 8. Technologies utilisées

Sans entrer dans les détails techniques :

- **FastAPI** reçoit les messages de l'application ;
- **Ollama** exécute les modèles de langue ;
- **Qwen** est le modèle actuellement utilisé pour l'analyse, selon la configuration ;
- **SigLIP** permet de comprendre les images ;
- **Neon avec pgvector** mémorise les versions numériques des images pour les comparer rapidement ;
- **S3** conserve les fichiers image ;
- **WebSocket** maintient une communication en temps réel ;

Ces technologies sont remplaçables. Les échanges importants entre les composants restent définis par des contrats simples.

## 9. Limites actuelles

La version actuelle convient à une démonstration locale ou encadrée, mais présente plusieurs limites :

- les phrases sont regroupées après cinq segments ;
- la file d'attente des images est conservée en mémoire ;
- les analyses sont conservées en mémoire dans le processus ;
- une seule réplica backend est recommandée ;
- l'identification de l'utilisateur n'est pas intégrée au WebSocket ;
- le LLM 2 est désactivé par défaut ;
- les données visuelles sont associées à une session, mais ne sont pas encore restaurées après un redémarrage ;
- le journal interne n'est pas encore utilisé comme une mémoire durable complète.

Ces limites permettent de garder la première version simple et rapide à faire évoluer.

## 10. Évolution prévue

Le système peut ensuite évoluer sans recommencer toute l'application :

1. utiliser une file d'attente durable ;
2. conserver les analyses et leur historique ;
3. sécuriser les connexions ;
4. reprendre automatiquement les livraisons après une coupure ;
5. ajouter plusieurs travailleurs pour les recherches visuelles ;
6. activer des modèles visuels plus spécialisés ;
7. surveiller la longueur des files et le temps de réponse.

## 11. Résumé

Le backend fonctionne comme une chaîne en deux vitesses :

- la chaîne **texte** analyse rapidement les paroles ;
- la chaîne **images** cherche des illustrations en arrière-plan ;
- les deux chaînes restent reliées par `analysis_id`.

Cette séparation garantit que l'utilisateur voit d'abord le sens des paroles, puis les images associées, même si leur recherche prend plus de temps.
