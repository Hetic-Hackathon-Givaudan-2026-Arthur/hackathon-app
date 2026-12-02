import os

from application.commands import IngestSegmentCommand
from domain.analysis.entities import Batch, Segment

BATCH_SIZE_THRESHOLD = 2


class BatchPolicy:
    def __init__(self, threshold: int | None = None):
        self.threshold = threshold if threshold is not None else int(os.environ.get("BATCH_SIZE_THRESHOLD", str(BATCH_SIZE_THRESHOLD)))
        if self.threshold < 1:
            raise ValueError("BATCH_SIZE_THRESHOLD must be >= 1")

    def accumulate(self, batches: dict[str, Batch], command: IngestSegmentCommand) -> Batch:
        batch = batches.setdefault(command.session_id, Batch(session_id=command.session_id))
        segment = Segment(
            session_id=command.session_id,
            segment_id=command.segment_id,
            text=command.text,
        )
        # idempotence: skip duplicate segment_ids
        if not any(s.segment_id == segment.segment_id for s in batch.segments):
            batch.segments.append(segment)
        return batch

    def should_flush(self, batch: Batch) -> bool:
        return len(batch.segments) >= self.threshold

    def reset(self, batches: dict[str, Batch], session_id: str) -> None:
        batches.pop(session_id, None)
