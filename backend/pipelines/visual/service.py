import logging
import os
from collections import OrderedDict

from application.ports.visual_model import VisualModel
from application.ports.result_delivery import ResultDelivery
from application.ports.event_publisher import EventPublisher
from application.ports.task_queue import TaskQueue
from domain.analysis.entities import VisualTask, VisualResult, VisualQuery
from pipelines.visual.rag import RAGRetriever
from pipelines.visual.image_search import ImageFetcher, ImageSearchService

logger = logging.getLogger(__name__)


class VisualPipelineService:
    def __init__(self, visual_model: VisualModel, rag: RAGRetriever,
                 image_search: ImageSearchService, image_fetcher: ImageFetcher,
                 delivery: ResultDelivery, publisher: EventPublisher,
                 task_queue: TaskQueue) -> None:
        self._visual_model = visual_model
        self._use_llm2 = os.getenv("VISUAL_USE_LLM2", "false").lower() in {"true", "1", "yes"}
        self._rag = rag
        self._image_search = image_search
        self._image_fetcher = image_fetcher
        self._delivery = delivery
        self._publisher = publisher
        self._task_queue = task_queue
        self._images_per_batch = max(1, min(5, int(os.environ.get("ASSETS_IMAGES_PER_BATCH", "2"))))
        self._seen: OrderedDict[str, set[str]] = OrderedDict()

    def start(self) -> None:
        """Start image-search resources when the adapter manages a lifecycle."""
        if hasattr(self._image_search, "start"):
            self._image_search.start()

    async def close(self) -> None:
        """Release image-search resources owned by the pipeline."""
        if hasattr(self._image_search, "close"):
            await self._image_search.close()

    async def run(self, task: VisualTask) -> None:
        """Run visual retrieval, delivery, and acknowledgement for one task."""
        session_id = task.context.session_id
        logger.info(
            "visual.task.started session_id=%s analysis_id=%s task_id=%s",
            session_id,
            task.analysis_id,
            task.task_id,
        )
        seen = self._seen.setdefault(session_id, set())
        self._seen.move_to_end(session_id)
        while len(self._seen) > 256:
            self._seen.popitem(last=False)
        try:
            query = (await self._visual_model.build_query(task.context) if self._use_llm2 else
                     VisualQuery(task.analysis_id, " ".join([*task.context.visual_keywords, task.context.idea, *task.context.details])))
        except Exception:
            logger.exception("visual.query.llm2_failed_using_analysis")
            query = VisualQuery(task.analysis_id, " ".join([*task.context.visual_keywords, task.context.idea, *task.context.details]))
        references = await self._rag.retrieve(query)
        logger.info(
            "visual.references.loaded analysis_id=%s reference_count=%d",
            task.analysis_id,
            len(references),
        )
        if hasattr(self._image_search, "search_fresh"):
            requests = await self._image_search.search_fresh(query, references, seen)
        else:
            requests = await self._image_search.search(query, references)
        logger.info(
            "visual.search.completed analysis_id=%s candidate_count=%d",
            task.analysis_id,
            len(requests),
        )
        delivered = 0
        for request in requests:
            if request.image_id in seen:
                continue
            try:
                image = await self._image_fetcher.fetch(request)
                if not image.data:
                    raise ValueError("Empty image object")
            except Exception:
                logger.exception("visual.image.fetch_failed image_id=%s", request.image_id)
                continue
            # Send each selected image immediately, using the existing JSON + binary protocol.
            # The next image is downloaded only after the previous one has been delivered.
            await self._delivery.send_visual(
                VisualResult(
                    task.analysis_id,
                    session_id,
                    [image],
                    confidence=task.context.confidence,
                )
            )
            seen.add(request.image_id)
            delivered += 1
            logger.info("visual.image.delivered analysis_id=%s image_id=%s", task.analysis_id, request.image_id)
            if delivered >= self._images_per_batch:
                break
        if not delivered:
            logger.warning("visual.no_new_image analysis_id=%s candidates=%d", task.analysis_id, len(requests))
            await self._delivery.send_visual(
                VisualResult(
                    task.analysis_id,
                    session_id,
                    [],
                    confidence=task.context.confidence,
                )
            )
        await self._task_queue.ack(task.task_id)
        logger.info(
            "visual.task.completed session_id=%s analysis_id=%s task_id=%s delivered_count=%d",
            session_id,
            task.analysis_id,
            task.task_id,
            delivered,
        )
