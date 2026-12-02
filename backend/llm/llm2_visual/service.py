import logging

from application.ports.visual_model import VisualModel
from domain.analysis.entities import AnalysisResult, VisualQuery
from llm.llm2_visual.adapter import LLM2Adapter

logger = logging.getLogger(__name__)


class LLM2VisualService(VisualModel):
    def __init__(self, adapter: LLM2Adapter) -> None:
        self._adapter = adapter

    async def build_query(self, result: AnalysisResult) -> VisualQuery:
        """Build a visual search query and log its outcome without logging prompt text."""
        logger.info("visual.query.model.started analysis_id=%s", result.analysis_id)
        output = await self._adapter.call(result.idea, result.details)
        logger.info(
            "visual.query.model.completed analysis_id=%s query_length=%d",
            result.analysis_id,
            len(output.query),
        )
        return VisualQuery(analysis_id=result.analysis_id, query=output.query)
