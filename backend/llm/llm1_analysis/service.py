import logging

from application.ports.analysis_model import AnalysisModel
from domain.analysis.entities import (
    AnalysisResult,
    AnalysisReviewDecision,
    Batch,
    TranscriptEntry,
)
from llm.llm1_analysis.adapter import LLM1Adapter

logger = logging.getLogger(__name__)


class LLM1AnalysisService(AnalysisModel):
    def __init__(self, adapter: LLM1Adapter) -> None:
        self._adapter = adapter

    async def analyze(
        self,
        batch: Batch,
        previous_results: list[AnalysisResult] | None = None,
    ) -> AnalysisResult | None:
        """Analyze a transcript batch and log completion without recording its text."""
        combined = " ".join(s.text for s in batch.segments)
        logger.info(
            "analysis.model.started session_id=%s segment_count=%d",
            batch.session_id,
            len(batch.segments),
        )
        output = await self._adapter.call(combined, previous_results)
        if not output.is_relevant and not output.removed_concepts:
            logger.info(
                "analysis.model.no_relevant_content session_id=%s",
                batch.session_id,
            )
            return None
        if not output.is_relevant:
            logger.info(
                "analysis.model.retractions_only session_id=%s count=%d",
                batch.session_id,
                len(output.removed_concepts),
            )
            return AnalysisResult(
                analysis_id="",
                session_id=batch.session_id,
                idea="",
                removed_concepts=output.removed_concepts,
            )
        logger.info(
            "analysis.model.completed session_id=%s detail_count=%d keyword_count=%d",
            batch.session_id,
            len(output.details),
            len(output.visual_keywords),
        )
        return AnalysisResult(
            analysis_id="",
            session_id=batch.session_id,
            idea=output.idea,
            details=output.details,
            visual_keywords=output.visual_keywords,
            confidence=output.confidence,
            removed_concepts=output.removed_concepts,
        )

    async def review_consistency(
        self,
        candidate: AnalysisResult,
        sent_payloads: list[AnalysisResult],
        transcript_history: list[TranscriptEntry],
        current_batch: Batch,
    ) -> AnalysisReviewDecision:
        """Review periodic analysis output against the in-memory global history."""
        return await self._adapter.review_consistency(
            candidate, sent_payloads, transcript_history, current_batch
        )
