"""Generate immutable WebP copies in the configured Neon S3 bucket. Never delete originals.
Run from backend: python -m scripts.optimize_images --env-file .env --apply
Default: dry-run. No PostgreSQL, Ollama or SigLIP calls.
"""
import argparse
import asyncio
import logging
import os
from pathlib import Path
from dotenv import load_dotenv
from infrastructure.image_variants import encode_webp, is_original, variant_key, VARIANT_PREFIX
from infrastructure.s3_storage import S3ObjectStore

logger = logging.getLogger(__name__)


async def optimize(store, bucket, prefix='', *, apply=False, workers=4, limit=None):
    objects = await store.list_objects(bucket, prefix)
    originals = [o for o in objects if is_original(o.get('Key', ''))]
    variants = objects if not prefix else await store.list_objects(bucket, VARIANT_PREFIX)
    known = {o['Key'] for o in variants if o.get('Size', 1) > 0 and o['Key'].startswith(VARIANT_PREFIX)}
    pending = [o for o in originals if variant_key(o['Key'], o.get('ETag', '')) not in known]
    already = len(originals) - len(pending)
    if limit is not None:
        pending = pending[:limit]
    logger.info('optimize.plan originals=%d already=%d selected=%d apply=%s', len(originals), already, len(pending), apply)
    counters = {'originals': len(originals), 'already': already, 'converted': 0, 'failed': 0, 'bytes_before': 0, 'bytes_after': 0}
    if not apply:
        return counters
    semaphore = asyncio.Semaphore(workers)

    async def one(obj):
        async with semaphore:
            key, etag = obj['Key'], obj.get('ETag', '')
            try:
                data, current_etag = await store.get_bytes_with_etag(bucket, key)
                if etag and etag.strip('"') != current_etag.strip('"'):
                    raise ValueError('Original changed during conversion; rerun the script')
                webp = await asyncio.to_thread(encode_webp, data)
                await store.put_bytes(bucket, variant_key(key, etag), webp, 'image/webp')
                counters['converted'] += 1
                counters['bytes_before'] += len(data)
                counters['bytes_after'] += len(webp)
                logger.info('optimize.image %d/%d before=%d after=%d key=%s', counters['converted']+counters['failed'], len(pending), len(data), len(webp), key)
            except Exception:
                counters['failed'] += 1
                logger.exception('optimize.failed key=%s', key)
    # Bound task creation as well as network/CPU concurrency.
    for offset in range(0, len(pending), workers * 4):
        await asyncio.gather(*(one(obj) for obj in pending[offset:offset+workers*4]))
    return counters


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file', default='.env')
    parser.add_argument('--apply', action='store_true', help='Actually upload variants; without this flag only list.')
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--limit', type=int, help='Convert only N missing variants for a first test.')
    args = parser.parse_args()
    if not Path(args.env_file).is_file():
        parser.error('env file not found')
    if args.limit is not None and args.limit < 1:
        parser.error('--limit must be positive')
    load_dotenv(args.env_file, override=False)
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    bucket = os.environ.get('ASSETS_BUCKET')
    if not bucket:
        parser.error('ASSETS_BUCKET missing')
    print(f'Bucket: {bucket}; prefix: {os.getenv("ASSETS_PREFIX", "")!r}; destination: {VARIANT_PREFIX}', flush=True)
    result = await optimize(S3ObjectStore.from_env(), bucket, os.getenv('ASSETS_PREFIX', ''), apply=args.apply, workers=max(1, min(12, args.workers)), limit=args.limit)
    print('optimize.completed', result, flush=True)
    return int(bool(result['failed']))


if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
