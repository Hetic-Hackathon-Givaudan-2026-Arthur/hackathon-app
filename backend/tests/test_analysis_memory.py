import asyncio
import json
import unittest

from application.orchestrator import Orchestrator
from domain.analysis.entities import (
    AnalysisResult,
    AnalysisReviewDecision,
    Batch,
    Segment,
    TranscriptEntry,
)
from domain.analysis.policies import BatchPolicy
from application.commands import IngestSegmentCommand
from infrastructure.outbox import OutboxDelivery
from llm.llm1_analysis.adapter import LLM1Adapter
from llm.llm1_analysis.service import LLM1AnalysisService


class FakeAnalysisModel:
    """Provide deterministic analyses and periodic memory-review decisions."""

    def __init__(self, ideas, decision_factory=None):
        """Store model outputs and an optional review-decision factory."""
        self._ideas = iter(ideas)
        self._decision_factory = decision_factory or (
            lambda *_: AnalysisReviewDecision(action="new")
        )
        self.reviews = []
        self.previous_results = []

    async def analyze(self, batch, previous_results=None):
        """Return the next configured idea for the received batch."""
        self.previous_results.append(list(previous_results or []))
        idea = next(self._ideas)
        if isinstance(idea, AnalysisResult):
            return idea
        if idea is None:
            return None
        return AnalysisResult(
            analysis_id="",
            session_id=batch.session_id,
            idea=idea,
            details=["Détail créatif"],
        )

    async def review_consistency(
        self, candidate, sent_payloads, transcript_history, current_batch
    ):
        """Capture the full memory snapshot and return the configured decision."""
        snapshot = {
            "candidate": candidate,
            "sent_payloads": list(sent_payloads),
            "transcript_history": list(transcript_history),
            "current_batch": current_batch,
        }
        self.reviews.append(snapshot)
        return self._decision_factory(
            candidate, sent_payloads, transcript_history, current_batch
        )


class FakeTaskQueue:
    """Capture visual tasks queued for analyses that were delivered."""

    def __init__(self):
        """Initialize the task collection."""
        self.tasks = []

    async def enqueue(self, task):
        """Record one visual task."""
        self.tasks.append(task)

    async def dequeue(self):
        """Return no task because these tests only inspect enqueued tasks."""
        return None

    async def ack(self, task_id):
        """Accept task acknowledgement without additional state."""


class FakeDelivery:
    """Capture outgoing text payloads and their replacement metadata."""

    def __init__(self):
        """Initialize the list of delivered analysis payloads."""
        self.texts = []

    async def send_text(self, result, *, supersedes_analysis_id=None):
        """Record a sent result and any same-session replacement target."""
        self.texts.append((result, supersedes_analysis_id))

    async def send_visual(self, result):
        """Ignore visual delivery because this suite tests text consistency."""


class FakePublisher:
    """Accept processing events without storing them."""

    async def publish(self, event):
        """Complete event publication for the orchestrator test."""


class AnalysisMemoryTest(unittest.TestCase):
    """Verify global transcript memory, duplicate filtering, and replacement."""

    def _make_orchestrator(self, ideas, decision_factory=None):
        """Compose an orchestrator with deterministic in-memory collaborators."""
        model = FakeAnalysisModel(ideas, decision_factory)
        queue = FakeTaskQueue()
        delivery = FakeDelivery()
        orchestrator = Orchestrator(
            analysis_model=model,
            event_publisher=FakePublisher(),
            task_queue=queue,
            result_delivery=delivery,
            batch_policy=BatchPolicy(threshold=1),
        )
        return orchestrator, model, queue, delivery

    def _send_segments(self, orchestrator, sessions):
        """Submit one unique transcript segment for each requested session."""
        async def send():
            """Deliver one unique segment in each session."""
            for index, session_id in enumerate(sessions):
                await orchestrator.handle(
                    IngestSegmentCommand(
                        session_id=session_id,
                        segment_id=f"segment-{index}",
                        text=f"Dialogue {index}",
                    )
                )

        asyncio.run(send())

    def test_periodic_duplicate_is_suppressed_with_global_history(self):
        """Review the third result against all sessions and suppress a duplicate."""
        def duplicate(*_):
            """Classify the candidate as already represented in memory."""
            return AnalysisReviewDecision(action="duplicate")

        orchestrator, model, queue, delivery = self._make_orchestrator(
            ["Idée A", "Idée B", "Idée C"], duplicate
        )
        self._send_segments(orchestrator, ["session-a", "session-b", "session-c"])

        self.assertEqual(len(delivery.texts), 2)
        self.assertEqual(len(queue.tasks), 2)
        self.assertEqual(len(model.reviews), 1)
        review = model.reviews[0]
        self.assertEqual(len(review["sent_payloads"]), 2)
        self.assertEqual(
            [entry.session_id for entry in review["transcript_history"]],
            ["session-a", "session-b", "session-c"],
        )
        self.assertEqual(review["current_batch"].segments[0].text, "Dialogue 2")

    def test_review_failure_delivers_candidate(self):
        """Keep ordinary analysis delivery working when periodic review fails."""
        def fail_review(*_):
            """Raise the configured service failure during periodic review."""
            raise RuntimeError("review unavailable")

        orchestrator, model, _, delivery = self._make_orchestrator(
            ["Idée A", "Idée B", "Idée C"], fail_review
        )
        self._send_segments(orchestrator, ["session-a", "session-b", "session-c"])

        self.assertEqual(len(model.reviews), 1)
        self.assertEqual(len(delivery.texts), 3)
        self.assertEqual(delivery.texts[2][0].idea, "Idée C")

    def test_irrelevant_analysis_creates_no_text_or_visual_task(self):
        """Skip delivery when the analysis model reports no useful content."""
        orchestrator, model, queue, delivery = self._make_orchestrator([None])
        self._send_segments(orchestrator, ["session-a"])

        self.assertEqual(delivery.texts, [])
        self.assertEqual(queue.tasks, [])
        self.assertEqual(model.reviews, [])
        self.assertNotIn("session-a", orchestrator._batches)

    def test_retractions_only_are_delivered_without_visual_search(self):
        """Send removal instructions even when no replacement idea is available."""
        initial = AnalysisResult(
            analysis_id="",
            session_id="session-a",
            idea="Ambiance fruitée",
            details=["tomates"],
        )
        retraction = AnalysisResult(
            analysis_id="",
            session_id="session-a",
            idea="",
            removed_concepts=["tomates"],
        )
        orchestrator, _, queue, delivery = self._make_orchestrator(
            [initial, retraction]
        )
        self._send_segments(orchestrator, ["session-a", "session-a"])

        self.assertEqual(delivery.texts[1][0].removed_concepts, ["tomates"])
        self.assertEqual(len(queue.tasks), 1)

    def test_retraction_targets_only_displayed_terms_in_same_session(self):
        """Use visible same-session output to validate and apply AI retractions."""
        initial = AnalysisResult(
            analysis_id="",
            session_id="session-a",
            idea="Ambiance jardin",
            details=["7 ou 8 tomates", "France"],
        )
        correction = AnalysisResult(
            analysis_id="",
            session_id="session-a",
            idea="Shampooing doux",
            details=["France", "notes d'agrumes"],
            removed_concepts=["tomates", "France", "calanques"],
        )
        orchestrator, model, _, delivery = self._make_orchestrator(
            [initial, correction]
        )
        self._send_segments(orchestrator, ["session-a", "session-a"])

        self.assertEqual(model.previous_results[1], [initial])
        self.assertEqual(delivery.texts[1][0].removed_concepts, ["tomates"])
        self.assertEqual(delivery.texts[1][0].idea, "Shampooing doux")
        self.assertEqual(
            delivery.texts[1][0].details, ["France", "notes d'agrumes"]
        )
        self.assertEqual(orchestrator._sent_payloads[0].details, ["France"])

    def test_exact_duplicate_is_checked_before_review_interval(self):
        """Suppress equivalent wording immediately without waiting for review."""
        orchestrator, model, queue, delivery = self._make_orchestrator(
            ["Orange floral", " orange,   floral "]
        )
        self._send_segments(orchestrator, ["session-a", "session-b"])

        self.assertEqual(len(delivery.texts), 1)
        self.assertEqual(len(queue.tasks), 1)
        self.assertEqual(model.reviews, [])
        self.assertEqual(len(orchestrator._dialogue_history), 2)

    def test_same_session_replacement_identifies_superseded_payload(self):
        """Tell the frontend which earlier analysis to replace."""
        def replace_first(_candidate, sent_payloads, *_):
            """Replace the earliest delivered analysis."""
            return AnalysisReviewDecision(
                action="replace",
                replaces_analysis_id=sent_payloads[0].analysis_id,
            )

        orchestrator, model, queue, delivery = self._make_orchestrator(
            ["Idée A", "Idée B", "Idée corrigée"], replace_first
        )
        self._send_segments(
            orchestrator, ["session-a", "session-a", "session-a"]
        )

        first_id = delivery.texts[0][0].analysis_id
        self.assertEqual(delivery.texts[2][1], first_id)
        self.assertEqual(
            [result.analysis_id for result in orchestrator._sent_payloads],
            [delivery.texts[1][0].analysis_id, delivery.texts[2][0].analysis_id],
        )
        self.assertEqual(len(queue.tasks), 3)

    def test_cross_session_replacement_only_updates_global_memory(self):
        """Do not send a correction to another session's frontend."""
        def replace_first(_candidate, sent_payloads, *_):
            """Replace the earliest delivered analysis."""
            return AnalysisReviewDecision(
                action="replace",
                replaces_analysis_id=sent_payloads[0].analysis_id,
            )

        orchestrator, _, _, delivery = self._make_orchestrator(
            ["Idée A", "Idée B", "Idée corrigée"], replace_first
        )
        self._send_segments(orchestrator, ["session-a", "session-b", "session-c"])

        self.assertIsNone(delivery.texts[2][1])
        self.assertEqual(
            [result.session_id for result in orchestrator._sent_payloads],
            ["session-b", "session-c"],
        )


class AnalysisReviewAdapterTest(unittest.IsolatedAsyncioTestCase):
    """Verify review output parsing and transcript-history prompt construction."""

    async def test_analysis_prompt_receives_previous_same_session_results(self):
        """Give LLM 1 the exact prior terms that may be retracted."""
        class FakeClient:
            """Capture the prompt and return a valid analysis."""

            def __init__(self):
                """Initialize captured requests."""
                self.messages = []

            async def complete(self, messages):
                """Capture the request and return valid analysis JSON."""
                self.messages = messages
                return json.dumps(
                    {
                        "idea": "Shampooing doux",
                        "details": ["Sensation douce"],
                        "visual_keywords": [],
                    }
                )

        client = FakeClient()
        adapter = LLM1Adapter(client)
        previous = [
            AnalysisResult(
                "analysis-old",
                "session-a",
                "Produit fruité",
                details=["7 ou 8 tomates", "Des tomates"],
            )
        ]

        await adapter.call("Pas de potager dans le produit.", previous)

        self.assertIn(
            "Termes déjà affichés dans cette session",
            client.messages[1]["content"],
        )
        self.assertIn("7 ou 8 tomates", client.messages[1]["content"])
        self.assertIn("Des tomates", client.messages[1]["content"])

    async def test_review_parses_replacement_and_sends_memory_context(self):
        """Pass stored payloads and the full transcript history to LLM 1."""
        class FakeClient:
            """Return a structured replacement decision while capturing messages."""

            def __init__(self):
                """Initialize the captured prompt messages."""
                self.messages = []

            async def complete(self, messages):
                """Capture the prompt and return a valid review response."""
                self.messages = messages
                return json.dumps(
                    {
                        "action": "replace",
                        "replaces_analysis_id": "analysis-old",
                    }
                )

        client = FakeClient()
        adapter = LLM1Adapter(client)
        candidate = AnalysisResult("analysis-new", "session-b", "Nouvelle idée")
        previous = [
            AnalysisResult("analysis-old", "session-a", "Ancienne idée")
        ]
        transcript_history = [
            TranscriptEntry("session-a", "segment-a", "Ancien dialogue"),
            TranscriptEntry("session-b", "segment-b", "Nouvelle correction"),
        ]
        batch = Batch(
            "session-b",
            [
                Segment(
                    "session-b", "segment-b", "Nouvelle correction"
                )
            ],
        )

        decision = await adapter.review_consistency(
            candidate, previous, transcript_history, batch
        )

        self.assertEqual(decision.action, "replace")
        self.assertEqual(decision.replaces_analysis_id, "analysis-old")
        prompt = json.loads(client.messages[1]["content"])
        self.assertEqual(len(prompt["dialogue_history"]), 2)
        self.assertEqual(prompt["sent_payloads"][0]["analysis_id"], "analysis-old")
        self.assertEqual(prompt["current_batch"], ["Nouvelle correction"])


class IrrelevantAnalysisTest(unittest.IsolatedAsyncioTestCase):
    """Verify irrelevant model output is discarded instead of shown to users."""

    async def test_irrelevant_terms_are_cleared_and_not_returned(self):
        """Suppress filler fields even when the model includes them by mistake."""
        class FakeClient:
            """Return an explicitly irrelevant response containing filler."""

            async def complete(self, messages):
                """Return the configured irrelevant response."""
                return json.dumps(
                    {
                        "is_relevant": False,
                        "idea": "Ambiance naturelle",
                        "details": ["Une idée vague"],
                        "visual_keywords": ["beau parfum"],
                    }
                )

        service = LLM1AnalysisService(LLM1Adapter(FakeClient()))
        batch = Batch(
            "session-empty",
            [Segment("session-empty", "segment-1", "Bonjour, ça va ?")],
        )

        result = await service.analyze(batch)

        self.assertIsNone(result)

    async def test_removal_only_response_reaches_analysis_result(self):
        """Preserve retraction instructions even when the LLM has no new idea."""
        class FakeClient:
            """Return only explicit removals for the analyzed transcript."""

            async def complete(self, messages):
                """Return a structured response containing a retraction."""
                return json.dumps(
                    {
                        "is_relevant": False,
                        "removed_concepts": ["tomates"],
                    }
                )

        service = LLM1AnalysisService(LLM1Adapter(FakeClient()))
        batch = Batch(
            "session-removal",
            [Segment("session-removal", "segment-1", "Pas de tomates.")],
        )

        result = await service.analyze(batch)

        self.assertIsNotNone(result)
        self.assertEqual(result.removed_concepts, ["tomates"])
        self.assertEqual(result.idea, "")


class OutboxDeliveryContractTest(unittest.IsolatedAsyncioTestCase):
    """Verify replacement metadata is optional in delivered WebSocket payloads."""

    async def test_replacement_id_is_added_only_when_supplied(self):
        """Preserve the normal payload and attach replacement IDs when requested."""
        class FakeStore:
            """Capture persisted outbox entries."""

            def __init__(self):
                """Initialize saved entries."""
                self.entries = []

            async def save(self, entry):
                """Persist an entry for the test."""
                self.entries.append(entry)

            async def mark_sent(self, entry):
                """Mark an entry sent without additional state."""

        class FakeWebSocket:
            """Capture outgoing WebSocket messages."""

            def __init__(self):
                """Initialize outgoing messages."""
                self.messages = []

            async def send(self, session_id, entry):
                """Capture one outgoing JSON message."""
                self.messages.append((session_id, entry))

        store = FakeStore()
        websocket = FakeWebSocket()
        delivery = OutboxDelivery(store, websocket)

        await delivery.send_text(AnalysisResult("analysis-1", "session-a", "Idée"))
        await delivery.send_text(
            AnalysisResult("analysis-2", "session-a", "Correction"),
            supersedes_analysis_id="analysis-1",
        )
        await delivery.send_text(
            AnalysisResult(
                "analysis-3",
                "session-a",
                "",
                visual_keywords=["calanques"],
                removed_concepts=["tomates"],
            )
        )

        self.assertNotIn("supersedes_analysis_id", store.entries[0]["analysis"])
        self.assertEqual(
            store.entries[1]["analysis"]["supersedes_analysis_id"], "analysis-1"
        )
        self.assertEqual(
            store.entries[2]["analysis"]["removed_concepts"], ["tomates"]
        )
        self.assertEqual(
            store.entries[2]["analysis"]["visual_keywords"], ["calanques"]
        )
        self.assertEqual(len(websocket.messages), 3)
