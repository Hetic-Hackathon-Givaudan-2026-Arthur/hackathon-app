import logging

from domain.analysis.entities import ImageRef, ImageRequest
from infrastructure.s3_storage import S3ObjectStore
from entrypoints.image_assets import image_path
from pipelines.visual.image_search import ImageFetcher

logger = logging.getLogger(__name__)


class S3ImageFetcher(ImageFetcher):
    """Create temporary display URLs for the selected original."""

    def __init__(self, store: S3ObjectStore) -> None:
        """Initialize the fetcher with the S3 object store."""
        self._store = store

    async def fetch(self, request: ImageRequest) -> ImageRef:
        """Resolve an s3://bucket/key request to a signed HTTP path."""
        bucket, separator, key = request.source_url.removeprefix("s3://").partition("/")
        if not request.source_url.startswith("s3://") or not bucket or not separator or not key:
            raise ValueError(
                f"Image source must be an s3://bucket/key URL: {request.source_url}"
            )
        # No download or binary frame in the analysis path: browsers request WebP over HTTP.
        return ImageRef(request.image_id, "image/webp", 0,
                        image_url=image_path(bucket, key, request.etag))
