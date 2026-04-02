"""Router: POST /api/v1/callback/minimax — receives MiniMax webhook callbacks."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from db.database import get_db
from models.schema import MiniMaxCallbackRequest, MiniMaxCallbackResponse
from services.task_manager import handle_task_status_update

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/callback", tags=["callback"])


@router.post(
    "/minimax",
    response_model=MiniMaxCallbackResponse,
    summary="MiniMax webhook callback endpoint",
)
async def minimax_callback(
    body: MiniMaxCallbackRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> MiniMaxCallbackResponse:
    # --- Challenge handshake (URL verification sent by MiniMax) ---
    if body.challenge is not None:
        logger.info("MiniMax challenge verification received")
        return MiniMaxCallbackResponse(challenge=body.challenge)

    # --- Task status update ---
    if body.task_id and body.status:
        logger.info(
            "MiniMax callback: task_id=%s status=%s file_id=%s",
            body.task_id,
            body.status,
            body.file_id,
        )
        await handle_task_status_update(
            db,
            task_id=body.task_id,
            raw_status=body.status,
            file_id=body.file_id,
        )
    else:
        logger.warning(
            "Received callback with no challenge and no task_id/status — ignoring. "
            "Body: %s",
            body.model_dump(),
        )

    return MiniMaxCallbackResponse(status="ok")
