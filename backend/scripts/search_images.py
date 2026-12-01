"""Smoke-test the real search without starting Ollama or the frontend."""
import argparse
import asyncio
import logging
from dotenv import load_dotenv
from domain.analysis.entities import VisualQuery
from infrastructure.image_catalog import S3ImageCatalog

logger = logging.getLogger(__name__)


async def main():
    """Run one visual catalog search and print the matched image identifiers."""
    parser = argparse.ArgumentParser()
    parser.add_argument("query")
    parser.add_argument("--env-file", default=".env")
    args = parser.parse_args()
    load_dotenv(args.env_file, override=False)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logger.info("visual.search.command.started")
    catalog = S3ImageCatalog.from_env()
    results = await catalog.find(VisualQuery("smoke-test", args.query), [])
    for i, item in enumerate(results, 1):
        print(f"{i}. {item.image_id}")
    logger.info("visual.search.command.completed result_count=%d", len(results))
    return 0 if results else 1

if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
