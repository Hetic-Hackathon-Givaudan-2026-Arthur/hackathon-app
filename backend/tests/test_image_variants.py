import io
import os
import unittest
from unittest.mock import patch, AsyncMock
from PIL import Image
from botocore.exceptions import ClientError
from fastapi import FastAPI
from fastapi.testclient import TestClient
from domain.analysis.entities import ImageRequest, VisualResult
from infrastructure.image_variants import encode_webp, variant_key, is_original, VariantService
from infrastructure.s3_image_fetcher import S3ImageFetcher
from infrastructure.outbox import OutboxDelivery
from entrypoints.image_assets import image_path, router
from scripts.optimize_images import optimize


def sample():
    out = io.BytesIO()
    Image.new('RGB', (2400, 1600), '#c1ab89').save(out, 'JPEG', quality=95)
    return out.getvalue()


class Store:
    def __init__(self):
        self.objects = {'photos/été.jpg': ('etag-1', sample()), 'readme.txt': ('etag-2', b'other')}
        self.writes = []
        self.reads = []

    async def list_objects(self, bucket, prefix):
        return [{'Key': k, 'ETag': v[0], 'Size': len(v[1])} for k, v in self.objects.items() if k.startswith(prefix)]

    async def get_bytes_with_etag(self, bucket, key):
        self.reads.append(key)
        if key not in self.objects:
            raise ClientError({'Error': {'Code': 'NoSuchKey'}}, 'GetObject')
        etag, data = self.objects[key]
        return data, etag

    async def get_bytes(self, bucket, key):
        return (await self.get_bytes_with_etag(bucket, key))[0]

    async def put_bytes(self, bucket, key, data, content_type):
        self.writes.append((key, content_type))
        self.objects[key] = ('variant-etag', data)


class VariantTest(unittest.IsolatedAsyncioTestCase):
    def test_compression_and_versioning(self):
        original = sample()
        encoded = encode_webp(original)
        with Image.open(io.BytesIO(encoded)) as image:
            self.assertEqual(image.format, 'WEBP')
            self.assertEqual(image.size, (1200, 800))
            self.assertFalse(image.getexif())
        self.assertLess(len(encoded), len(original))
        key = variant_key('photos/été.jpg', 'etag-1')
        self.assertEqual(key, variant_key('photos/été.jpg', '"etag-1"'))
        self.assertNotEqual(key, variant_key('photos/été.jpg', 'etag-2'))
        self.assertFalse(is_original(key))

    async def test_script_dry_run_resume_and_original_unchanged(self):
        store = Store()
        before = store.objects.copy()
        plan = await optimize(store, 'unsplash')
        self.assertEqual(plan['originals'], 1)
        self.assertFalse(store.writes)
        self.assertFalse(store.reads)
        result = await optimize(store, 'unsplash', 'photos/', apply=True)
        self.assertEqual(result['converted'], 1)
        self.assertEqual(result['failed'], 0)
        self.assertTrue(all(store.objects[k] == v for k, v in before.items()))
        result = await optimize(store, 'unsplash', apply=True)
        self.assertEqual(result['already'], 1)
        self.assertEqual(result['converted'], 0)
        self.assertEqual(len(store.writes), 1)

    async def test_on_demand_and_memory_cache(self):
        store = Store()
        service = VariantService(store, 'unsplash')
        data = await service.get('photos/été.jpg', 'etag-1')
        reads = list(store.reads)
        self.assertEqual(await service.get('photos/été.jpg', 'etag-1'), data)
        self.assertEqual(store.reads, reads)
        self.assertEqual(len(store.writes), 1)
        with self.assertRaises(ValueError):
            await service.get('photos/été.jpg', 'older-etag')

    async def test_url_delivery_has_no_binary_frame_or_download(self):
        store = Store()
        image = await S3ImageFetcher(store).fetch(ImageRequest('a', 's3://unsplash/photos/été.jpg', 'image/jpeg', 'etag-1'))
        self.assertTrue(image.image_url.startswith('/api/images/'))
        self.assertFalse(image.data)
        self.assertFalse(store.reads)
        outbox, ws = AsyncMock(), AsyncMock()
        await OutboxDelivery(outbox, ws).send_visual(VisualResult('a', 's', [image]))
        sent = ws.send.await_args.args[1]['analysis']['images'][0]
        self.assertEqual(sent['image_url'], image.image_url)
        self.assertEqual(sent['byte_length'], 0)
        ws.send_bytes.assert_not_awaited()


class AssetEndpointTest(unittest.TestCase):
    def test_signed_webp_cors_and_invalid_signature(self):
        app = FastAPI()
        app.include_router(router)
        store = Store()
        service = VariantService(store, 'unsplash')
        with patch.dict(os.environ, {'ASSETS_BUCKET': 'unsplash', 'ASSETS_PREFIX': ''}), patch('entrypoints.image_assets._service', return_value=service), TestClient(app) as client:
            path = image_path('unsplash', 'photos/été.jpg', 'etag-1')
            result = client.get(path, headers={'Origin': 'https://accordel.netlify.app'})
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.headers['Content-Type'], 'image/webp')
            self.assertEqual(result.headers['Access-Control-Allow-Origin'], '*')
            self.assertIn('max-age', result.headers['Cache-Control'])
            self.assertEqual(result.content[8:12], b'WEBP')
            self.assertEqual(client.get(path + 'x').status_code, 403)
            self.assertEqual(client.get(image_path('another-bucket', 'photos/été.jpg', 'etag-1')).status_code, 403)
            self.assertEqual(client.get(image_path('unsplash', 'readme.txt')).status_code, 403)
            with patch('entrypoints.image_assets.time.time', return_value=0):
                expired = image_path('unsplash', 'photos/été.jpg', 'etag-1')
            self.assertEqual(client.get(expired).status_code, 403)
