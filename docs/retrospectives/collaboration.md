# Rétrospective : la collaboration

- Équipe : Accordel, groupe 02
- Auteur : Arthur Guillemin, tech-lead
- Période documentée : 30 novembre – 3 décembre 2026
- Rédaction : 6 décembre 2026

## Le contexte

L'objectif de la deuxième semaine était de faire passer Accordel du prototype à une application accessible à un jury depuis son téléphone. Le Product définissait le parcours de rendez-vous et les priorités d'expérience ; la Data/IA apportait le traitement de la conversation et la recherche d'images ; mon rôle était d'intégrer ces briques, de stabiliser les échanges entre les interfaces et de rendre le déploiement indépendant des machines de l'équipe. Le principal défi n'était donc pas d'ajouter un maximum de fonctionnalités, mais de rendre cohérent le parcours complet.

## La chronologie

| Date                                 | Fait constaté                                                                                                                                                                                                        | Conséquence / preuve                                                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2 décembre                           | Le choix visuel Agrumes était reçu plusieurs fois sans être correctement relayé : l'identifiant de requête comportait un suffixe `:fruit`, incompatible avec la validation initiale.                                 | Correction du contrat de messages et des protections contre les doublons. [Commit 42c087f](https://github.com/Hetic-Hackathon-Givaudan-2026-Arthur/hackathon-app/commit/42c087f). |
| 2 décembre, 15:22 UTC                | Les logs Azure montrent la livraison de deux images puis `atelier.choice.forwarded` pour Agrumes.                                                                                                                    | Preuve du traitement et du relais côté serveur, pas à elle seule une preuve d'affichage sur les deux appareils.                                                                   |
| 2 décembre, après 15:22 UTC          | L'analyse textuelle fonctionnait, mais la recherche d'images échouait car le projet Neon avait dépassé son quota.                                                                                                    | Diagnostic par les logs, changement de configuration de base, nécessité de vérifier l'indexation du nouveau catalogue.                                                            |
| 3 décembre, 12:25–12:29 heure locale | En développement local, après restauration d'un ancien `.env`, Ollama était d'abord inaccessible. Après son démarrage, le LLM a répondu en 1,287 s, mais l'ancienne base Neon bloquait encore la recherche visuelle. | Mise en évidence de la divergence entre les configurations locale et distante.                                                                                                    |

Les extraits de logs utilisés viennent des diagnostics du 2 et du 3 décembre. Ils ne sont pas publiés en intégralité, notamment pour ne pas diffuser d'informations de configuration. Le commit lié est celui identifié dans le terminal le 2 décembre ; les autres liens vers des PR/tickets ne sont pas documentés dans les éléments dont je dispose.

## Avec la Data/IA

Le choix de Python/FastAPI a facilité l'intégration directe des modèles sans ajouter un serveur Node intermédiaire. Les résultats textuels et visuels sont séparés : le texte peut arriver avant la recherche d'images. Cette séparation était utile lorsque la base était indisponible : les logs permettaient de constater que Qwen fonctionnait et que l'erreur se situait dans la recherche pgvector, au lieu de remettre en cause l'intégralité du pipeline.

La difficulté principale est venue de l'environnement de données. Un nouveau projet Neon ou un changement de version de SigLIP ne se résume pas à remplacer une URL. Les vecteurs doivent correspondre à la version exacte du modèle et au catalogue S3. Je n'avais pas suffisamment anticipé une vérification de bout en bout de la configuration avant le déploiement. J'aurais dû imposer un test simple de recherche d'images sur la base cible avant de modifier la production, puis distinguer les accès PostgreSQL et S3 des problèmes d'inférence.

La documentation de l'indexation et les scripts de recherche isolée rendent désormais ce diagnostic reproductible : [documentation](../../backend/README_INDEXATION.md), [migration SQL](../../backend/migrations/001_image_vectors.sql).

## Avec le Product

Le parcours prioritaire était un atelier partagé, un moodboard alimenté pendant la conversation et des interactions visuelles permettant au client de préciser ses intentions. L'intérêt de la sphère est de rendre visible l'évolution de la palette sans interrompre l'échange.

Un arbitrage important a consisté à limiter les choix multiples à trois catégories prédéfinies plutôt que générer toutes les options dynamiquement. Nous avons également supprimé la validation manuelle supplémentaire du commercial après le choix client : le choix enrichit directement le moodboard, tout en conservant la confirmation technique de transmission. Cela simplifie l'expérience mais réduit la liberté du parcours et retire une étape de contrôle commercial. La simulation doit rester annoncée au jury.

Le 3 décembre, une adaptation graphique au kit Accordel a été demandée sans modification du parcours : les boutons, couleurs et composants ont changé, tandis que la sphère et les services de synchronisation ont été conservés. Ce type de demande montre l'intérêt de séparer la présentation des hooks et services métier. Je ne peux pas attribuer un désaccord précis au Product sans trace d'échange : je préfère décrire les arbitrages effectivement visibles dans le produit.

## Mes décisions de tech-lead

Je retiens positivement la séparation des deux WebSockets, la réduction des transferts d'images par URL signées et la correction du contrat des choix. Ces décisions répondent directement à des symptômes observés, notamment les échanges volumineux et l'absence de relais du choix client.

Je regrette d'avoir validé certaines briques trop longtemps de manière isolée. Les problèmes de quotas, de variables et de compatibilité des vecteurs auraient été découverts plus tôt si j'avais déployé une tranche verticale dès que le premier résultat IA était disponible. La pression de la démo a aussi favorisé des corrections urgentes directement sur `develop` ; le log du commit du 2 décembre montre cette pratique. Le déploiement opérationnel a primé sur l'automatisation complète, ce qui augmente la charge de vérification du tech-lead.

## La prochaine fois

1. Dès le deuxième jour, déployer un parcours minimal en HTTPS, puis le tester sur deux appareils indépendants avec un segment vocal, une image et un choix. Garder une preuve datée dans le ticket associé.
2. Figer les contrats de messages et la version des embeddings avec la Data/IA ; chaque modification doit passer par une PR relue et un test de compatibilité frontend/backend. Vérifier le catalogue et les quotas avant tout changement de base.
3. Réserver la dernière journée à la validation de la production avec le Product : liste des fonctionnalités indispensables, simulation annoncée, tests de parcours et gel de la version. Faire passer les corrections par une PR et automatiser le déploiement backend dès que possible.
