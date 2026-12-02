import unittest


from domain.analysis.entities import (
    AnalysisResult,
    ImageRef,
    ImageRequest,
    VisualTask,
)
from pipelines.visual.image_search import CatalogImageSearchService
from pipelines.visual.service import VisualPipelineService
from pipelines.visual.rag import PassthroughRAGRetriever


class FakeCatalog:
    """Return one catalog image request for the pipeline test."""

    async def find(self, query, references):
        """Return a deterministic image request selected by the query."""
        return [
            ImageRequest(
                image_id="image-1",
                source_url="https://images.test/image-1.webp",
                content_type="image/webp",
            )
        ]


class FakeVisualModel:
    """Build a deterministic visual query for the pipeline test."""

    async def build_query(self, result):
        """Convert the analysis result into a visual query."""
        from domain.analysis.entities import VisualQuery

        return VisualQuery(analysis_id=result.analysis_id, query=result.idea)


class FakeImageFetcher:
    """Represent the service that downloads the selected image."""

    async def fetch(self, request):
        """Return the bytes that the front-end delivery service will receive."""
        return ImageRef(
            image_id=request.image_id,
            content_type=request.content_type,
            byte_length=4,
            data=b"test",
        )


class FakeDelivery:
    """Capture the visual message sent to the front-end delivery port."""

    def __init__(self):
        """Initialize the captured visual result."""
        self.result = None

    async def send_visual(self, result):
        """Store the visual result sent by the pipeline."""
        self.result = result


class FakePublisher:
    """Provide the event publisher required by the visual pipeline."""

    async def publish(self, event):
        """Ignore events in this focused pipeline test."""


class FakeQueue:
    """Provide task acknowledgement for the visual pipeline test."""

    def __init__(self):
        """Initialize the acknowledgement capture."""
        self.acknowledged = None

    async def ack(self, task_id):
        """Capture the acknowledged task identifier."""
        self.acknowledged = task_id


class VisualPipelineTest(unittest.IsolatedAsyncioTestCase):
    """Verify catalog selection, image retrieval, and front-end delivery."""

    async def test_catalog_search_then_image_delivery(self):
        """Verify the complete visual handoff and task acknowledgement."""
        catalog_search = CatalogImageSearchService(FakeCatalog())
        delivery = FakeDelivery()
        queue = FakeQueue()
        pipeline = VisualPipelineService(
            visual_model=FakeVisualModel(),
            rag=PassthroughRAGRetriever(),
            image_search=catalog_search,
            image_fetcher=FakeImageFetcher(),
            delivery=delivery,
            publisher=FakePublisher(),
            task_queue=queue,
        )
        task = VisualTask(
            analysis_id="analysis_12345678",
            context=AnalysisResult(
                analysis_id="analysis_12345678",
                session_id="session-1",
                idea="minimal natural",
            ),
            task_id="task_12345678",
        )

        await pipeline.run(task)

        self.assertEqual(delivery.result.analysis_id, task.analysis_id)
        self.assertEqual(delivery.result.images[0].data, b"test")
        self.assertEqual(queue.acknowledged, task.task_id)


