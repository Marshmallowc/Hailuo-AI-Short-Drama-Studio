"""Router: WebSocket /ws/progress/{project_id} — real-time shot status updates."""

from __future__ import annotations

import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from services.ws_manager import ws_manager

logger = logging.getLogger(__name__)

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/progress/{project_id}")
async def progress_websocket(
    project_id: str,
    websocket: WebSocket,
) -> None:
    """WebSocket endpoint. Clients connect here to receive real-time shot updates.

    The connection is kept alive until the client disconnects.
    No client-to-server messages are expected; this is a server-push channel.
    """
    await ws_manager.connect(project_id, websocket)
    try:
        while True:
            # Keep the connection alive; we only push from the server side.
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(project_id, websocket)
        logger.info("WS client disconnected from project %s", project_id)
