import asyncio
import json
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from composition.dependencies import build_local_analysis_model, build_local_visual_model
from entrypoints.websocket_api import create_app, router
from domain.analysis.entities import Batch, ImageRef, ImageRequest, Segment, VisualQuery
from llm.llm1_analysis.adapter import LLM1Adapter
from llm.llm1_analysis.service import LLM1AnalysisService
from pipelines.visual.service import VisualPipelineService


class FakeLLM1Client:
    """Return a structured analysis while capturing the LLM prompt."""

    def __init__(self):
        """Initialize the prompt capture."""
        self.messages = []

    async def complete(self, messages):
        """Return a valid LLM 1 response for the test batch."""
        self.messages.append(messages)
        return json.dumps(
            {
                "idea": "Qwen analysis",
                "details": [f"detail {number}" for number in range(1, 6)],
                "visual_keywords": ["floral"],
                "confidence": "high",
            }
        )


class AnalysisWebSocketContractTest(unittest.TestCase):
    """Verify the single analysis WebSocket request and response contract."""

    def setUp(self):
        config = patch.dict(os.environ, {"BATCH_SIZE_THRESHOLD": "5", "ASSETS_IMAGES_PER_BATCH": "2", "VISUAL_USE_LLM2": "true"})
        config.start()
        self.addCleanup(config.stop)

    def test_analysis_model_uses_configured_model_for_llm1(self):
        """Verify LLM 1 composes Ollama with its environment-selected model."""
        with patch.dict(
            os.environ,
            {
                "OLLAMA_BASE_URL": "http://ollama.test",
                "LLM1_MODEL": "qwen2.5:1.5b",
            },
        ):
            with patch("composition.dependencies.OllamaClient") as client_factory:
                model = build_local_analysis_model()

        self.assertIsInstance(model, LLM1AnalysisService)
        client_factory.assert_called_once_with(
            base_url="http://ollama.test",
            model="qwen2.5:1.5b",
        )

    def test_visual_model_uses_configured_model_for_llm2(self):
        """Verify LLM 2 receives the model selected in the environment."""
        with patch.dict(
            os.environ,
            {
                "OLLAMA_BASE_URL": "http://ollama.test",
                "LLM2_MODEL": "qwen2.5:7b",
            },
        ):
            with patch("composition.dependencies.OllamaClient") as client_factory:
                build_local_visual_model()

        client_factory.assert_called_once_with(
            base_url="http://ollama.test",
            model="qwen2.5:7b",
        )

    def test_analysis_logs_do_not_include_transcript_text(self):
        """Verify operational logs expose analysis stages without transcript data."""
        secret_text = "private transcript content"
        model = LLM1AnalysisService(LLM1Adapter(FakeLLM1Client()))
        batch = Batch(
            "session-log-test",
            [Segment("session-log-test", "segment-1", secret_text)],
        )

        with self.assertLogs("llm.llm1_analysis.service", level="INFO") as captured:
            asyncio.run(model.analyze(batch))

        self.assertIn("analysis.model.started", captured.output[0])
        self.assertIn("analysis.model.completed", captured.output[1])
        self.assertNotIn(secret_text, "\n".join(captured.output))

    def test_analysis_route_accepts_segments_and_returns_text_result(self):
        """Validate five segments, one analysis result, and a queued visual task."""
        routes = [route.path for route in router.routes]
        self.assertEqual(routes, ["/ws/analyse"])
        client = FakeLLM1Client()
        with patch("composition.dependencies.OllamaClient", return_value=client):
            app = create_app(start_visual_worker=False)
            with TestClient(app) as test_client:
                with test_client.websocket_connect("/ws/analyse") as websocket:
                    websocket.send_json(
                        {
                            "type": "transcript",
                            "text": "old request format",
                            "isFinal": True,
                            "sessionId": "session-1",
                        }
                    )
                    self.assertEqual(
                        websocket.receive_json()["code"], "invalid_segment"
                    )

                    for number in range(1, 6):
                        websocket.send_json(
                            {
                                "session_id": "session-1",
                                "segment_id": f"segment-{number}",
                                "text": f"confirmed segment {number}",
                            }
                        )

                    result = websocket.receive_json()
                    self.assertEqual(result["event"], "analysis_result")
                    self.assertEqual(result["session_id"], "session-1")
                    self.assertEqual(
                        result["analysis"]["text"]["idea"], "Qwen analysis"
                    )
                    self.assertEqual(
                        result["analysis"]["text"]["confidence"], "high"
                    )
                    self.assertEqual(
                        len(result["analysis"]["text"]["details"]), 5
                    )

            task = asyncio.run(app.state.task_queue.dequeue())
            self.assertIsNotNone(task)
            self.assertEqual(task.context.session_id, "session-1")

        self.assertEqual(len(client.messages), 1)
        self.assertIn("confirmed segment 1", client.messages[0][-1]["content"])

    def test_visual_result_uses_the_same_analysis_socket(self):
        """Run mocked LLM2, RAG, search, fetch, and delivery in sequence."""
        trace = []

        class FakeVisualModel:
            """Produce a visual query from the completed text analysis."""

            async def build_query(self, result):
                """Record the LLM2 stage and return its deterministic query."""
                trace.append("llm2")
                return VisualQuery(result.analysis_id, "best matching image")

        class FakeRAG:
            """Provide one reference for the visual search."""

            async def retrieve(self, query):
                """Record RAG and return a deterministic reference."""
                trace.append("rag")
                return ["reference"]

        class FakeImageSearch:
            """Select the single best matching image request."""

            async def search(self, query, references):
                """Record vector search and return one matching image."""
                self_query = query.query
                if self_query != "best matching image" or references != ["reference"]:
                    raise AssertionError("visual search received an invalid query")
                trace.append("search")
                return [
                    ImageRequest(
                        "best-image",
                        "s3://assets/best-image.webp",
                        "image/webp",
                    ),
                    ImageRequest("second-image", "s3://assets/second-image.webp", "image/webp")
                ]

        class FakeImageFetcher:
            """Return deterministic image bytes for the selected request."""

            async def fetch(self, request):
                """Record retrieval and return the image transport payload."""
                if request.image_id not in {"best-image", "second-image"}:
                    raise AssertionError("unexpected image selected")
                trace.append("fetch")
                data = b"fake-image"
                return ImageRef(
                    request.image_id,
                    request.content_type,
                    len(data),
                    data,
                )

        class FakePublisher:
            """Satisfy the visual pipeline's event publisher port."""

            async def publish(self, event):
                """No-op because this test verifies WebSocket delivery."""

        class RecordingDelivery:
            """Record delivery while forwarding through the real outbox adapter."""

            def __init__(self, delivery):
                """Store the real adapter used by the analysis socket."""
                self._delivery = delivery

            async def send_visual(self, result):
                """Send the visual result and record the successful stage."""
                trace.append("delivery")
                await self._delivery.send_visual(result)

        class RecordingQueue:
            """Record the acknowledgement performed after delivery."""

            def __init__(self, queue):
                """Store the application's task queue."""
                self._queue = queue

            async def ack(self, task_id):
                """Acknowledge the task only after the image has been sent."""
                trace.append("ack")
                await self._queue.ack(task_id)

        def build_pipeline(queue, delivery):
            """Compose the real visual pipeline around deterministic adapters."""
            return VisualPipelineService(
                visual_model=FakeVisualModel(),
                rag=FakeRAG(),
                image_search=FakeImageSearch(),
                image_fetcher=FakeImageFetcher(),
                delivery=RecordingDelivery(delivery),
                publisher=FakePublisher(),
                task_queue=RecordingQueue(queue),
            )

        with (
            patch(
                "entrypoints.websocket_api.build_local_visual_pipeline",
                side_effect=build_pipeline,
            ),
            patch(
                "composition.dependencies.OllamaClient",
                return_value=FakeLLM1Client(),
            ),
        ):
            app = create_app()
            with TestClient(app) as client:
                with client.websocket_connect("/ws/analyse") as websocket:
                    for number in range(1, 6):
                        websocket.send_json(
                            {
                                "session_id": "session-2",
                                "segment_id": f"segment-{number}",
                                "text": f"confirmed segment {number}",
                            }
                        )

                    text_result = websocket.receive_json()
                    visual_result = websocket.receive_json()
                    image_bytes = websocket.receive_bytes()
                    second_visual = websocket.receive_json()
                    second_bytes = websocket.receive_bytes()

        self.assertEqual(text_result["event"], "analysis_result")
        self.assertEqual(text_result["analysis"]["text"]["confidence"], "high")
        self.assertEqual(visual_result["event"], "visual_result")
        self.assertEqual(visual_result["analysis"]["confidence"], "high")
        self.assertEqual(
            visual_result["analysis"]["analysis_id"],
            text_result["analysis"]["analysis_id"],
        )
        self.assertEqual(
            visual_result["analysis"]["images"][0]["byte_length"],
            len(image_bytes),
        )
        self.assertEqual(image_bytes, b"fake-image")
        self.assertEqual(second_visual["analysis"]["images"][0]["image_id"], "second-image")
        self.assertEqual(second_visual["analysis"]["analysis_id"], text_result["analysis"]["analysis_id"])
        self.assertEqual(second_bytes, b"fake-image")
        self.assertEqual(
            trace,
            ["llm2", "rag", "search", "fetch", "delivery", "fetch", "delivery", "ack"],
        )