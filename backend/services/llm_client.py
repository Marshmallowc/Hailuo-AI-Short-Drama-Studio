"""Thin async wrapper around an OpenAI-compatible LLM API."""

from __future__ import annotations

import json
import logging

import httpx

from config import settings

logger = logging.getLogger(__name__)


class LLMClient:
    """Stateless async client for any OpenAI-compatible chat completion API."""

    def __init__(self) -> None:
        self._base_url = settings.llm_api_base.rstrip("/")
        self._headers = {
            "Authorization": f"Bearer {settings.llm_api_key}",
            "Content-Type": "application/json",
        }

    async def chat_completion_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.7,
        max_tokens: int = 4096,
    ) -> dict:
        """Call the LLM and parse the response as JSON.

        The system prompt must instruct the model to ONLY return valid JSON.
        Raises ValueError if the response cannot be parsed.
        """
        payload = {
            "model": settings.llm_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
        }

        async with httpx.AsyncClient(timeout=300.0) as client:
            response = await client.post(
                f"{self._base_url}/chat/completions",
                headers=self._headers,
                json=payload,
            )
            response.raise_for_status()

        data = response.json()
        content: str = data["choices"][0]["message"]["content"]

        try:
            return json.loads(content)
        except json.JSONDecodeError as exc:
            logger.error("LLM returned non-JSON content: %s", content[:500])
            raise ValueError(f"LLM response is not valid JSON: {exc}") from exc

    async def chat_completion_stream(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.7,
        max_tokens: int = 4096,
    ):
        """Yield text chunks from the LLM in real-time."""
        payload = {
            "model": settings.llm_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }

        async with httpx.AsyncClient(timeout=300.0) as client:
            async with client.stream(
                "POST",
                f"{self._base_url}/chat/completions",
                headers=self._headers,
                json=payload,
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if line:
                        logger.info("Raw SSE Line: %s", line)
                    
                    if not line or not line.startswith("data: "):
                        continue
                    
                    data_str = line[6:]  # strip 'data: '
                    if data_str == "[DONE]":
                        break
                    
                    try:
                        chunk_data = json.loads(data_str)
                        delta = chunk_data["choices"][0].get("delta", {})
                        if "content" in delta:
                            content = delta["content"]
                            logger.info("LLM Stream Chunk: %s", content)
                            yield content
                    except (json.JSONDecodeError, KeyError, IndexError) as exc:
                        logger.warning("Failed to parse LLM stream chunk: %s", exc)
                        continue


llm_client = LLMClient()
