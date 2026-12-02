import asyncio
from collections import deque
import logging
import os
from starlette.websockets import WebSocketDisconnect

from application.orchestrator import Orchestrator
from application.ports.result_delivery import ResultDelivery
from application.ports.task_queue import TaskQueue
from domain.analysis.entities import VisualTask
from domain.analysis.policies import BatchPolicy
from infrastructure.outbox import OutboxDelivery
from infrastructure.ollama_client import OllamaClient
from infrastructure.image_catalog import S3ImageCatalog
from infrastructure.s3_image_fetcher import S3ImageFetcher
from infrastructure.s3_storage import S3ObjectStore
from llm.llm1_analysis.adapter import LLM1Adapter
from llm.llm1_analysis.service import LLM1AnalysisService
from llm.llm2_visual.adapter import LLM2Adapter
from llm.llm2_visual.service import LLM2VisualService
from pipelines.visual.image_search import CatalogImageSearchService
from pipelines.visual.rag import PassthroughRAGRetriever
from pipelines.visual.service import VisualPipelineService

logger = logging.getLogger(__name__)


def _required_model_name(variable: str) -> str:
    """Return a configured model name or explain which .env setting is missing."""
    model = os.environ.get(variable, "").strip()
    if not model:
        raise RuntimeError(f"{variable} must be set in .env")
    return model


class InMemoryTaskQueue(TaskQueue):
    """Keep visual tasks in FIFO order without an external service."""

    def __init__(self) -> None:
        """Initialize the in-memory FIFO queue."""
        self._tasks: deque[VisualTask] = deque()
        self._available = asyncio.Event()

    async def enqueue(self, task: VisualTask) -> None:
        """Add a visual task to the end of the queue."""
        self._tasks.append(task)
        self._available.set()
        logger.info("visual.task.queued task_id=%s", task.task_id)

    async def dequeue(self) -> VisualTask | None:
        """Remove and return the oldest visual task, if any."""
        task = self._tasks.popleft() if self._tasks else None
        if task is not None:
            logger.info("visual.task.dequeued task_id=%s queue_depth=%d", task.task_id, len(self._tasks))
        return task

    async def wait_for_task(self) -> VisualTask:
        """Wait until a visual task is available, then return the oldest one."""
        while not self._tasks:
            self._available.clear()
            if not self._tasks:
                await self._available.wait()
        task = self._tasks.popleft()
        logger.info("visual.task.dequeued task_id=%s queue_depth=%d", task.task_id, len(self._tasks))
        return task

    async def ack(self, task_id: str) -> None:
        """Acknowledge a task already removed from the local queue."""
        logger.info("visual.task.acknowledged task_id=%s", task_id)
        return None


class WebSocketManager:
    """Track active WebSockets and deliver analysis events to their sessions."""

    def __init__(self) -> None:
        """Initialize the active connection registry."""
        self._connections = {}

    def register(self, session_id: str, websocket) -> None:
        """Associate a WebSocket with its analysis session."""
        if self._connections.get(session_id) is websocket:
            return
        self._connections[session_id] = websocket
        logger.info("websocket.connected session_id=%s", session_id)

    def unregister(self, session_id: str, websocket) -> None:
        """Remove a session's WebSocket from the registry."""
        if self._connections.get(session_id) is websocket:
            self._connections.pop(session_id)
            logger.info("websocket.disconnected session_id=%s", session_id)

    async def send(self, session_id: str, message: dict) -> None:
        """Send a JSON event to a connected session when available."""
        websocket = self._connections.get(session_id)
        if websocket is not None:
            try:
                await websocket.send_json(message)
            except (WebSocketDisconnect, OSError, RuntimeError):
                self.unregister(session_id, websocket)
                logger.info("websocket.delivery.skipped session_id=%s", session_id)
                return
            logger.info(
                "websocket.sent session_id=%s event=%s",
                session_id,
                message.get("event"),
            )

    async def send_bytes(self, session_id: str, data: bytes) -> None:
        """Send binary data to a connected session when available."""
        websocket = self._connections.get(session_id)
        if websocket is not None:
            try:
                await websocket.send_bytes(data)
            except (WebSocketDisconnect, OSError, RuntimeError):
                self.unregister(session_id, websocket)
                return
            logger.info(
                "websocket.sent_bytes session_id=%s byte_count=%d",
                session_id,
                len(data),
            )


class InMemoryOutbox:
    """Store delivered events in memory for the local simulation."""

    def __init__(self) -> None:
        """Initialize the collection of outbox entries."""
        self.entries = []

    async def save(self, entry: dict) -> None:
        """Persist an event in the local outbox."""
        self.entries.append(entry)
        logger.info(
            "outbox.queued session_id=%s event=%s",
            entry.get("session_id"),
            entry.get("event"),
        )

    async def mark_sent(self, entry: dict) -> None:
        """Mark an outbox event as delivered."""
        entry["sent"] = True
        logger.info(
            "outbox.sent session_id=%s event=%s",
            entry.get("session_id"),
            entry.get("event"),
        )


class _NoopPublisher:
    """Ignore internal events when no processing log is configured."""

    async def publish(self, event) -> None:
        """Discard an internal event in local mode."""
        return None


def build_local_orchestrator(
    ws_manager: WebSocketManager,
    task_queue: TaskQueue | None = None,
    result_delivery: ResultDelivery | None = None,
) -> Orchestrator:
    """Compose the orchestrator with the model selected for LLM 1."""
    logger.info("orchestrator.composed mode=local")
    return Orchestrator(
        analysis_model=build_local_analysis_model(),
        event_publisher=_NoopPublisher(),
        task_queue=(
            task_queue if task_queue is not None else InMemoryTaskQueue()
        ),
        result_delivery=(
            result_delivery
            if result_delivery is not None
            else OutboxDelivery(InMemoryOutbox(), ws_manager)
        ),
        batch_policy=BatchPolicy(),
    )


def build_local_analysis_model() -> LLM1AnalysisService:
    """Compose LLM 1 with its model selected through the environment."""
    model = _required_model_name("LLM1_MODEL")
    client = OllamaClient(
        base_url=os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434"),
        model=model,
    )
    logger.info("analysis.model.composed provider=ollama model=%s", model)
    return LLM1AnalysisService(LLM1Adapter(client))


def build_local_visual_model() -> LLM2VisualService:
    """Compose LLM 2 with its model selected through the environment."""
    model = _required_model_name("LLM2_MODEL")
    client = OllamaClient(
        base_url=os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434"),
        model=model,
    )
    logger.info("visual.model.composed provider=ollama model=%s", model)
    return LLM2VisualService(LLM2Adapter(client))


def build_s3_image_catalog() -> S3ImageCatalog:
    """Compose the SigLIP/pgvector image catalog from environment configuration."""
    catalog = S3ImageCatalog.from_env()
    logger.info("visual.catalog.composed")
    return catalog


def build_s3_image_fetcher() -> S3ImageFetcher:
    """Compose the S3-backed image fetcher from environment configuration."""
    fetcher = S3ImageFetcher(S3ObjectStore.from_env())
    logger.info("visual.image_fetcher.composed")
    return fetcher


def build_local_visual_pipeline(
    task_queue: TaskQueue, result_delivery: ResultDelivery
) -> VisualPipelineService:
    """Compose the visual worker that returns its result on the analysis socket."""
    return VisualPipelineService(
        visual_model=build_local_visual_model(),
        rag=PassthroughRAGRetriever(),
        image_search=CatalogImageSearchService(build_s3_image_catalog()),
        image_fetcher=build_s3_image_fetcher(),
        delivery=result_delivery,
        publisher=_NoopPublisher(),
        task_queue=task_queue,
    )
