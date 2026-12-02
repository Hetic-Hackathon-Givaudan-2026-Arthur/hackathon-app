import json

from domain.analysis.entities import AnalysisResult

SYSTEM_PROMPT = """\
Tu analyses une réunion créative pour un produit. Réponds uniquement en français
et en JSON, sans commentaire autour.

{
  "is_relevant": true,
  "idea": "Intention concrète en une phrase",
  "details": ["Décision concrète réellement exprimée"],
  "visual_keywords": ["Terme visuel précis pour chercher une image"],
  "removed_concepts": [],
  "confidence": "high | medium | low"
}

Règles :
- Garde seulement les intentions et choix utiles au produit. Ignore les salutations,
  digressions déclarées inutiles, idées rejetées, questions et suppositions.
- Si aucune idée utile ne reste, retourne is_relevant=false, idea="", details=[],
  visual_keywords=[].
- Ne fabrique rien. Les détails doivent être concrets. Les mots-clés d'image sont
  précis, visuels et utiles à une recherche; évite les mots génériques.
- removed_concepts sert uniquement à effacer d'anciens termes affichés. Chaque
  valeur doit copier un terme exact de la liste « Termes déjà affichés » et être
  explicitement rejetée ou déclarée hors sujet dans la transcription actuelle.
- Si la conversation dit qu'une digression avant un pivot est inutile, retire ses
  anciens termes qui apparaissent dans cette digression. Garde les idées positives
  exprimées après le pivot.
- Ne retire jamais une idée positive parce qu'un élément proche est rejeté :
  « pas de pamplemousse » retire pamplemousse, mais garde agrumes, citron et citron
  vert. Un souvenir positif des calanques, de Marseille, du marché ou du vieux port
  reste accepté.
- Si aucun terme déjà affiché ne doit être retiré, retourne removed_concepts=[].
- Limite details et visual_keywords aux éléments réellement utiles; une liste vide
  est préférable à des mots de remplissage.
\
"""

USER_PROMPT_TEMPLATE = "Transcription : {text}"


def build_prompt(
    text: str,
    previous_results: list[AnalysisResult] | None = None,
) -> list[dict]:
    """Build the analysis prompt with prior same-session payloads for retractions."""
    user_content = ""
    if previous_results:
        terms = list(
            dict.fromkeys(
                term
                for result in previous_results
                for term in [
                    result.idea,
                    *result.details,
                    *result.visual_keywords,
                ]
                if term
            )
        )
        user_content = "Termes déjà affichés dans cette session :\n"
        user_content += json.dumps(terms, ensure_ascii=False)
        user_content += "\n\n"
    else:
        user_content = "Aucun terme n'a encore été envoyé au front.\n\n"
    user_content += USER_PROMPT_TEMPLATE.format(text=text)
    user_content += (
        "\n\nRAPPEL : removed_concepts ne peut contenir que des termes "
        "déjà affichés et clairement rejetés ici."
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_content},
    ]


REVIEW_SYSTEM_PROMPT = """\
Tu vérifies si une nouvelle analyse créative répète ou corrige une idée déjà envoyée.
Utilise l'historique complet des dialogues pour comprendre le contexte, sans mélanger
les sessions : compare l'analyse candidate aux analyses envoyées.

Choisis une seule action :
- "duplicate" si la candidate exprime la même intention qu'une analyse déjà envoyée,
  même avec une formulation différente.
- "replace" seulement si la candidate corrige ou contredit clairement une analyse
  envoyée et que le dialogue courant montre que la nouvelle direction fait foi.
  Fournis alors son analysis_id exact.
- "new" si l'idée est différente sans contredire une idée existante.

Ne remplace pas une idée simplement parce que le sujet est différent. N'invente aucun
identifiant. Réponds uniquement en JSON avec action et replaces_analysis_id
(null sauf pour "replace").
"""


def build_review_prompt(
    candidate,
    sent_payloads,
    transcript_history,
    current_batch,
) -> list[dict]:
    """Build the periodic comparison prompt from memory and the current analysis."""
    data = {
        "sent_payloads": [
            {
                "analysis_id": item.analysis_id,
                "session_id": item.session_id,
                "idea": item.idea,
                "details": item.details,
            }
            for item in sent_payloads
        ],
        "dialogue_history": [
            {
                "session_id": entry.session_id,
                "segment_id": entry.segment_id,
                "text": entry.text,
            }
            for entry in transcript_history
        ],
        "current_batch": [segment.text for segment in current_batch.segments],
        "candidate": {
            "analysis_id": candidate.analysis_id,
            "session_id": candidate.session_id,
            "idea": candidate.idea,
            "details": candidate.details,
        },
    }
    return [
        {"role": "system", "content": REVIEW_SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps(data, ensure_ascii=False)},
    ]
