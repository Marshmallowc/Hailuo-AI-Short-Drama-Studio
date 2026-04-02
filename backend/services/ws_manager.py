"""WebSocket connection registry and broadcast utilities."""

from __future__ import annotations

import asyncio
import json
import logging
from collections import defaultdict

from typing import TYPE_CHECKING
from fastapi import WebSocket

if TYPE_CHECKING:
    from db.models import VideoTask

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active WebSocket connections keyed by project_id.

    Thread-safety note: FastAPI uses a single async event loop so asyncio
    is sufficient here without locks.
    """

    def __init__(self) -> None:
        self._connections: dict[str, list[WebSocket]] = defaultdict(list)

    async def connect(self, project_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[project_id].append(websocket)
        logger.info("WS connected: project=%s total=%d", project_id, len(self._connections[project_id]))

    def disconnect(self, project_id: str, websocket: WebSocket) -> None:
        conns = self._connections.get(project_id, [])
        if websocket in conns:
            conns.remove(websocket)
        logger.info("WS disconnected: project=%s remaining=%d", project_id, len(conns))

    async def broadcast(self, project_id: str, payload: dict) -> None:
        """Send a JSON payload to all clients subscribed to project_id."""
        text = json.dumps(payload, default=str)  # Use default=str for datetime/enums
        dead: list[WebSocket] = []

        for ws in list(self._connections.get(project_id, [])):
            try:
                await ws.send_text(text)
            except Exception:
                dead.append(ws)

        for ws in dead:
            self.disconnect(project_id, ws)

    async def broadcast_task_update(self, task: "VideoTask") -> None:
        """Helper to broadcast a standardized shot status update."""
        from models.schema import WsEventType, WsShotUpdate, VideoTaskStatus
        
        event = WsShotUpdate(
            event=WsEventType.SHOT_STATUS_UPDATE,
            project_id=task.project_id,
            shot_id=task.shot_id,
            task_id=task.task_id,
            episode_index=task.episode_index,
            shot_index=task.shot_index,
            status=VideoTaskStatus(task.status),
            file_id=task.file_id,
        )
        await self.broadcast(task.project_id, event.model_dump())


ws_manager = ConnectionManager()
