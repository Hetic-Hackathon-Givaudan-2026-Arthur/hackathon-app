
import json
import logging
from typing import Protocol

from llm.llm2_visual.prompts import build_prompt
from llm.llm2_visual.schemas import VisualQueryOutput

logger = logging.getLogger(__name__)


class LLM2Client(Protocol):
    """Define the direct completion contract expected from the LLM provider."""

    async def complete(self, messages: list[dict[str, str]]) -> str:
        raise NotImplementedError


class LLM2Adapter:
    """Adapts a concrete LLM provider to the VisualModel port."""

    def __init__(self, client: LLM2Client) -> None:
        self._client = client

    @staticmethod
    def _parse_response(raw: str) -> VisualQueryOutput:
        """Extract and validate a JSON object from the LLM response."""

        if not isinstance(raw, str) or not raw.strip():
            raise ValueError("LLM2 returned an empty response")

        raw = raw.strip()
        decoder = json.JSONDecoder()

        for index, character in enumerate(raw):
            if character != "{":
                continue

            try:
                data, _ = decoder.raw_decode(raw[index:])

                if not isinstance(data, dict):
                    continue

                return VisualQueryOutput(**data)

            except (ValueError, TypeError):
                continue

        raise ValueError("LLM2 did not return a valid visual query")

    async def call(
        self,
        idea: str,
        details: list[str],
    ) -> VisualQueryOutput:

        messages = build_prompt(idea, details)

        messages = [
            *messages,
            {
                "role": "user",
                "content": (
                    "Return ONLY a valid JSON object matching "
                    "the following JSON schema:\n"
                    + json.dumps(
                        VisualQueryOutput.model_json_schema(),
                        ensure_ascii=False,
                    )
                    + "\nDo not include markdown, explanations "
                    "or additional text."
                ),
            },
        ]

        # Retry if the model returns an invalid response.
        for attempt in range(2):
            raw = await self._client.complete(messages)

            try:
                return self._parse_response(raw)

            except ValueError:
                logger.warning(
                    "llm2.invalid_response attempt=%d",
                    attempt + 1,
                )

                messages = [
                    *messages,
                    {
                        "role": "assistant",
                        "content": raw if isinstance(raw, str) else "",
                    },
                    {
                        "role": "user",
                        "content": (
                            "Your response was invalid. "
                            "Return only a valid JSON object "
                            "matching the requested schema."
                        ),
                    },
                ]

        # Fallback: preserve visual search even if LLM2 fails.
        fallback_query = ", ".join(
            part.strip()
            for part in [idea, *details]
            if part and part.strip()
        )

        if not fallback_query:
            raise ValueError("Cannot build an empty visual query")

        logger.warning("llm2.using_fallback_query")

        return VisualQueryOutput(query=fallback_query)
