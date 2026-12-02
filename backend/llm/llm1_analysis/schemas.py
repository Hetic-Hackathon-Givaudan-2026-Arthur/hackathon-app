from pydantic import BaseModel, ConfigDict, Field, model_validator

from domain.analysis.entities import Confidence, ReviewAction


class AnalysisInput(BaseModel):
    session_id: str
    batch_text: str


class AnalysisOutput(BaseModel):
    is_relevant: bool = True
    idea: str = ""
    details: list[str] = Field(default_factory=list)
    visual_keywords: list[str] = Field(default_factory=list)
    removed_concepts: list[str] = Field(default_factory=list)
    confidence: Confidence = "low"

    @model_validator(mode="after")
    def clear_irrelevant_content(self):
        """Discard generated terms when the model finds no useful creative intent."""
        if not self.is_relevant or not self.idea.strip():
            self.is_relevant = False
            self.idea = ""
            self.details = []
            self.visual_keywords = []
        return self


class AnalysisReviewOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: ReviewAction
    replaces_analysis_id: str | None = None

    @model_validator(mode="after")
    def validate_replacement(self):
        """Require a target ID only when the review chooses replacement."""
        if self.action == "replace" and not self.replaces_analysis_id:
            raise ValueError("A replacement decision must identify an analysis")
        if self.action != "replace" and self.replaces_analysis_id is not None:
            raise ValueError("Only replacement decisions may identify an analysis")
        return self
