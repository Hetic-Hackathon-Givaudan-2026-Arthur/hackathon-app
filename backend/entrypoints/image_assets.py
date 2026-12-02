"""Signed temporary display URLs, no public bucket or browser S3 credentials."""
import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from functools import lru_cache

from fastapi import APIRouter, HTTPException, Response
from botocore.exceptions import ClientError
from infrastructure.image_variants import VariantService, is_original, is_missing
from infrastructure.s3_storage import S3ObjectStore

router = APIRouter()
logger = logging.getLogger(__name__)
# Optional persistent secret. Random per process by default; single replica/worker.
_SECRET = os.getenv('ASSETS_URL_SECRET', '').encode() or secrets.token_bytes(32)


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip('=')


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + '=' * (-len(text) % 4))


def image_path(bucket: str, key: str, etag: str = '') -> str:
    # Stable within a UTC day; valid for 24 to 48 hours.
    expiry = (int(time.time()) // 86400 + 2) * 86400
    payload = _b64(json.dumps([bucket, key, etag, expiry], ensure_ascii=False, separators=(',', ':')).encode())
    signature = _b64(hmac.digest(_SECRET, payload.encode(), 'sha256'))
    return f'/api/images/{payload}.{signature}'


def verify_token(token: str) -> tuple[str, str, str]:
    try:
        if len(token) > 8192:
            raise ValueError()
        payload, signature = token.split('.')
        if not hmac.compare_digest(_b64(hmac.digest(_SECRET, payload.encode(), 'sha256')), signature):
            raise ValueError()
        bucket, key, etag, expires = json.loads(_unb64(payload))
        if (not all(isinstance(s, str) for s in (bucket, key, etag))
            or not isinstance(expires, int) or expires <= time.time()
            or bucket != os.getenv('ASSETS_BUCKET') or not is_original(key)
            or not key.startswith(os.getenv('ASSETS_PREFIX', ''))):
            raise ValueError()
        return bucket, key, etag
    except (ValueError, TypeError, UnicodeError, OverflowError):
        raise HTTPException(403, 'Lien image invalide ou expiré') from None


@lru_cache(maxsize=1)
def _service(bucket: str):
    return VariantService(S3ObjectStore.from_env(), bucket)


@router.get('/api/images/{token}', include_in_schema=False)
async def display_image(token: str):
    bucket, key, etag = verify_token(token)
    try:
        data = await _service(bucket).get(key, etag)
    except ClientError as error:
        logger.warning('visual.variant.read_failed')
        raise HTTPException(404 if is_missing(error) else 502, 'Image indisponible') from None
    except Exception:
        logger.exception('visual.variant.failed')
        raise HTTPException(502, 'Image indisponible') from None
    return Response(data, media_type='image/webp', headers={
        'Access-Control-Allow-Origin': '*',  # capability URL: palette canvas + HTML export on Netlify
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
    })
