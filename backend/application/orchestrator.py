import asyncio
from application.commands import IngestSegmentCommand
from application.ports.analysis_model import AnalysisModel
from application.ports.event_publisher import EventPublisher
from application.ports.task_queue import TaskQueue
from application.ports.result_delivery import ResultDelivery
from domain.analysis.entities import (
    AnalysisResult,
    AnalysisReviewDecision,
    Batch,
    TranscriptEntry,
    VisualTask,
)
from domain.analysis.policies import BatchPolicy
from domain.events import (
    AnalysisCompleted,
    AnalysisStarted,
    BatchCreated,
    ProcessingFailed,
    TranscriptReceived,
    VisualTaskQueued,
)
import logging
import re
import unicodedata
import uuid

logger = logging.getLogger(__name__)
CONSISTENCY_REVIEW_INTERVAL = 3


class Orchestrator:
    def __init__(
        self,
        analysis_model: AnalysisModel,
        event_publisher: EventPublisher,
        task_queue: TaskQueue,
        result_delivery: ResultDelivery,
        batch_policy: BatchPolicy,
    ) -> None:
        """Initialize session batching and process-wide analysis memory."""
        self._analysis_model = analysis_model
        self._event_publisher = event_publisher
        self._task_queue = task_queue
        self._result_delivery = result_delivery
        self._batch_policy = batch_policy
        self._batches: dict[str, Batch] = {}
        self._completed_segments: dict[str, set[str]] = {}
        self._dialogue_history: list[TranscriptEntry] = []
        self._sent_payloads: list[AnalysisResult] = []
        self._analysis_count = 0
        self._result_lock = asyncio.Lock()

    async def handle(self, command: IngestSegmentCommand) -> None:
        """Coordinate one segment through analysis, text delivery, and visual queuing."""
        completed_segments = self._completed_segments.setdefault(command.session_id, set())
        if command.segment_id in completed_segments:
            logger.info(
                "segment.duplicate session_id=%s segment_id=%s",
                command.session_id,
                command.segment_id,
            )
            return

        existing_batch = self._batches.get(command.session_id)
        is_new_segment = existing_batch is None or not any(
            segment.segment_id == command.segment_id
            for segment in existing_batch.segments
        )
        if existing_batch and any(
            segment.segment_id == command.segment_id
            for segment in existing_batch.segments
        ) and not self._batch_policy.should_flush(existing_batch):
            return

        batch = self._batch_policy.accumulate(self._batches, command)
        logger.info(
            "segment.accepted session_id=%s segment_id=%s batch_size=%d",
            command.session_id,
            command.segment_id,
            len(batch.segments),
        )

        if is_new_segment:
            self._dialogue_history.append(
                TranscriptEntry(
                    session_id=command.session_id,
                    segment_id=command.segment_id,
                    text=command.text,
                )
            )
            await self._event_publisher.publish(
                TranscriptReceived(
                    session_id=command.session_id,
                    segment_id=command.segment_id,
                )
            )
        if not self._batch_policy.should_flush(batch):
            logger.debug(
                "batch.buffered session_id=%s segment_count=%d",
                batch.session_id,
                len(batch.segments),
            )
            return

        logger.info(
            "batch.ready session_id=%s segment_count=%d",
            batch.session_id,
            len(batch.segments),
        )
        await self._event_publisher.publish(
            BatchCreated(
                session_id=batch.session_id,
                segment_count=len(batch.segments),
            )
        )
        await self._event_publisher.publish(
            AnalysisStarted(session_id=batch.session_id)
        )

        try:
            logger.info(
                "analysis.started session_id=%s segment_count=%d",
                batch.session_id,
                len(batch.segments),
            )
            previous_results = [
                sent
                for sent in self._sent_payloads
                if sent.session_id == batch.session_id
            ]
            result = await self._analysis_model.analyze(batch, previous_results)
            if result is not None:
                self._apply_removed_concepts(result, previous_results)
            if result is None:
                logger.info(
                    "analysis.skipped_no_relevant_content session_id=%s",
                    batch.session_id,
                )
            elif not (
                result.idea.strip()
                or result.details
                or result.visual_keywords
                or result.removed_concepts
            ):
                logger.info(
                    "analysis.skipped_empty_result session_id=%s",
                    batch.session_id,
                )
            else:
                result.analysis_id = f"analysis_{uuid.uuid4().hex[:8]}"
                logger.info(
                    "analysis.id_assigned session_id=%s analysis_id=%s",
                    result.session_id,
                    result.analysis_id,
                )

                await self._event_publisher.publish(AnalysisCompleted(result=result))
                if not (
                    result.idea.strip()
                    or result.details
                    or result.visual_keywords
                ):
                    await self._result_delivery.send_text(result)
                    logger.info(
                        "analysis.retractions.delivered session_id=%s analysis_id=%s concept_count=%d",
                        result.session_id,
                        result.analysis_id,
                        len(result.removed_concepts),
                    )
                elif await self._deliver_if_relevant(result, batch):
                    logger.info(
                        "text.delivered session_id=%s analysis_id=%s",
                        result.session_id,
                        result.analysis_id,
                    )

                    task = VisualTask(
                        analysis_id=result.analysis_id,
                        context=result,
                        task_id=f"task_{result.analysis_id.removeprefix('analysis_')}",
                    )
                    await self._task_queue.enqueue(task)
                    await self._event_publisher.publish(VisualTaskQueued(task=task))
                    logger.info(
                        "visual.task.published session_id=%s analysis_id=%s task_id=%s",
                        result.session_id,
                        result.analysis_id,
                        task.task_id,
                    )
        except Exception as error:
            logger.exception(
                "processing.failed session_id=%s segment_id=%s",
                command.session_id,
                command.segment_id,
            )
            await self._event_publisher.publish(
                ProcessingFailed(reason=str(error), retryable=True)
            )
            raise
        else:
            completed_segments.update(
                segment.segment_id for segment in batch.segments
            )
            self._batch_policy.reset(self._batches, command.session_id)

    async def _deliver_if_relevant(
        self, result: AnalysisResult, batch: Batch
    ) -> bool:
        """Check duplicate and periodic semantic memory before delivering an analysis."""
        async with self._result_lock:
            self._analysis_count += 1
            duplicate = self._contains_idea(result.idea)
            decision = AnalysisReviewDecision(action="new")

            if self._analysis_count % CONSISTENCY_REVIEW_INTERVAL == 0:
                try:
                    decision = await self._analysis_model.review_consistency(
                        result,
                        list(self._sent_payloads),
                        list(self._dialogue_history),
                        batch,
                    )
                    logger.info(
                        "analysis.review.completed session_id=%s analysis_id=%s action=%s",
                        result.session_id,
                        result.analysis_id,
                        decision.action,
                    )
                except Exception:
                    logger.exception(
                        "analysis.review.failed_falling_back_to_new session_id=%s analysis_id=%s",
                        result.session_id,
                        result.analysis_id,
                    )

            if duplicate and not result.removed_concepts:
                decision = AnalysisReviewDecision(action="duplicate")

            if decision.action == "duplicate" and not result.removed_concepts:
                logger.info(
                    "analysis.duplicate.suppressed session_id=%s analysis_id=%s",
                    result.session_id,
                    result.analysis_id,
                )
                return False

            replaced = None
            supersedes_analysis_id = None
            if decision.action == "replace":
                replaced = next(
                    (
                        sent
                        for sent in self._sent_payloads
                        if sent.analysis_id == decision.replaces_analysis_id
                    ),
                    None,
                )
                if replaced is None:
                    logger.error(
                        "analysis.review.invalid_replacement session_id=%s analysis_id=%s",
                        result.session_id,
                        result.analysis_id,
                    )
                elif replaced.session_id == result.session_id:
                    supersedes_analysis_id = replaced.analysis_id

            if supersedes_analysis_id is None:
                await self._result_delivery.send_text(result)
            else:
                await self._result_delivery.send_text(
                    result, supersedes_analysis_id=supersedes_analysis_id
                )
            if replaced is not None:
                self._sent_payloads.remove(replaced)
            self._sent_payloads.append(result)
            return True

    def _contains_idea(self, idea: str) -> bool:
        """Match a normalized idea against payloads already sent to any session."""
        normalized = _normalize_idea(idea)
        return bool(normalized) and any(
            _normalize_idea(sent.idea) == normalized
            for sent in self._sent_payloads
        )

    def _apply_removed_concepts(
        self,
        result: AnalysisResult,
        previous_results: list[AnalysisResult],
    ) -> None:
        """Limit retractions to visible same-session terms and purge them from memory."""
        visible_terms = [
            term
            for previous in previous_results
            for term in [
                previous.idea,
                *previous.details,
                *previous.visual_keywords,
            ]
            if term
        ]
        current_terms = [
            term
            for term in [
                result.idea,
                *result.details,
                *result.visual_keywords,
            ]
            if term
        ]
        result.removed_concepts = [
            concept
            for concept in result.removed_concepts
            if any(_matches_concept(term, concept) for term in visible_terms)
            and not any(
                _matches_concept(term, concept) for term in current_terms
            )
        ]
        if not result.removed_concepts:
            return

        concepts = result.removed_concepts
        for previous in previous_results:
            if any(_matches_concept(previous.idea, concept) for concept in concepts):
                previous.idea = ""
            previous.details = [
                term
                for term in previous.details
                if not any(_matches_concept(term, concept) for concept in concepts)
            ]
            previous.visual_keywords = [
                term
                for term in previous.visual_keywords
                if not any(_matches_concept(term, concept) for concept in concepts)
            ]
        self._sent_payloads = [
            sent
            for sent in self._sent_payloads
            if sent.idea or sent.details or sent.visual_keywords
        ]

        result.details = [
            term
            for term in result.details
            if not any(_matches_concept(term, concept) for concept in concepts)
        ]
        result.visual_keywords = [
            term
            for term in result.visual_keywords
            if not any(_matches_concept(term, concept) for concept in concepts)
        ]
        if any(_matches_concept(result.idea, concept) for concept in concepts):
            result.idea = ""


def _normalize_idea(idea: str) -> str:
    """Normalize spacing, punctuation, and case for exact duplicate detection."""
    normalized = unicodedata.normalize("NFKC", idea).casefold()
    return " ".join(re.sub(r"[^\w]+", " ", normalized).split())


def _matches_concept(text: str, concept: str) -> bool:
    """Match a retracted concept against a previous displayed phrase."""
    ignored = {
        "a",
        "au",
        "aux",
        "de",
        "des",
        "du",
        "d",
        "et",
        "la",
        "le",
        "les",
        "l",
        "ou",
        "un",
        "une",
        "produit",
        "produits",
    }

    def tokens(value: str) -> set[str]:
        """Normalize meaningful words and remove common French filler."""
        normalized = unicodedata.normalize("NFKD", value).casefold()
        words = re.findall(r"[^\W_]+", normalized)
        return {
            word[:-1] if len(word) > 4 and word.endswith("s") else word
            for word in words
            if word not in ignored and not word.isdigit()
        }

    concept_words = tokens(concept)
    return bool(concept_words) and concept_words.issubset(tokens(text))
