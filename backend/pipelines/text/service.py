import logging

from application.ports.result_delivery import ResultDelivery
from application.ports.event_publisher import EventPublisher
from domain.analysis.entities import AnalysisResult
from domain.events import AnalysisCompleted

logger = logging.getLogger(__name__)


class TextPipelineService:
    def __init__(self, delivery: ResultDelivery, publisher: EventPublisher) -> None:
        self._delivery = delivery
        self._publisher = publisher

    async def run(self, result: AnalysisResult) -> None:
        """Deliver and publish a completed text analysis with trace metadata."""
        logger.info(
            "text.pipeline.started session_id=%s analysis_id=%s",
            result.session_id,
            result.analysis_id,
        )
        await self._delivery.send_text(result)
        await self._publisher.publish(AnalysisCompleted(result=result))
        logger.info(
            "text.pipeline.completed session_id=%s analysis_id=%s",
            result.session_id,
            result.analysis_id,
        )
