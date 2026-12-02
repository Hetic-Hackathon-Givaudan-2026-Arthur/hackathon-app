"""Incremental indexing: python -m scripts.index_images --env-file .env"""
import argparse
import asyncio
import json
import logging
from dotenv import load_dotenv
from infrastructure.image_catalog import S3ImageCatalog


async def main():
    parser = argparse.ArgumentParser(description="Index S3 images directly into Neon with SigLIP2")
    parser.add_argument("--env-file", default=".env")
    args = parser.parse_args()
    load_dotenv(args.env_file, override=False)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    catalog = S3ImageCatalog.from_env()
    try:
        status = await catalog.refresh_once()
    finally:
        await catalog.close()
    print(json.dumps(status, indent=2))
    return 0 if status["indexed_count"] and not status["pending_count"] else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
