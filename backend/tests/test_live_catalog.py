import unittest
from unittest.mock import AsyncMock, patch

from domain.analysis.entities import AnalysisResult, ImageRef, ImageRequest, VisualQuery, VisualTask
from pipelines.visual.service import VisualPipelineService
from pipelines.visual.rag import PassthroughRAGRetriever


class PipelineTest(unittest.IsolatedAsyncioTestCase):
    async def test_streams_and_skips_failed_or_repeated_images(self):
        trace = []
        model, search, fetch, delivery, queue = (AsyncMock() for _ in range(5))
        model.build_query.return_value = VisualQuery("a", "flower")
        search.search_fresh.return_value = [ImageRequest(k, "s3://bucket/"+k, "image/jpeg") for k in ["bad", "one", "two"]]
        async def get(request):
            trace.append("fetch:"+request.image_id)
            if request.image_id == "bad":
                raise ValueError("broken")
            return ImageRef(request.image_id, "image/jpeg", 1, b"x")
        async def send(result):
            trace.append("send:"+ (result.images[0].image_id if result.images else "empty"))
        fetch.fetch.side_effect = get
        delivery.send_visual.side_effect = send
        with patch.dict("os.environ", {"ASSETS_IMAGES_PER_BATCH":"2"}):
            pipeline = VisualPipelineService(model, PassthroughRAGRetriever(), search, fetch, delivery, AsyncMock(), queue)
        task = VisualTask("a", AnalysisResult("a", "session", "flower"), "task")
        await pipeline.run(task)
        self.assertEqual(trace, ["fetch:bad", "fetch:one", "send:one", "fetch:two", "send:two"])
        queue.ack.assert_awaited_once_with("task")
        trace.clear()
        await pipeline.run(task)
        self.assertEqual(trace, ["fetch:bad", "send:empty"])
