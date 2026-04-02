"""Router: GET /api/v1/video/download/{file_id} — stream video from MiniMax to client."""

from __future__ import annotations

import logging

import httpx
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse

from services.minimax_client import minimax_client

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/video", tags=["download"])


@router.get(
    "/download/{file_id}",
    summary="Stream a completed video file from MiniMax",
    response_class=StreamingResponse,
)
async def download_video(file_id: str) -> StreamingResponse:
    try:
        download_url = await minimax_client.retrieve_file_url(file_id)
    except (ValueError, httpx.HTTPStatusError) as exc:
        logger.error("Failed to retrieve file URL for file_id=%s: %s", file_id, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not retrieve video URL: {exc}",
        )

    async def _stream_video():
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream("GET", download_url) as response:
                response.raise_for_status()
                async for chunk in response.aiter_bytes(chunk_size=8192):
                    yield chunk

    return StreamingResponse(
        _stream_video(),
        media_type="video/mp4",
        headers={
            "Content-Disposition": f'attachment; filename="{file_id}.mp4"',
            "Cache-Control": "no-cache",
        },
    )
