from dataclasses import dataclass, field
from typing import Literal

Confidence = Literal["high", "medium", "low"]
ReviewAction = Literal["duplicate", "replace", "new"]


@dataclass(frozen=True)
class TranscriptEntry:
    session_id: str
    segment_id: str
    text: str


@dataclass(frozen=True)
class AnalysisReviewDecision:
    action: ReviewAction
    replaces_analysis_id: str | None = None


@dataclass
class Segment:
    session_id: str
    segment_id: str
    text: str


@dataclass
class Batch:
    session_id: str
    segments: list[Segment] = field(default_factory=list)


@dataclass
class AnalysisResult:
    analysis_id: str
    session_id: str
    idea: str
    details: list[str] = field(default_factory=list)
    visual_keywords: list[str] = field(default_factory=list)
    confidence: Confidence = "low"
    removed_concepts: list[str] = field(default_factory=list)


@dataclass
class VisualQuery:
    analysis_id: str
    query: str


@dataclass
class VisualTask:
    analysis_id: str
    context: AnalysisResult
    task_id: str = ""


@dataclass
class ImageRef:
    image_id: str
    content_type: str
    byte_length: int
    data: bytes = field(default_factory=bytes)


@dataclass(frozen=True)
class ImageRequest:
    image_id: str
    source_url: str
    content_type: str


@dataclass
class VisualResult:
    analysis_id: str
    session_id: str
    images: list[ImageRef] = field(default_factory=list)
    confidence: Confidence = "low"
