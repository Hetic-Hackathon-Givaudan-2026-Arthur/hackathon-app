import os
import logging
import time
import httpx

logger = logging.getLogger(__name__)


class OllamaClient:
    """Client HTTP async vers l'API Ollama (/api/chat)."""

    def __init__(self, base_url: str | None = None, model: str | None = None) -> None:
        """Configure the client from an explicit model or the environment."""
        self._base_url = (base_url or os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")).rstrip("/")
        self._model = model or os.environ.get("LLM1_MODEL", "").strip()
        if not self._model:
            raise RuntimeError("LLM1_MODEL must be set in .env")

    async def complete(self, messages: list[dict]) -> str:
        """Call Ollama and log provider outcome without exposing prompt content."""
        payload = {
            "model": self._model,
            "stream": False,
            "messages": messages,
            "keep_alive": os.getenv("OLLAMA_KEEP_ALIVE", "15m"),
            "options": {"temperature": 0.1, "num_predict": max(64, int(os.getenv("OLLAMA_NUM_PREDICT", "384")))},
        }
        started = time.perf_counter()
        async with httpx.AsyncClient(timeout=httpx.Timeout(float(os.getenv("OLLAMA_TIMEOUT_SECONDS", "30")), connect=5.0)) as client:
            try:
                resp = await client.post(f"{self._base_url}/api/chat", json=payload)
                resp.raise_for_status()
                data = resp.json()
            except httpx.HTTPStatusError as error:
                logger.error(
                    "ollama.request.failed model=%s status_code=%d",
                    self._model,
                    error.response.status_code,
                )
                raise
            except Exception as error:
                logger.error(
                    "ollama.request.failed model=%s error_type=%s",
                    self._model,
                    type(error).__name__,
                )
                raise
        logger.info(
            "ollama.request.completed model=%s duration_ms=%d",
            self._model,
            round((time.perf_counter() - started) * 1000),
        )
        return data["message"]["content"]
