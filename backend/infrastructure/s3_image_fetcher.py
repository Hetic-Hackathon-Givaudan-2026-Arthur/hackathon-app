import logging

from domain.analysis.entities import ImageRef, ImageRequest
from infrastructure.s3_storage import S3ObjectStore
from pipelines.visual.image_search import ImageFetcher

logger = logging.getLogger(__name__)


class S3ImageFetcher(ImageFetcher):
    """Retrieve image bytes selected by the object-storage catalog."""

    def __init__(self, store: S3ObjectStore) -> None:
        """Initialize the fetcher with the S3 object store."""
        self._store = store

    async def fetch(self, request: ImageRequest) -> ImageRef:
        """Fetch an s3://bucket/key request for WebSocket delivery."""
        bucket, separator, key = request.source_url.removeprefix("s3://").partition("/")
        if not request.source_url.startswith("s3://") or not bucket or not separator or not key:
            raise ValueError(
                f"Image source must be an s3://bucket/key URL: {request.source_url}"
            )
        data = await self._store.get_bytes(bucket, key)
        logger.debug(
            "s3.image.fetched bucket=%s byte_count=%d content_type=%s",
            bucket,
            len(data),
            request.content_type,
        )
        return ImageRef(
            image_id=request.image_id,
            content_type=request.content_type,
            byte_length=len(data),
            data=data,
        )
