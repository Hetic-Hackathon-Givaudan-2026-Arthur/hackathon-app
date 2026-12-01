-- Run in the Neon database targeted by DATABASE_URL. Non-destructive.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS public.accordel_image_vectors (
    catalog_id text NOT NULL,
    model_id text NOT NULL,
    bucket text NOT NULL,
    object_key text NOT NULL,
    etag text NOT NULL,
    content_type text NOT NULL,
    embedding vector(768) NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (catalog_id, model_id, object_key)
);
-- Exact cosine search is sufficient for the current ~674 images.
-- Consider HNSW only after benchmarking larger catalogs.
