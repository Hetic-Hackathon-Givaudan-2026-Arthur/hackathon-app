"""Direct multilingual image/text embeddings; no caption generation."""
import asyncio
import io
import logging
import os
import threading

logger = logging.getLogger(__name__)
DIMENSION = 768


class SiglipEmbedder:
    def __init__(
        self, model_id: str, revision: str, device: str = "auto"
    ) -> None:
        """Store the selected model and runtime device."""
        self._model_id = model_id
        self._revision = revision
        self._requested_device = device
        self._lock = threading.Lock()
        self._model = None

    @classmethod
    def from_env(cls):
        """Build the image encoder from the model choices in the environment."""
        model_id = os.getenv("CLIP_MODEL", "").strip()
        revision = os.getenv("CLIP_MODEL_REVISION", "").strip()
        if not model_id or not revision:
            raise RuntimeError("CLIP_MODEL and CLIP_MODEL_REVISION must be set in .env")
        return cls(model_id, revision, os.getenv("CLIP_DEVICE", "auto"))

    @property
    def model_key(self) -> str:
        """Identify the exact model and preprocessing used for stored vectors."""
        return f"{self._model_id}@{self._revision}:v1-l2"

    def _load(self):
        """Load the selected Hugging Face model once on the chosen device."""
        if self._model is not None:
            return
        import torch
        from transformers import AutoModel, AutoProcessor

        device = self._requested_device
        if device == "auto":
            device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
        logger.info("visual.encoder.loading model=%s device=%s", self._model_id, device)
        processor = AutoProcessor.from_pretrained(
            self._model_id, revision=self._revision, use_fast=False
        )
        model = AutoModel.from_pretrained(
            self._model_id, revision=self._revision, use_safetensors=True
        ).eval().to(device)
        self._torch, self._device, self._processor = torch, device, processor
        self._model = model
        logger.info("visual.encoder.ready model=%s device=%s", self._model_id, device)

    def _vectors(self, features):
        # Transformers 4.x returns tensors; tolerate the newer pooled output API.
        if not self._torch.is_tensor(features):
            features = features.pooler_output
        if features.ndim != 2 or features.shape[1] != DIMENSION:
            raise ValueError("Unexpected SigLIP vector dimension")
        features = features.float()
        if not self._torch.isfinite(features).all() or (features.norm(dim=-1) == 0).any():
            raise ValueError("Invalid SigLIP embedding")
        return self._torch.nn.functional.normalize(features, dim=-1).cpu().tolist()

    def _image_batch(self, images: list[bytes]):
        """Decode and embed a batch while reporting only counts, not image data."""
        from PIL import Image, ImageOps
        decoded, positions = [], []
        result = [None] * len(images)
        for i, raw in enumerate(images):
            try:
                with Image.open(io.BytesIO(raw)) as image:
                    decoded.append(ImageOps.exif_transpose(image).convert("RGB"))
                    positions.append(i)
            except Exception:
                logger.warning("visual.encoder.invalid_image batch_position=%d", i)
        if not decoded:
            return result
        with self._lock:
            self._load()
            inputs = self._processor(images=decoded, return_tensors="pt")
            inputs = {k: v.to(self._device) for k, v in inputs.items()}
            with self._torch.inference_mode():
                vectors = self._vectors(self._model.get_image_features(**inputs))
        for i, vector in zip(positions, vectors, strict=True):
            result[i] = vector
        logger.info(
            "visual.encoder.images_embedded input_count=%d valid_count=%d",
            len(images),
            len(decoded),
        )
        return result

    async def embed_images(self, images: list[bytes]):
        """Run image embedding off the event loop."""
        return await asyncio.to_thread(self._image_batch, images)

    def _text(self, text: str):
        """Generate one normalized text embedding without logging its contents."""
        with self._lock:
            self._load()
            inputs = self._processor(text=[text.lower()], padding="max_length", max_length=64,
                                     truncation=True, return_tensors="pt")
            inputs = {k: v.to(self._device) for k, v in inputs.items()}
            with self._torch.inference_mode():
                return self._vectors(self._model.get_text_features(**inputs))[0]

    async def embed_text(self, text: str):
        """Run text embedding off the event loop."""
        return await asyncio.to_thread(self._text, text)
