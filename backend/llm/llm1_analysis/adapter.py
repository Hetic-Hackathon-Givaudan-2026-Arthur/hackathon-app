import json
import re

from domain.analysis.entities import (
    AnalysisResult,
    AnalysisReviewDecision,
    Batch,
    TranscriptEntry,
)
from llm.llm1_analysis.prompts import build_prompt
from llm.llm1_analysis.prompts import build_review_prompt
from llm.llm1_analysis.schemas import AnalysisOutput, AnalysisReviewOutput


class LLM1Adapter:
    """Adapts a concrete LLM provider to the AnalysisModel port."""

    def __init__(self, client) -> None:
        self._client = client

    async def call(
        self,
        batch_text: str,
        previous_results: list[AnalysisResult] | None = None,
    ) -> AnalysisOutput:
        """Run LLM 1 analysis with the session's previously displayed results."""
        messages = build_prompt(batch_text, previous_results)
        raw = await self._client.complete(messages)
        data = _parse_json(raw)
        return AnalysisOutput(**data)

    async def review_consistency(
        self,
        candidate: AnalysisResult,
        sent_payloads: list[AnalysisResult],
        transcript_history: list[TranscriptEntry],
        current_batch: Batch,
    ) -> AnalysisReviewDecision:
        """Ask the model to classify a candidate against sent ideas and dialogue history."""
        messages = build_review_prompt(
            candidate, sent_payloads, transcript_history, current_batch
        )
        data = AnalysisReviewOutput(**_parse_json(await self._client.complete(messages)))
        if data.action == "replace" and data.replaces_analysis_id not in {
            result.analysis_id for result in sent_payloads
        }:
            raise ValueError("LLM review referenced an unknown analysis_id")
        return AnalysisReviewDecision(data.action, data.replaces_analysis_id)


def _parse_json(raw: str) -> dict:
    """Extrait le JSON d'une réponse LLM, même si elle contient du texte parasite."""
    # Nettoyage des blocs ```json ... ```
    cleaned = re.sub(r"```(?:json)?\s*", "", raw).strip().rstrip("`").strip()

    # Tentative directe
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Extraction du premier objet JSON trouvé dans le texte
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass

    raise ValueError(f"Réponse LLM non parseable en JSON : {raw[:200]!r}")
