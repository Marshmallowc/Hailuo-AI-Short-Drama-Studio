"""Video simulator: mocks the MiniMax callback for development testing."""

import asyncio
import logging
import random
from typing import Optional

from db import crud
from db.database import get_session
from models.schema import VideoTaskStatus
from services.ws_manager import ws_manager

logger = logging.getLogger(__name__)

async def simulate_video_generation(
    task_id: str,
    project_id: str,
    shot_id: str,
    delay: Optional[int] = None
):
    """
    Background task that waits for a simulated generation time 
    and then updates the database and broadcasts via WebSocket.
    """
    if delay is None:
        delay = random.randint(10, 25)
    
    # 0. Initial small delay to avoid DB lock contention during batch start
    await asyncio.sleep(random.uniform(0.1, 2.0))
    
    logger.info(f"[MOCK] Simulating video generation for task {task_id} (delay: {delay}s)")
    
    # 1. Simulate "Processing" state immediately
    async with get_session() as db:
        await crud.update_task_status(db, task_id=task_id, status=VideoTaskStatus.PROCESSING)
        
        # Broadcast via WS
        task_info = await crud.get_task_by_minimax_id(db, task_id)
        if task_info:
            await ws_manager.broadcast_task_update(task_info)
            
    # 2. Wait
    await asyncio.sleep(delay)
    
    # 3. Simulate "Success"
    async with get_session() as db:
        mock_file_id = f"mock_file_{task_id.split('_')[-1]}"
        await crud.update_task_status(
            db, 
            task_id=task_id, 
            status=VideoTaskStatus.SUCCESS,
            file_id=mock_file_id
        )
        
        # Broadcast via WS
        task_info = await crud.get_task_by_minimax_id(db, task_id)
        if task_info:
            await ws_manager.broadcast_task_update(task_info)
            
    logger.info(f"[MOCK] Video generation complete for task {task_id}")
