from abc import ABC, abstractmethod
from typing import Protocol

from domain.analysis.entities import ImageRef, ImageRequest, VisualQuery


class ImageCatalog(Protocol):
    """Provide image candidates selected by the configured search index."""

    async def find(
        self, query: VisualQuery, references: list[str]
    ) -> list[ImageRequest]:
        """Find persisted image requests matching the visual query."""
        ...


class ImageSearchService(ABC):
    def start(self) -> None:
        pass

    async def close(self) -> None:
        pass

    async def search_fresh(self, query: VisualQuery, references: list[str], exclude: set[str]) -> list[ImageRequest]:
        return [r for r in await self.search(query, references) if r.image_id not in exclude]

    @abstractmethod
    async def search(
        self, query: VisualQuery, references: list[str]
    ) -> list[ImageRequest]:
        """Find image requests without downloading image content."""
        ...


class CatalogImageSearchService(ImageSearchService):
    """Search an image catalog and return requests for image retrieval."""

    def __init__(self, catalog: ImageCatalog) -> None:
        """Initialize the service with its database catalog port."""
        self._catalog = catalog

    def start(self) -> None:
        if hasattr(self._catalog, "start"):
            self._catalog.start()

    async def close(self) -> None:
        if hasattr(self._catalog, "close"):
            await self._catalog.close()

    async def search_fresh(self, query: VisualQuery, references: list[str], exclude: set[str]) -> list[ImageRequest]:
        # Concrete live catalog supports exclusion before ranking. Legacy ports
        # still work through the original two-argument search contract.
        if hasattr(self._catalog, "find_fresh"):
            return await self._catalog.find_fresh(query, references, exclude)
        return await super().search_fresh(query, references, exclude)

    async def search(
        self, query: VisualQuery, references: list[str]
    ) -> list[ImageRequest]:
        """Return persisted image requests matching the visual query."""
        return await self._catalog.find(query, references)


class ImageFetcher(ABC):
    """Retrieve image bytes after the database search has selected them."""

    @abstractmethod
    async def fetch(self, request: ImageRequest) -> ImageRef:
        """Download and normalize one selected image."""
        ...
