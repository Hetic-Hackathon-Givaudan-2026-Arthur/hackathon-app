# 0004. Déployer Accordel sur Netlify et Azure Container Apps

- Statut : acceptée (décision mise en œuvre pendant le hackathon)
- Date de mise en œuvre documentée : 2 décembre 2026
- Date de rédaction : 6 décembre 2026
- Décideur / tech-lead : Arthur Guillemin

## Contexte

Accordel doit fonctionner sur un lien public HTTPS indépendamment des machines de l'équipe jusqu'au 31 décembre. Le commercial et le client doivent pouvoir rejoindre le même atelier depuis deux appareils. L'analyse d'une conversation libre repose sur Qwen 2.5 1.5B via Ollama ; la recherche d'images repose sur SigLIP 2, PostgreSQL/pgvector et un stockage compatible S3. Un backend Python capable de charger PyTorch et un serveur d'inférence doivent donc être disponibles simultanément.

Les contraintes sont l'absence de dépense personnelle, un backend conteneurisé, un frontend accessible publiquement, des données distantes, des secrets hors du code et des images, et un effort de maintenance compatible avec la durée du hackathon. Le cours préconise des réponses IA précalculées. Nous avons choisi l'inférence CPU en direct ; cette décision s'écarte de la stratégie de cache attendue et implique une surveillance du budget.

## Critères

**Traçabilité :** la grille suivante est une reconstitution explicite des critères à la rédaction de l'ADR. Nous ne disposons pas d'une matrice datée d'avant le choix ; elle ne doit pas être présentée comme une preuve d'une pondération préalable.

Critères éliminatoires pour le périmètre retenu : possibilité de rester à 0 € déboursé pendant la période, support de conteneurs, capacité de mémoire/CPU suffisante pour l'inférence réelle, TLS/WSS et accès aux services de données. Une offre ne satisfaisant pas ces contraintes n'est pas retenue, même si sa note théorique est bonne. Le crédit étudiant est une limite de consommation, pas une garantie de gratuité illimitée.

| Critère pondéré                    | Poids | Raison                                               |
| ---------------------------------- | ----: | ---------------------------------------------------- |
| Ressources CPU/RAM                 |     3 | Charger Ollama et SigLIP en même temps               |
| Coût et durée jusqu'au 31 décembre |     3 | Respecter le budget, éviter l'expiration             |
| Disponibilité et réveil            |     2 | Démo publique sans machine locale                    |
| Secrets et TLS                     |     2 | Protéger les accès Neon/S3                           |
| Déploiement et rollback            |     2 | Pouvoir corriger une version puis revenir en arrière |
| Effort d'exploitation              |     2 | Éviter la gestion d'un cluster ou d'une VM           |
| Région UE                          |     1 | Proximité des données et latence                     |
| Réversibilité                      |     1 | Réutilisation des images Docker                      |

## Options

Référence des offres : relevé de **novembre 2026** publié dans le [support de déploiement](https://learn.glassworks.tech/fullstack-setup/hackathon-semaine-2/deployer#les-h%C3%A9bergeurs). Comparaison rédigée le 6 décembre ; les conditions des offres peuvent changer. Les notes ci-dessous sont des appréciations techniques de l'équipe à valider, pas des benchmarks mesurés.

- **A — Netlify + Azure Container Apps (Consumption), Neon et S3.** Crédits Azure for Students annoncés à 100 USD dans le relevé du cours ; ressources configurables, conteneurs et ingress managé. Coût réel variable et crédit à surveiller. [Azure for Students](https://azure.microsoft.com/free/students/), [tarifs Container Apps](https://azure.microsoft.com/pricing/details/container-apps/).
- **B — Netlify + Render Free, Neon et S3.** Offre de service web 512 Mo et 0,1 CPU dans le relevé du cours ; mise en veille après 15 minutes. Le backend actuel et Ollama ne tiennent pas dans cette enveloppe. Une autre architecture avec cache de réponses serait envisageable, mais supprimerait l'inférence libre en production. [Render Free](https://render.com/docs/free).
- **C — Netlify + VM Azure financée par les crédits étudiants, Docker Compose, Neon et S3.** Une VM correctement dimensionnée pourrait faire tourner les services, mais nécessite la gestion du système, du proxy TLS, du pare-feu, des mises à jour et de l'arrêt de la machine. Le coût et l'éligibilité d'un SKU concret n'ont pas été validés ; alternative conditionnelle, pas une offre gratuite garantie. [Tarifs VM Linux](https://azure.microsoft.com/pricing/details/virtual-machines/linux/).

Élimination : B est incompatible avec l'inférence directe retenue. C reste une alternative à vérifier financièrement. A est compatible avec les crédits et les ressources allouées, sous réserve de rester dans l'enveloppe.

Notes 1 (faible), 2 (moyen), 3 (favorable). B est indiquée pour rendre la comparaison lisible mais exclue du classement.

| Critère                    | Poids |      A | B (éliminée) | C (conditionnelle) |
| -------------------------- | ----: | -----: | -----------: | -----------------: |
| Ressources                 |     3 |      3 |            1 |                  3 |
| Coût et durée              |     3 |      2 |            3 |                  1 |
| Disponibilité/réveil       |     2 |      2 |            1 |                  2 |
| Secrets et TLS             |     2 |      3 |            3 |                  1 |
| Déploiement/rollback       |     2 |      3 |            2 |                  1 |
| Effort d'exploitation      |     2 |      2 |            3 |                  1 |
| Région UE                  |     1 |      3 |            3 |                  3 |
| Réversibilité              |     1 |      3 |            3 |                  3 |
| **Total pondéré (sur 48)** |       | **41** |       **36** |             **28** |

Les notes d'Azure ne supposent pas un coût nul garanti ; elles tiennent compte de la possibilité d'arrêter les réplicas en période d'inactivité. Pour la VM, l'absence de chiffrage et l'effort d'administration réduisent la note.

Pour le frontend, nous retenons l'architecture B du cours (frontend statique séparé de l'API), plutôt qu'une image unique servant également React : les changements d'interface ne nécessitent pas de reconstruire les dépendances Python et le frontend reste accessible pendant le réveil de l'API. Cette séparation impose la configuration des URL publiques et la gestion des origines entre frontend et backend.

## Décision

- Netlify sert le frontend React/TypeScript/Vite, avec PWA.
- Azure Container Apps héberge le backend FastAPI et Ollama, en France Central, dans `env-accordel-standard` (profil Consumption), groupe de ressources `Accordel`.
- Une Container App `accordel` contient deux conteneurs dans le même réplica : `backend` (2 vCPU, 4 Gio, port 8000) et `ollama` (2 vCPU, 4 Gio, port 11434).
- GitHub Container Registry stocke les images Docker versionnées. Il est distinct du dépôt GitHub contenant le code source.
- Neon héberge PostgreSQL et les embeddings pgvector ; le catalogue d'images reste dans le stockage S3 privé. Les fichiers sont servis par FastAPI via des URL signées et optimisés en WebP.
- Le navigateur utilise HTTPS/WSS vers l'ingress de FastAPI. Ollama reste interne au réplica, joignable par `http://127.0.0.1:11434`.

```mermaid
flowchart LR
  G[GitHub repository] -->|Build automatique| N[Netlify]
  G -->|Build local depuis main| R[GHCR]
  R -->|Mise à jour Azure CLI| A[Azure Container App]
  subgraph A[Azure Container App - réplica]
    F[FastAPI] <-->|localhost:11434| O[Ollama]
  end
  N -->|Frontend statique| B[Navigateur]
  B <-->|HTTPS/WSS| F
  F <--> D[(Neon pgvector)]
  F <--> S[(S3)]
```

## Stratégie de déploiement

### Déclenchement et version

Fusionner `develop` vers `main` par pull request après vérification de la CI. Netlify doit suivre `main` pour la version `m3` (la configuration finale est à vérifier dans la console). Le backend n'a pas de CD complet : le tech-lead construit l'image depuis le commit de `main`, la pousse vers GHCR puis déclenche explicitement la mise à jour Azure. Un push GHCR seul ne déploie pas l'image.

Depuis la racine du dépôt, avec Docker et Azure CLI authentifiés :

```bash
# Exemple pour une nouvelle version ; garder un tag unique et ne pas l'écraser.
VERSION=$(git rev-parse --short HEAD)
IMAGE="ghcr.io/arthurguillemin/accordel-backend:$VERSION"
docker build --platform linux/amd64 -f backend/Dockerfile -t "$IMAGE" .
docker push "$IMAGE"
az containerapp update -n accordel -g Accordel --container-name backend --image "$IMAGE"
```

L'image Ollama est construite séparément avec Qwen préchargé (`accordel-ollama:v1` lors du déploiement initial). Elle n'est reconstruite que si son contenu change. La construction AMD64 évite une incompatibilité avec le Mac ARM de développement. Une modification du template de la Container App crée une révision ; les réplicas exécutent cette révision. Conserver les références exactes (idéalement digests) des images, le SHA Git et l'identifiant de la révision finale avec le jalon.

### Secrets et réseau

`DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` sont configurés comme secrets Azure, référencés par les variables d'environnement du conteneur backend. Les identifiants du registre sont configurés séparément. Configurer une clé de signature d'URL stable (`ASSETS_URL_SECRET`) si les URL doivent survivre aux redémarrages. Aucune valeur secrète n'est à mettre dans Git, le Dockerfile, une variable Vite ou un exemple public. Le bucket n'est pas rendu public.

La configuration Docker exclut les `.env` usuels ; avant le tag, élargir/vérifier les exclusions pour les sauvegardes `.env.*` et tout fichier local sensible. Inspecter le contenu de l'image finale et l'historique Git. Renouveler les identifiants qui auraient été exposés : retirer un fichier de Git ne suffit pas. Ces contrôles restent à effectuer sur le dépôt et les images définitifs.

### Base et indexation

Exécuter `backend/migrations/001_image_vectors.sql` sur la base Neon cible, avec un rôle autorisé. La migration crée l'extension vector et la table des embeddings de dimension 768. La recherche est limitée au catalogue et à la version du modèle sélectionnés. Indexer les images en amont avec `python -m scripts.index_images --env-file .env` depuis `backend/`, puis vérifier la quantité d'embeddings et les résultats de `scripts.search_images`. Les indexations sont incrémentales par clé S3 et ETag. `ASSETS_AUTO_INDEX=false` en production évite de concurrencer l'analyse.

### IA et cache

Nous avons conservé Qwen 2.5 1.5B et SigLIP 2 sur CPU en production. Une conversation libre rencontre rarement un cache exact ; le service doit accepter une nouvelle formulation. Les options des choix multiples restent prédéfinies. Ce n'est pas un cache de réponses IA. La préindexation des vecteurs, les variantes WebP, le cache RAM des images et le cache HTTP privé (une heure) réduisent les traitements/transferts, mais ne remplacent pas le cache du LLM. Nous ne disposons pas de l'indicateur cache/direct demandé par le cours.

Si les crédits ou la latence deviennent incompatibles avec la période de démonstration, l'alternative est un cache de véritables réponses générées en amont, versionné par texte normalisé, modèle et prompt, avec provenance affichée et réponse explicite en cas de miss. Cette option n'est pas implémentée.

### Vérification et rollback

Avant `m3`, vérifier depuis un téléphone en 4G : chargement du site, création/partage, deux segments vocaux, résultats textuels, résultats visuels, choix client, export. Vérifier les logs des deux conteneurs, le quota Neon, le crédit Azure et le nombre de réplicas. Un HTTP 200 sur `/openapi.json` confirme seulement que FastAPI répond ; la version inspectée expose `/health` dans une application HTTP séparée, pas dans l'entrée WebSocket déployée. Le point `/api/health` attendu par le cours reste à vérifier/ajouter avant le gel s'il n'est pas déjà présent dans le dépôt final.

En cas de régression avant le gel, restaurer le déploiement Netlify précédent et réactiver une révision Azure saine ou redéployer son image versionnée. Refaire le parcours complet. Une révision n'annule pas les migrations de base ni les changements de secrets : leur compatibilité doit être vérifiée séparément.

Une fois le commit de `main` effectivement déployé, poser `m3` dessus et ne plus changer la version de production jusqu'au 31 décembre. Surveiller la disponibilité, les quotas et les crédits sans modifier le code du jalon.

## Conséquences

Positives : application accessible sans les machines de développement ; frontend indépendant ; réseau interne simple ; isolation des dépendances Python et Ollama ; images réutilisables ; inférence réelle sur des entrées nouvelles.

Négatives et risques acceptés : coût variable couvert dans la limite des crédits, réveil à froid, déploiement backend manuel, inférence CPU moins rapide, scaling couplé (un réplica supplémentaire réplique aussi Ollama), sessions non persistantes et absence de cache LLM conforme au cours. Le maximum visé d'un réplica par révision limite les divergences mais ne protège pas contre un redémarrage ou plusieurs révisions actives. La banque d'images dépend des quotas de deux services distants.

À revoir si : consommation des crédits trop rapide, quota Neon atteint, besoin de plusieurs réplicas ou latence inacceptable. Les évolutions seraient la séparation des deux Container Apps, Redis pour les sessions et le relais inter-instances, un pipeline GitHub Actions et/ou un cache IA véritable.

## Éléments de preuve

- [Commit du 2 décembre : stabilisation des choix et optimisation des images](https://github.com/Hetic-Hackathon-Givaudan-2026-Arthur/hackathon-app/commit/42c087f).
- Logs Azure du 2 décembre 2026 : livraison de deux images à 15:22:43 UTC et relais du choix Agrumes à 15:22:45 UTC ; échec ultérieur de la recherche visuelle lié à un quota Neon. Ces extraits ont été conservés dans les échanges de diagnostic ; aucun secret n'est reproduit ici.
- [Documentation d'indexation](../../backend/README_INDEXATION.md), [Dockerfile](../../backend/Dockerfile), [optimisation](../../backend/README_OPTIMISATION.md).
