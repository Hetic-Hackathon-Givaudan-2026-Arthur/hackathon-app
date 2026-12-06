# Rétrospective : l'IA

- Équipe : Accordel, groupe 02
- Auteur : Arthur Guillemin, tech-lead
- Rédaction : 6 décembre 2026

## Ce que j'ai appris

Dans Accordel, l'IA est utile à deux niveaux : Qwen 2.5 1.5B via Ollama extrait les concepts de la conversation ; SigLIP 2 rapproche une requête textuelle des images du catalogue. Ce sont deux tâches différentes : générer du texte et rechercher des éléments déjà existants. La seconde ne nécessite pas de générer de nouvelles images, ce qui réduit le besoin de calcul et permet de garder une banque visuelle maîtrisée.

J'ai compris qu'un embedding n'est pas interchangeable avec celui d'un autre modèle, même lorsque le nombre de dimensions est identique. Le catalogue est associé à la version de l'encodeur et à la source S3. Un changement de modèle ou de catalogue doit donc s'accompagner d'un contrôle des vecteurs et, si nécessaire, d'une nouvelle indexation. Les prompts d'analyse doivent également produire des informations exploitables par le contrat applicatif ; une réponse fluide n'est pas une garantie de résultat structuré fiable.

Le 3 décembre, les logs locaux ont montré une réponse du LLM en 1,287 seconde, suivie d'un échec PostgreSQL. Ce cas m'a appris à distinguer la performance du modèle, la disponibilité des données et l'expérience réellement délivrée au client. Ce temps n'est qu'une observation sur une requête locale, pas une mesure générale de latence en production. Je n'ai pas de mesure quantitative consolidée de pertinence des images à présenter ; il faudrait une série de requêtes et des jugements de pertinence du Product/Data pour la mesurer.

## Ce que j'ai construit pour la Data/IA, ou avec elle

L'intégration utilise FastAPI et deux WebSockets : `/ws/analyse` pour transmettre les segments et les résultats de l'analyse ; `/ws/session` pour synchroniser les écrans et relayer les décisions client. Les segments sont regroupés par deux dans la configuration de démonstration. La livraison des concepts est dissociée de la tâche visuelle, qui recherche des embeddings de 768 dimensions dans PostgreSQL/pgvector avant de retourner les références d'images.

L'indexation hors ligne permet de calculer les vecteurs à l'avance. En production, l'inférence et l'encodage des requêtes sont exécutés sur CPU ; Ollama est placé à côté de FastAPI dans une Container App Azure. Le 2 décembre, les logs ont confirmé deux images livrées sur un traitement, puis un échec lié au quota Neon. Cela a montré à la fois la faisabilité de l'intégration et sa dépendance à des services externes.

Nous avons retenu des options de choix multiples prédéfinies, et non un cache de véritables réponses du modèle. La préindexation et le cache d'images sont des optimisations différentes. L'absence de cache LLM est un écart par rapport au cours : elle conserve la possibilité de traiter de nouvelles entrées, mais augmente les risques de latence et de coût. Une stratégie cache-only aurait besoin d'un corpus de cas de démo, de résultats générés par le vrai modèle et d'une provenance explicite.

Références : [pipeline visuel](../../backend/pipelines/visual/service.py), [recherche pgvector](../../backend/infrastructure/pgvector_image_repository.py), [prompts LLM1](../../backend/llm/llm1_analysis/prompts.py), [tests WebSocket](../../backend/tests/test_websocket_api.py).

## Mes nouvelles compétences en IA

J'ai travaillé sur l'exécution d'un LLM via une API Ollama locale, la différence entre modèle de génération et encodeur multimodal, la persistance des embeddings et la recherche par distance cosinus. J'ai également dû comprendre les contraintes de mémoire et de CPU d'un déploiement sans GPU, l'indexation incrémentale et la différence entre un défaut du modèle et une panne de service externe.

Une compétence essentielle est le diagnostic d'un pipeline complet : vérifier dans l'ordre la réception de la transcription, le batch, la réponse Ollama, l'encodage, la requête SQL et la récupération des images. Le 3 décembre, cette méthode a permis d'identifier deux causes distinctes : Ollama non joignable, puis une ancienne chaîne de connexion vers Neon dont le quota était dépassé.

## L'IA dans de futurs projets

Je réutiliserais l'IA lorsque l'entrée est réellement non structurée, comme une conversation libre à traduire en concepts visuels. En revanche, je ne l'utiliserais pas pour générer une logique de validation qui peut être déterministe. Dans Accordel, le relais des choix, l'association d'une catégorie à une option et la synchronisation du moodboard doivent rester contrôlés par le code classique.

Pour choisir un modèle, je comparerais plusieurs configurations sur le même jeu de transcriptions synthétiques : pertinence des concepts, pertinence des images, respect du format attendu, latence p50/p95 et coût de calcul. Le modèle le plus volumineux n'est pas automatiquement le plus adapté. Pour une démonstration à budget fixe, je comparerais l'inférence directe à une stratégie avec cache et annoncerais clairement la provenance des réponses.

## L'IA pour coder

J'ai utilisé ChatGPT comme assistant de développement, de diagnostic et de refonte. Les exemples ci-dessous sont des demandes réellement formulées pendant le projet, résumées pour éviter de reproduire des informations sensibles.

| Exemple                                                                                                     | Apport                                                                                                                              | Limite et validation                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2 décembre : corriger le choix client qui n'arrivait pas au commercial et supprimer sa validation manuelle. | Analyse du contrat WebSocket et du suffixe d'identifiant `:fruit` ; proposition de correction et de protection contre les doublons. | Le correctif doit être validé par les tests et les logs de relais, puis par une vraie synchronisation sur deux appareils. [Commit 42c087f](https://github.com/Hetic-Hackathon-Givaudan-2026-Arthur/hackathon-app/commit/42c087f). |
| 3 décembre : « il ne faut que toucher à l'affichage pas au parcours utilisateur » et conserver la sphère.   | Adaptation du frontend au design system et séparation des modifications visuelles des services métier.                              | Le build complet n'a pas été vérifié dans l'environnement de l'assistant, faute de dépendances npm accessibles. La vérification finale appartient au développeur.                                                                 |
| 3 décembre : restaurer le `.env` perdu, puis analyser les logs d'erreur.                                    | Identification d'une erreur de connexion Ollama, puis d'une erreur de quota PostgreSQL.                                             | Le fichier restauré provenait d'une archive antérieure et pointait encore vers l'ancienne base. Une réponse de l'IA plausible n'était donc pas suffisante : il fallait vérifier la configuration réellement chargée.              |

L'IA m'a fait gagner du temps sur l'exploration du code et les hypothèses de correction, mais elle peut proposer une solution adaptée à une ancienne version ou annoncer une vérification partielle comme rassurante. Je dois rester capable d'expliquer le code, lire le diff et refaire moi-même les tests. Je ne dispose pas ici de preuve suffisante pour décrire un fichier AGENTS.md réellement utilisé ; je ne lui attribue donc pas de rôle fictif. Si le dépôt contient un tel fichier, compléter ce retour avec les règles effectivement suivies.

## Les risques à surveiller, en tech-lead

| Risque observé sur Accordel                        | Réponse proposée                                                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration ancienne restaurée par erreur        | Vérifier le nom de l'hôte sans afficher les secrets ; valider les accès avec un test ciblé et documenter la source de configuration courante. |
| Contrat incohérent entre deux composants           | Tester les formats exacts, les doublons, les reconnexions et les identifiants de requête ; relire les changements en PR.                      |
| Code ou CSS généré sans build complet              | Exiger un build local, les tests existants et un parcours réel avant de fusionner. Signaler les vérifications manquantes.                     |
| Fuite de clés dans les prompts, archives ou Docker | Ne transmettre que des logs expurgés ; garder les secrets hors du code ; renouveler toute clé exposée et inspecter les images.                |
| Dépendance aux quotas, crédits et ressources IA    | Surveiller l'usage, prévoir des seuils d'alerte et une stratégie de cache véritable ou un mode dégradé explicite.                             |

Ma conclusion est que l'IA est un outil d'accélération, pas un substitut à la validation technique. Le rôle du tech-lead est de décider ce qui peut être délégué, de vérifier les résultats et d'assumer les choix devant l'équipe et le jury.
