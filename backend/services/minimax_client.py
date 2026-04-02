"""MiniMax Hailuo API client — video task submission and file retrieval."""

from __future__ import annotations

import logging

import httpx

from config import settings

logger = logging.getLogger(__name__)

_SUBMIT_ENDPOINT = "/video_generation"
_FILE_ENDPOINT = "/files/retrieve"


class MiniMaxAPIError(Exception):
    """Raised when MiniMax returns a non-zero status code."""

    def __init__(self, status_code: int, msg: str) -> None:
        super().__init__(f"MiniMax API error {status_code}: {msg}")
        self.status_code = status_code
        self.msg = msg


class MiniMaxClient:
    """Async client for the MiniMax Hailuo video generation API."""

    def __init__(self) -> None:
        self._base_url = settings.minimax_api_base.rstrip("/")
        self._headers = {
            "Authorization": f"Bearer {settings.minimax_api_key}",
            "Content-Type": "application/json",
        }

    async def submit_video_task(
        self,
        *,
        prompt: str,
        duration: int = 6,
        resolution: str = "1080P",
        subject_reference: list[dict] | None = None,
        callback_url: str | None = None,
    ) -> str:
        """Submit a text-to-video task. Supports optional subject reference (S2V)."""
        payload: dict = {
            "model": settings.minimax_model,
            "prompt": prompt,
            "duration": duration,
            "resolution": resolution,
            "prompt_optimizer": True,
        }

        # If subject reference is provided, override model and add parameter
        if subject_reference:
            payload["model"] = "S2V-01"
            payload["subject_reference"] = subject_reference

        if callback_url:
            payload["callback_url"] = callback_url

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{self._base_url}{_SUBMIT_ENDPOINT}",
                headers=self._headers,
                json=payload,
            )
            response.raise_for_status()

        data = response.json()
        base_resp = data.get("base_resp", {})
        if base_resp.get("status_code", 0) != 0:
            raise MiniMaxAPIError(
                base_resp.get("status_code", -1),
                base_resp.get("status_msg", "Unknown error"),
            )

        task_id: str = data["task_id"]
        logger.info("Submitted shot to MiniMax, task_id=%s", task_id)
        return task_id

    async def query_video_task(self, task_id: str) -> dict:
        """Query the status of a video generation task."""
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                f"{self._base_url}/query/video_generation",
                headers=self._headers,
                params={"task_id": task_id},
            )
            response.raise_for_status()

        data = response.json()
        base_resp = data.get("base_resp", {})
        if base_resp.get("status_code", 0) != 0:
            raise MiniMaxAPIError(
                base_resp.get("status_code", -1),
                base_resp.get("status_msg", "Unknown error"),
            )
        return data

    async def retrieve_file_url(self, file_id: str) -> str:
        """Retrieve the download URL for a completed video file."""
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                f"{self._base_url}{_FILE_ENDPOINT}",
                headers=self._headers,
                params={"file_id": file_id},
            )
            response.raise_for_status()

        data = response.json()
        file_info = data.get("file", {})
        download_url: str = file_info.get("download_url", "")
        if not download_url:
            raise ValueError(f"No download_url in file retrieve response for {file_id}")
        return download_url


minimax_client = MiniMaxClient()
