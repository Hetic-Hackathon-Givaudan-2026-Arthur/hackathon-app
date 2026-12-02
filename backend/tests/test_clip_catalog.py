import asyncio
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from domain.analysis.entities import VisualQuery, AnalysisResult, VisualTask
from infrastructure.image_catalog import S3ImageCatalog, catalog_id
from infrastructure.pgvector_image_repository import PgVectorImageRepository, vector_literal, AssetVector
from infrastructure.clip_embeddings import DIMENSION, SiglipEmbedder
from pipelines.visual.service import VisualPipelineService
from pipelines.visual.rag import PassthroughRAGRetriever


class Store:
    def __init__(self):
        self.objects = {"a.jpg": ("a1", b"flower"), "b.jpg": ("b1", b"wood"), "old.json": ("j1", b"{}")}
        self.downloaded = []
        self.scans = 0

    async def list_objects(self, bucket, prefix):
        self.scans += 1
        return [{"Key": k, "ETag": v[0]} for k,v in self.objects.items() if k.startswith(prefix)]

    async def get_bytes(self, bucket, key):
        self.downloaded.append(key)
        return self.objects[key][1]


class Repo:
    def __init__(self):
        self.entries = {}
        self.commits = []

    async def existing(self):
        return {k: v.etag for k,v in self.entries.items()}

    async def delete(self, keys):
        for k in keys:
            self.entries.pop(k, None)

    async def upsert(self, entries):
        self.entries.update({e.key: e for e in entries})
        self.commits.append([e.key for e in entries])

    async def search(self, embedding, exclude, limit):
        scored = [(k, e.content_type, sum(a*b for a,b in zip(embedding,e.embedding))) for k,e in self.entries.items() if k not in exclude]
        return sorted(scored, key=lambda x:-x[2])[:limit]


class Encoder:
    def __init__(self):
        self.batches = []
        self.texts = []

    async def embed_images(self, data):
        self.batches.append(data)
        return [None if d == b"bad" else [1.,0.] if d == b"flower" else [0.,1.] for d in data]

    async def embed_text(self, text):
        self.texts.append(text)
        return [1.,0.]


class CatalogTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.store, self.repo, self.encoder = Store(), Repo(), Encoder()
        self.catalog = S3ImageCatalog(self.store,"bucket",self.repo,self.encoder,batch_size=2)

    async def test_direct_batch_index_and_search_without_scan(self):
        result = await self.catalog.refresh_once()
        self.assertEqual(result, {"indexed_count":2,"image_count":2,"pending_count":0,"failed_count":0})
        self.assertEqual(self.encoder.batches, [[b"flower", b"wood"]])
        self.assertEqual(self.repo.commits, [["a.jpg","b.jpg"]])
        results = await self.catalog.find(VisualQuery("id", "jasmin"), [])
        self.assertEqual([r.image_id for r in results],["a.jpg","b.jpg"])
        self.assertEqual(self.store.scans, 1)
        self.assertEqual(self.encoder.texts, ["jasmin"])
        self.assertEqual(results[0].source_url,"s3://bucket/a.jpg")
        results = await self.catalog.find_fresh(VisualQuery("id", "jasmin"), [], {"a.jpg"})
        self.assertEqual([r.image_id for r in results],["b.jpg"])

    async def test_display_variants_never_indexed(self):
        self.store.objects['__accordel_optimized/v1/test.webp'] = ('v1', b'display-only')
        result = await self.catalog.refresh_once()
        self.assertEqual(result['image_count'], 2)
        self.assertNotIn('__accordel_optimized/v1/test.webp', self.store.downloaded)

    async def test_incremental_reuse_replace_and_delete(self):
        await self.catalog.refresh_once()
        self.store.downloaded.clear()
        self.store.objects["a.jpg"]=("a2",b"wood")
        del self.store.objects["b.jpg"]
        self.store.objects["c.jpg"]=("c1",b"flower")
        await self.catalog.refresh_once()
        self.assertEqual(set(self.store.downloaded),{"a.jpg","c.jpg"})
        self.assertEqual(set(self.repo.entries),{"a.jpg","c.jpg"})
        self.store.downloaded.clear()
        await self.catalog.refresh_once()
        self.assertEqual(self.store.downloaded,[])

    async def test_corrupt_image_and_resume(self):
        self.store.objects["b.jpg"]=("b1",b"bad")
        status = await self.catalog.refresh_once()
        self.assertEqual(status["indexed_count"],1)
        self.assertEqual(status["failed_count"],1)
        self.assertEqual(status["pending_count"],1)
        self.store.objects["b.jpg"]=("b2",b"wood")
        self.store.downloaded.clear()
        status = await self.catalog.refresh_once()
        self.assertEqual(status["pending_count"],0)
        self.assertEqual(self.store.downloaded,["b.jpg"])

    async def test_search_during_index_uses_committed_rows(self):
        await self.catalog.refresh_once()
        gate, entered = asyncio.Event(), asyncio.Event()
        original = self.encoder.embed_images
        async def blocked(data):
            entered.set()
            await gate.wait()
            return await original(data)
        self.encoder.embed_images = blocked
        self.store.objects["c.jpg"]=("c1",b"flower")
        task = asyncio.create_task(self.catalog.refresh_once())
        try:
            await asyncio.wait_for(entered.wait(), 1)
            result = await asyncio.wait_for(self.catalog.find(VisualQuery("id", "flower"), []), 1)
            self.assertEqual(result[0].image_id,"a.jpg")
        finally:
            gate.set()
            await task

    async def test_failed_listing_does_not_prune(self):
        await self.catalog.refresh_once()
        self.store.list_objects=AsyncMock(side_effect=RuntimeError("listing failed"))
        with self.assertRaises(RuntimeError):
            await self.catalog.refresh_once()
        self.assertEqual(len(self.repo.entries),2)

    async def test_default_bypasses_llm2(self):
        llm, search, fetch, delivery, queue = [AsyncMock() for _ in range(5)]
        search.search_fresh.return_value=[]
        with patch.dict("os.environ", {"VISUAL_USE_LLM2":"false"}):
            pipeline = VisualPipelineService(llm,PassthroughRAGRetriever(),search,fetch,delivery,AsyncMock(),queue)
        await pipeline.run(VisualTask("id",AnalysisResult("id","session","jasmin",["bois"]),"task"))
        llm.build_query.assert_not_awaited()
        self.assertEqual(search.search_fresh.await_args.args[0].query,"jasmin bois")


class RepositoryTest(unittest.TestCase):
    def test_siglip_model_is_configured_from_environment(self):
        """Ensure model identity and revision are read from environment settings."""
        with patch.dict(
            "os.environ",
            {
                "CLIP_MODEL": "org/test-siglip",
                "CLIP_MODEL_REVISION": "test-revision",
                "CLIP_DEVICE": "cpu",
            },
        ):
            encoder = SiglipEmbedder.from_env()

        self.assertEqual(encoder.model_key, "org/test-siglip@test-revision:v1-l2")

    def test_namespace_and_vector_validation(self):
        self.assertEqual(catalog_id("https://x/","a",""),catalog_id("https://x","a",""))
        self.assertNotEqual(catalog_id("https://x","a",""),catalog_id("https://x","b",""))
        self.assertNotEqual(catalog_id("https://x","a",""),catalog_id("https://x","a","p/"))
        self.assertEqual(len(vector_literal([1.]*DIMENSION)[1:-1].split(",")),DIMENSION)
        for bad in ([1.],[0.]*DIMENSION,[float("nan")]*DIMENSION):
            with self.assertRaises(ValueError):
                vector_literal(bad)

    def test_search_uses_cosine_and_scope_parameters(self):
        model_key = "org/test-siglip@test-revision:v1-l2"
        repo=PgVectorImageRepository("dsn","catalog","bucket",model_key)
        connection=MagicMock()
        connection.__enter__.return_value=connection
        connection.execute.return_value.fetchall.return_value=[("a.jpg","image/jpeg",0.8)]
        with patch.object(repo,"_connect",return_value=connection):
            result=repo._search([1.]*DIMENSION,{"quoted'key"},5)
        sql,params=connection.execute.call_args.args
        self.assertIn("<=>",sql)
        self.assertIn("ANY(%s::text[])",sql)
        self.assertEqual(params[1:4],("catalog",model_key,["quoted'key"]))
        self.assertEqual(result[0][0],"a.jpg")
