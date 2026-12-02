import logging

from application.ports.analysis_model import AnalysisModel
from domain.analysis.entities import Batch, AnalysisResult
from llm.llm1_analysis.adapter import LLM1Adapter

logger = logging.getLogger(__name__)


class LLM1AnalysisService(AnalysisModel):
    def __init__(self, adapter: LLM1Adapter) -> None:
        self._adapter = adapter

    async def analyze(self, batch: Batch) -> AnalysisResult:
        """Analyze a transcript batch and log completion without recording its text."""
        combined = " ".join(s.text for s in batch.segments)
        logger.info(
            "analysis.model.started session_id=%s segment_count=%d",
            batch.session_id,
            len(batch.segments),
        )
        output = await self._adapter.call(combined)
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
        )
