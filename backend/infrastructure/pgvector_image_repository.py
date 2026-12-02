"""Persistent image embeddings in Neon. Parameterized SQL; no secrets in logs."""
import asyncio
import logging
import math
from dataclasses import dataclass
from infrastructure.clip_embeddings import DIMENSION

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AssetVector:
    key: str
    etag: str
    content_type: str
    embedding: list[float]


def vector_literal(vector):
    if len(vector) != DIMENSION or not all(math.isfinite(v) for v in vector) or not any(vector):
        raise ValueError(f"Expected a finite nonzero {DIMENSION}-dimensional vector")
    return "[" + ",".join(str(float(v)) for v in vector) + "]"


class PgVectorImageRepository:
    def __init__(self, dsn: str, catalog_id: str, bucket: str, model_key: str):
        """Scope vector operations to one catalog and selected embedding model."""
        self._dsn = dsn
        self.catalog_id, self.bucket = catalog_id, bucket
        self._model_key = model_key

    def _connect(self):
        """Open a bounded-time database connection without logging the DSN."""
        import psycopg
        return psycopg.connect(self._dsn, connect_timeout=15)

    def _existing(self):
        """Load indexed image keys and ETags for this catalog and model."""
        with self._connect() as conn:
            rows = conn.execute("SELECT object_key, etag FROM public.accordel_image_vectors WHERE catalog_id=%s AND model_id=%s", (self.catalog_id, self._model_key)).fetchall()
        logger.debug("pgvector.index.loaded row_count=%d", len(rows))
        return dict(rows)

    async def existing(self):
        """Load indexed image metadata without blocking the event loop."""
        return await asyncio.to_thread(self._existing)

    def _upsert(self, entries):
        """Insert or update one batch of image vectors transactionally."""
        rows = [(self.catalog_id, self._model_key, self.bucket, e.key, e.etag, e.content_type, vector_literal(e.embedding)) for e in entries]
        if not rows:
            return
        with self._connect() as conn, conn.cursor() as cur:
            cur.executemany("""INSERT INTO public.accordel_image_vectors
                (catalog_id, model_id, bucket, object_key, etag, content_type, embedding)
                VALUES (%s,%s,%s,%s,%s,%s,%s::vector)
                ON CONFLICT (catalog_id, model_id, object_key) DO UPDATE SET
                etag=EXCLUDED.etag, content_type=EXCLUDED.content_type,
                embedding=EXCLUDED.embedding, updated_at=now()""", rows)
        logger.debug("pgvector.index.upserted row_count=%d", len(rows))

    async def upsert(self, entries):
        """Persist a vector batch without blocking the event loop."""
        await asyncio.to_thread(self._upsert, entries)

    def _delete(self, keys):
        """Remove stale vectors by image key."""
        if keys:
            with self._connect() as conn:
                conn.execute("DELETE FROM public.accordel_image_vectors WHERE catalog_id=%s AND model_id=%s AND object_key=ANY(%s::text[])", (self.catalog_id, self._model_key, list(keys)))
            logger.debug("pgvector.index.deleted row_count=%d", len(keys))

    async def delete(self, keys):
        """Remove stale vectors without blocking the event loop."""
        await asyncio.to_thread(self._delete, keys)

    def _search(self, embedding, exclude, limit):
        """Search nearest image vectors without logging vector contents."""
        vector = vector_literal(embedding)
        with self._connect() as conn:
            rows = conn.execute("""SELECT object_key, content_type, 1 - (embedding <=> %s::vector) AS similarity, etag
                FROM public.accordel_image_vectors WHERE catalog_id=%s AND model_id=%s
                AND NOT (object_key=ANY(%s::text[])) AND left(object_key, 21) <> '__accordel_optimized/'
                ORDER BY embedding <=> %s::vector, object_key LIMIT %s""",
                (vector, self.catalog_id, self._model_key, sorted(exclude), vector, limit)).fetchall()
        logger.debug("pgvector.search.completed result_count=%d", len(rows))
        return rows

    async def search(self, embedding, exclude, limit):
        """Search nearest image vectors without blocking the event loop."""
        return await asyncio.to_thread(self._search, embedding, exclude, limit)
