"""Offline incremental S3 indexing and live SQL retrieval via a shared encoder."""
import asyncio
import hashlib
import json
import logging
import mimetypes
import os

from domain.analysis.entities import ImageRequest, VisualQuery
from infrastructure.clip_embeddings import SiglipEmbedder
from infrastructure.pgvector_image_repository import AssetVector, PgVectorImageRepository
from infrastructure.s3_storage import S3ObjectStore
from infrastructure.image_variants import is_original

logger = logging.getLogger(__name__)


def catalog_id(endpoint, bucket, prefix):
    return hashlib.sha256(json.dumps([endpoint.rstrip("/"), bucket, prefix], separators=(",", ":")).encode()).hexdigest()


class S3ImageCatalog:
    def __init__(self, store, bucket, repository, encoder, prefix="", *, batch_size=8,
                 download_workers=6, candidate_limit=12, auto_index=False, refresh_seconds=120):
        self._store, self._bucket, self._repo, self._encoder = store, bucket, repository, encoder
        self._prefix = prefix
        self._batch_size = max(1, min(64, batch_size))
        self._downloads = asyncio.Semaphore(max(1, min(32, download_workers)))
        self._candidate_limit = max(1, min(100, candidate_limit))
        self._auto_index, self._refresh = auto_index, max(5, refresh_seconds)
        self._worker = None
        self._lock = asyncio.Lock()

    @classmethod
    def from_env(cls):
        """Create the image catalog from storage, database, and model settings."""
        bucket, dsn = os.getenv("ASSETS_BUCKET"), os.getenv("DATABASE_URL")
        if not bucket or not dsn:
            raise RuntimeError("ASSETS_BUCKET and DATABASE_URL are required")
        endpoint = os.getenv("AWS_ENDPOINT_URL_S3") or os.getenv("WS_ENDPOINT_URL_S3", "")
        prefix = os.getenv("ASSETS_PREFIX", "")
        encoder = SiglipEmbedder.from_env()
        return cls(S3ObjectStore.from_env(), bucket,
                   PgVectorImageRepository(
                       dsn, catalog_id(endpoint, bucket, prefix), bucket, encoder.model_key
                   ),
                   encoder, prefix,
                   batch_size=int(os.getenv("CLIP_INDEX_BATCH_SIZE", "8")),
                   download_workers=int(os.getenv("CLIP_DOWNLOAD_WORKERS", "6")),
                   candidate_limit=int(os.getenv("ASSETS_SEARCH_CANDIDATES", "12")),
                   auto_index=os.getenv("ASSETS_AUTO_INDEX", "false").lower() in {"true", "1", "yes"},
                   refresh_seconds=float(os.getenv("ASSETS_REFRESH_SECONDS", "120")))

    def start(self):
        if self._worker is None:
            self._worker = asyncio.create_task(self._run())

    async def close(self):
        if self._worker is not None:
            self._worker.cancel()
            try:
                await self._worker
            except asyncio.CancelledError:
                pass
            self._worker = None

    async def _run(self):
        # Warm the encoder without blocking WebSocket startup. No S3 scan by default.
        try:
            await self._encoder.embed_text("fragrance botanical moodboard")
            logger.info("visual.search.ready")
        except Exception:
            logger.exception("visual.search.warmup_failed")
        if not self._auto_index:
            return
        while True:
            try:
                await self.refresh_once()
            except Exception:
                logger.exception("visual.index.refresh_failed")
            await asyncio.sleep(self._refresh)

    async def _download(self, key):
        async with self._downloads:
            try:
                data = await self._store.get_bytes(self._bucket, key)
                if not data:
                    raise ValueError("empty object")
                return data
            except Exception:
                logger.exception("visual.image.download_failed image_id=%s", key)
                return None

    async def refresh_once(self):
        async with self._lock:
            existing = await self._repo.existing()
            logger.info("visual.index.loaded indexed_count=%d", len(existing))
            objects = await self._store.list_objects(self._bucket, self._prefix)
            images = {o["Key"]: o for o in objects if is_original(o.get("Key", ""))}
            logger.info("visual.image_catalog.scanned prefix=%s image_count=%d", self._prefix, len(images))
            stale = [k for k, etag in existing.items() if k not in images or etag != images[k].get("ETag", "")]
            # Only prune after a complete, successful list. Never serve stale vectors for replaced objects.
            await self._repo.delete(stale)
            valid = set(existing) - set(stale)
            pending = [k for k in images if k not in valid]
            failures = 0
            for offset in range(0, len(pending), self._batch_size):
                keys = pending[offset:offset+self._batch_size]
                downloaded = await asyncio.gather(*(self._download(k) for k in keys))
                usable = [(k, data) for k, data in zip(keys, downloaded) if data is not None]
                failures += len(keys) - len(usable)
                if not usable:
                    continue
                vectors = await self._encoder.embed_images([data for _, data in usable])
                if len(vectors) != len(usable):
                    raise ValueError("Encoder returned wrong batch size")
                entries = []
                for (key, _), vector in zip(usable, vectors):
                    if vector is None:
                        failures += 1
                        logger.warning("visual.image.index_failed image_id=%s", key)
                        continue
                    entries.append(AssetVector(key, images[key].get("ETag", ""), mimetypes.guess_type(key)[0] or "image/jpeg", vector))
                # One committed transaction per batch. A restart reuses all committed rows.
                await self._repo.upsert(entries)
                valid.update(e.key for e in entries)
                logger.info("visual.index.batch_committed indexed_count=%d total=%d failed_count=%d", len(valid), len(images), failures)
            status = {"indexed_count": len(valid), "image_count": len(images), "pending_count": len(images)-len(valid), "failed_count": failures}
            logger.info("visual.index.pass_completed %s", status)
            return status

    async def find_fresh(self, query, references, exclude):
        return await self.find(query, references, exclude=exclude)

    async def find(self, query: VisualQuery, references: list[str], *, exclude=None):
        text = " ".join(dict.fromkeys([query.query, *references])).strip()
        if not text:
            return []
        vector = await self._encoder.embed_text(text)
        rows = await self._repo.search(vector, exclude or set(), self._candidate_limit)
        logger.info("visual.vector_search.completed result_count=%d", len(rows))
        return [ImageRequest(row[0], f"s3://{self._bucket}/{row[0]}", row[1], row[3] if len(row) > 3 else "")
                for row in rows if is_original(row[0])]
