from abc import ABC, abstractmethod
from domain.analysis.entities import AnalysisResult, VisualResult


class ResultDelivery(ABC):
    @abstractmethod
    async def send_text(
        self,
        result: AnalysisResult,
        *,
        supersedes_analysis_id: str | None = None,
    ) -> None:
        """Deliver text and optionally identify the same-session result it replaces."""
        ...

    @abstractmethod
    async def send_visual(self, result: VisualResult) -> None: ...
