import json
import logging
from datetime import datetime, UTC
from application.ports.result_delivery import ResultDelivery
from domain.analysis.entities import AnalysisResult, VisualResult

logger = logging.getLogger(__name__)


class OutboxDelivery(ResultDelivery):
    """Persists results before sending; supports replay on reconnect."""

    def __init__(self, store, websocket_manager) -> None:
        self._store = store
        self._ws = websocket_manager

    async def send_text(
        self,
        result: AnalysisResult,
        *,
        supersedes_analysis_id: str | None = None,
    ) -> None:
        """Queue and deliver one text result and any same-session replacement."""
        entry = {
            "event": "analysis_result",
            "session_id": result.session_id,
            "analysis": {
                "analysis_id": result.analysis_id,
                "text": {
                    "idea": result.idea,
                    "details": result.details,
                    "confidence": result.confidence,
                },
            },
            "queued_at": datetime.now(UTC).isoformat(),
            "sent": False,
        }
        if supersedes_analysis_id is not None:
            entry["analysis"]["supersedes_analysis_id"] = supersedes_analysis_id
        if result.visual_keywords:
            entry["analysis"]["visual_keywords"] = result.visual_keywords
        if result.removed_concepts:
            entry["analysis"]["removed_concepts"] = result.removed_concepts
        await self._store.save(entry)
        await self._ws.send(result.session_id, entry)
        await self._store.mark_sent(entry)
        logger.info(
            "delivery.text.completed session_id=%s analysis_id=%s",
            result.session_id,
            result.analysis_id,
        )

    async def send_visual(self, result: VisualResult) -> None:
        """Queue and deliver visual metadata and bytes without logging image data."""
        control = {
            "event": "visual_result",
            "session_id": result.session_id,
            "analysis": {
                "analysis_id": result.analysis_id,
                "confidence": result.confidence,
                "images": [
                    {
                        "image_id": img.image_id,
                        "content_type": img.content_type,
                        "byte_length": img.byte_length,
                    }
                    for img in result.images
                ],
            },
            "queued_at": datetime.now(UTC).isoformat(),
            "sent": False,
        }
        await self._store.save(control)
        await self._ws.send(result.session_id, control)
        for img in result.images:
            await self._ws.send_bytes(result.session_id, img.data)
        await self._store.mark_sent(control)
        logger.info(
            "delivery.visual.completed session_id=%s analysis_id=%s image_count=%d byte_count=%d",
            result.session_id,
            result.analysis_id,
            len(result.images),
            sum(img.byte_length for img in result.images),
        )
