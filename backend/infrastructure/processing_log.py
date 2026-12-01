import logging
from datetime import datetime, UTC
from domain.events import DomainEvent

logger = logging.getLogger(__name__)


class ProcessingLog:
    """Append-only log of processing events for traceability."""

    def __init__(self, store) -> None:
        self._store = store

    async def record(self, event: DomainEvent) -> None:
        """Append one domain event and log its type without its payload."""
        entry = {
            "event_type": type(event).__name__,
            "occurred_at": event.occurred_at.isoformat(),
            "payload": vars(event),
        }
        await self._store.append(entry)
        logger.info("processing.event.recorded event_type=%s", entry["event_type"])
