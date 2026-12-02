# Contrat WebSocket d'analyse

## Connexion unique

```text
/ws/analyse
```

Le client doit utiliser cette connexion unique pour envoyer les segments et
recevoir les résultats textuels et visuels. L'identifiant de session voyage
dans chaque message ; aucun endpoint WebSocket par session ou pour les images
n'est exposé.

Le backend garde en mémoire, à l'échelle de toutes les sessions, les dialogues
reçus et les analyses envoyées. Il compare les idées localement à chaque
analyse, puis demande à LLM 1 une vérification sémantique tous les trois
résultats. Les doublons sont ignorés. Une correction qui remplace une idée
envoyée dans la même session contient `supersedes_analysis_id`; l'interface
remplace alors les termes et images de l'analyse précédente. Un remplacement
entre sessions actualise uniquement la mémoire du backend, pas l'ancien écran.
Cette mémoire disparaît au redémarrage du backend.

Lorsqu'une transcription révoque une notion déjà affichée, le résultat peut
contenir `removed_concepts`. Le client retire alors ces notions de ses termes,
idées et visuels associés. Ce champ peut être envoyé sans nouvelle idée.

## Envoi d'un segment confirmé

```json
{
  "session_id": "session_001",
  "segment_id": "segment_001",
  "text": "Transcription confirmée"
}
```

Les trois champs sont obligatoires et non vides. Les champs supplémentaires
sont refusés. Les segments sont regroupés par session ; cinq segments
déclenchent une analyse.

L'analyse utilise le service LLM 1 via Ollama. `LLM1_MODEL` permet de choisir
le modèle ; sa valeur par défaut est `qwen2.5:1.5b`.
Si le modèle ne trouve aucune intention créative concrète, le lot est ignoré :
aucun résultat textuel ou visuel n'est envoyé, et la connexion reste ouverte.

## Erreurs

```json
{
  "event": "error",
  "code": "invalid_segment",
  "message": "..."
}
```

Un JSON invalide utilise le code `invalid_json`. La connexion reste ouverte
pour accepter un message valide.

## Résultat textuel

```json
{
  "event": "analysis_result",
  "session_id": "session_001",
  "analysis": {
    "analysis_id": "analysis_0042",
    "supersedes_analysis_id": "analysis_0041",
    "removed_concepts": ["tomates"],
    "visual_keywords": ["calanques de Marseille"],
    "text": {
      "idea": "Identité visuelle naturelle et épurée",
      "details": ["Tons crème", "Vanille"],
      "confidence": "high"
    }
  }
}
```

`supersedes_analysis_id` est facultatif et n'est envoyé que lorsqu'une
correction remplace un résultat déjà affiché dans cette même session.
`removed_concepts` est facultatif et liste les notions que l'IA retire des
résultats déjà affichés. `visual_keywords` est facultatif ; il permet aussi de
retirer l'image associée lorsqu'un terme de recherche visuelle est rétracté.

`confidence` vaut `high`, `medium` ou `low`. Le client présente `high` sous
« Certitudes » et `medium` ou `low` sous « Interprétations incertaines ».

## Résultat visuel

Le contrôle JSON est suivi d'une trame binaire par image, dans le même ordre.
`byte_length` est la taille exacte de la trame correspondante. Le navigateur
associe les octets à `image_id` et `analysis_id`.

```json
{
  "event": "visual_result",
  "session_id": "session_001",
  "analysis": {
    "analysis_id": "analysis_0042",
    "confidence": "high",
    "images": [
      {
        "image_id": "images/img_0081.webp",
        "content_type": "image/webp",
        "byte_length": 48231
      }
    ]
  }
}
```
