"""Persistent image embeddings in Neon. Parameterized SQL; no secrets in logs."""
import asyncio
import math
from dataclasses import dataclass
from infrastructure.clip_embeddings import DIMENSION, MODEL_KEY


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
    def __init__(self, dsn: str, catalog_id: str, bucket: str):
        self._dsn = dsn
        self.catalog_id, self.bucket = catalog_id, bucket

    def _connect(self):
        import psycopg
        return psycopg.connect(self._dsn, connect_timeout=15)

    def _existing(self):
        with self._connect() as conn:
            rows = conn.execute("SELECT object_key, etag FROM public.accordel_image_vectors WHERE catalog_id=%s AND model_id=%s", (self.catalog_id, MODEL_KEY)).fetchall()
        return dict(rows)

    async def existing(self):
        return await asyncio.to_thread(self._existing)

    def _upsert(self, entries):
        rows = [(self.catalog_id, MODEL_KEY, self.bucket, e.key, e.etag, e.content_type, vector_literal(e.embedding)) for e in entries]
        if not rows:
            return
        with self._connect() as conn, conn.cursor() as cur:
            cur.executemany("""INSERT INTO public.accordel_image_vectors
                (catalog_id, model_id, bucket, object_key, etag, content_type, embedding)
                VALUES (%s,%s,%s,%s,%s,%s,%s::vector)
                ON CONFLICT (catalog_id, model_id, object_key) DO UPDATE SET
                etag=EXCLUDED.etag, content_type=EXCLUDED.content_type,
                embedding=EXCLUDED.embedding, updated_at=now()""", rows)

    async def upsert(self, entries):
        await asyncio.to_thread(self._upsert, entries)

    def _delete(self, keys):
        if keys:
            with self._connect() as conn:
                conn.execute("DELETE FROM public.accordel_image_vectors WHERE catalog_id=%s AND model_id=%s AND object_key=ANY(%s::text[])", (self.catalog_id, MODEL_KEY, list(keys)))

    async def delete(self, keys):
        await asyncio.to_thread(self._delete, keys)

    def _search(self, embedding, exclude, limit):
        vector = vector_literal(embedding)
        with self._connect() as conn:
            return conn.execute("""SELECT object_key, content_type, 1 - (embedding <=> %s::vector) AS similarity
                FROM public.accordel_image_vectors WHERE catalog_id=%s AND model_id=%s
                AND NOT (object_key=ANY(%s::text[]))
                ORDER BY embedding <=> %s::vector, object_key LIMIT %s""",
                (vector, self.catalog_id, MODEL_KEY, sorted(exclude), vector, limit)).fetchall()

    async def search(self, embedding, exclude, limit):
        return await asyncio.to_thread(self._search, embedding, exclude, limit)
