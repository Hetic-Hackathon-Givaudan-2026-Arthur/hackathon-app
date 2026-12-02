"""Display-only WebP variants; original keys and embeddings remain untouched."""
import asyncio
import hashlib
import io
import os
import warnings
from collections import OrderedDict

from PIL import Image, ImageOps
from botocore.exceptions import ClientError

VARIANT_PREFIX = '__accordel_optimized/v1/'
ORIGINAL_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.gif'}
MAX_EDGE = 1200
TARGET_BYTES = 250_000


def is_original(key: str) -> bool:
    return not key.startswith('__accordel_optimized/') and os.path.splitext(key.lower())[1] in ORIGINAL_EXTENSIONS


def variant_key(key: str, etag: str) -> str:
    # Versioned by original identity and ETag, not by filename extension.
    digest = hashlib.sha256((key + '\0' + etag.strip('"')).encode()).hexdigest()
    return f'{VARIANT_PREFIX}{digest[:2]}/{digest}.webp'


def encode_webp(data: bytes) -> bytes:
    with warnings.catch_warnings():
        warnings.simplefilter('error', Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data)) as original:
            # Animated originals are represented by their first frame in the moodboard.
            image = ImageOps.exif_transpose(original)
            image.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)
            image = image.convert('RGBA' if 'A' in image.getbands() or 'transparency' in image.info else 'RGB')
            # Fresh image avoids carrying EXIF/GPS metadata forward.
            image.info.clear()
            for edge, quality in [(1200, 80), (1200, 72), (960, 72), (720, 68)]:
                image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
                out = io.BytesIO()
                image.save(out, format='WEBP', quality=quality, method=4)
                result = out.getvalue()
                if len(result) <= TARGET_BYTES:
                    return result
            return result


def is_missing(error: ClientError) -> bool:
    return str(error.response.get('Error', {}).get('Code')) in {'NoSuchKey', 'NotFound', '404'} or error.response.get('ResponseMetadata', {}).get('HTTPStatusCode') == 404


class VariantService:
    """Small bounded memory cache and striped locks prevent duplicate live conversion."""
    def __init__(self, store, bucket: str):
        self.store, self.bucket = store, bucket
        self.cache: OrderedDict[str, bytes] = OrderedDict()
        self.cache_bytes = 0
        self.locks = [asyncio.Lock() for _ in range(16)]
        self.conversions = asyncio.Semaphore(2)

    async def get(self, key: str, etag: str) -> bytes:
        name = variant_key(key, etag)
        async with self.locks[int(hashlib.sha256(name.encode()).hexdigest()[:4], 16) % len(self.locks)]:
            if name in self.cache:
                self.cache.move_to_end(name)
                return self.cache[name]
            try:
                data = await self.store.get_bytes(self.bucket, name)
            except ClientError as error:
                if not is_missing(error):
                    raise
                original, actual_etag = await self.store.get_bytes_with_etag(self.bucket, key)
                if etag and actual_etag.strip('"') != etag.strip('"'):
                    raise ValueError('Original changed: refresh the original catalog')
                async with self.conversions:
                    data = await asyncio.to_thread(encode_webp, original)
                # Display still works if the bucket is readable but not writable.
                try:
                    await self.store.put_bytes(self.bucket, name, data, 'image/webp')
                except ClientError:
                    import logging
                    logging.getLogger(__name__).warning('visual.variant.write_failed')
            if not data or data[:4] != b'RIFF' or data[8:12] != b'WEBP':
                raise ValueError('Invalid WebP variant')
            if len(data) <= 16 * 1024 * 1024:
                self.cache[name] = data
                self.cache_bytes += len(data)
                while self.cache_bytes > 16 * 1024 * 1024 or len(self.cache) > 128:
                    _, removed = self.cache.popitem(last=False)
                    self.cache_bytes -= len(removed)
            return data
