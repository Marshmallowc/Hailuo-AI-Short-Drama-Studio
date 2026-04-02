"""Task state machine and deduplication logic for MiniMax webhook callbacks."""

from __future__ import annotations

import logging

from sqlalchemy.ext.asyncio import AsyncSession

from db import crud
from db.models import VideoTask
from models.schema import VideoTaskStatus, WsEventType, WsShotUpdate
from services.ws_manager import ws_manager

logger = logging.getLogger(__name__)

# Valid state transitions
_ALLOWED_TRANSITIONS: dict[VideoTaskStatus, set[VideoTaskStatus]] = {
    VideoTaskStatus.PENDING: {VideoTaskStatus.PROCESSING, VideoTaskStatus.SUCCESS, VideoTaskStatus.FAILED},
    VideoTaskStatus.PROCESSING: {VideoTaskStatus.SUCCESS, VideoTaskStatus.FAILED},
    VideoTaskStatus.SUCCESS: set(),
    VideoTaskStatus.FAILED: set(),
}

_STATUS_MAP: dict[str, VideoTaskStatus] = {
    "pending": VideoTaskStatus.PENDING,
    "preparing": VideoTaskStatus.PROCESSING,
    "queueing": VideoTaskStatus.PROCESSING,
    "processing": VideoTaskStatus.PROCESSING,
    "success": VideoTaskStatus.SUCCESS,
    "fail": VideoTaskStatus.FAILED,
    "failed": VideoTaskStatus.FAILED,
}


def _parse_status(raw: str) -> VideoTaskStatus | None:
    return _STATUS_MAP.get(raw.lower())


async def handle_task_status_update(
    db: AsyncSession,
    *,
    task_id: str,
    raw_status: str,
    file_id: str | None = None,
) -> VideoTask | None:
    """Process a status update from MiniMax.

    - Validates the transition against the state machine.
    - Persists the new status to DB.
    - Broadcasts the update to all WebSocket subscribers for the project.

    Returns the updated VideoTask, or None if the task_id is unknown.
    """
    existing = await crud.get_task_by_minimax_id(db, task_id)
    if existing is None:
        logger.warning("Received callback for unknown task_id=%s", task_id)
        return None

    new_status = _parse_status(raw_status)
    if new_status is None:
        logger.warning("Unrecognised status '%s' for task_id=%s", raw_status, task_id)
        return existing

    current_status = VideoTaskStatus(existing.status)
    allowed = _ALLOWED_TRANSITIONS.get(current_status, set())
    if new_status not in allowed:
        logger.info(
            "Ignoring duplicate/invalid transition %s -> %s for task_id=%s",
            current_status,
            new_status,
            task_id,
        )
        return existing

    updated = await crud.update_task_status(
        db,
        task_id=task_id,
        status=new_status,
        file_id=file_id,
    )
    if updated is None:
        return None

    # Broadcast to WebSocket subscribers
    event = WsShotUpdate(
        event=WsEventType.SHOT_STATUS_UPDATE,
        project_id=updated.project_id,
        shot_id=updated.shot_id,
        task_id=updated.task_id,
        episode_index=updated.episode_index,
        shot_index=updated.shot_index,
        status=new_status,
        file_id=updated.file_id,
    )
    await ws_manager.broadcast(updated.project_id, event.model_dump())

    logger.info(
        "Task %s transitioned %s -> %s (project=%s)",
        task_id,
        current_status,
        new_status,
        updated.project_id,
    )
    return updated
