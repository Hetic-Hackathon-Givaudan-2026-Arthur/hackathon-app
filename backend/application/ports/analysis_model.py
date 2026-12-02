from abc import ABC, abstractmethod
from domain.analysis.entities import (
    AnalysisResult,
    AnalysisReviewDecision,
    Batch,
    TranscriptEntry,
)


class AnalysisModel(ABC):
    @abstractmethod
    async def analyze(
        self,
        batch: Batch,
        previous_results: list[AnalysisResult] | None = None,
    ) -> AnalysisResult | None:
        """Analyze a batch using prior same-session results to identify retractions."""
        ...

    @abstractmethod
    async def review_consistency(
        self,
        candidate: AnalysisResult,
        sent_payloads: list[AnalysisResult],
        transcript_history: list[TranscriptEntry],
        current_batch: Batch,
    ) -> AnalysisReviewDecision:
        """Classify a candidate against earlier payloads and dialogue context."""
        ...
