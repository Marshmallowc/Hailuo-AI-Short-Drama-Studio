"""Video orchestrator — submits all shots for a project to MiniMax in parallel."""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from db import crud
from db.models import Shot
import uuid
from services.minimax_client import MiniMaxAPIError, minimax_client
from services.video_simulator import simulate_video_generation
from services.task_manager import handle_task_status_update

logger = logging.getLogger(__name__)

async def _poll_task_until_complete(task_id: str):
    """Fallback poller for environments without public callback URLs."""
    logger.info("Starting fallback poller for task_id=%s", task_id)
    
    max_retries = 30  # ~15 minutes max
    retry_count = 0
    
    while retry_count < max_retries:
        await asyncio.sleep(30)  # Poll every 30 seconds
        retry_count += 1
        
        try:
            # We need a new session for each poll to avoid keeping one open too long
            from db.database import get_session
            async with get_session() as session:
                data = await minimax_client.query_video_task(task_id)
                status = data.get("status")
                file_id = data.get("file_id")
                
                logger.debug("Polling task %s: status=%s", task_id, status)
                
                # Update DB and broadcast via Webhook-like logic
                await handle_task_status_update(
                    session,
                    task_id=task_id,
                    raw_status=status,
                    file_id=file_id
                )
                
                if status in ["Success", "Fail"]:
                    logger.info("Polling finished for task %s with status %s", task_id, status)
                    break
                    
        except Exception as exc:
            logger.error("Error during polling for task %s: %s", task_id, exc)
            
    if retry_count >= max_retries:
        logger.warning("Polling timed out for task %s", task_id)

async def _submit_one_shot(
    db: AsyncSession,
    shot: Shot,
) -> str | None:
    """Submit a single shot to MiniMax (or Mock) and persist the task record.

    Returns the task_id on success, None on failure.
    """
    # Safety Check: Only allow mock in non-production
    is_mock = settings.enable_mock_videos and settings.app_env != "production"

    if is_mock:
        task_id = f"mock_{uuid.uuid4().hex[:12]}"
        logger.info(f"[SAFE-MOCK] Diverting shot {shot.id} to simulator")
        # Start simulator in background
        asyncio.create_task(
            simulate_video_generation(
                task_id=task_id, 
                project_id=shot.project_id, 
                shot_id=shot.id
            )
        )
        await crud.create_video_task(db, task_id=task_id, shot=shot)
        return task_id

    full_prompt = shot.prompt
    if shot.camera_instruction:
        full_prompt = f"{shot.prompt} {shot.camera_instruction}"

    # Handle character reference and prompt enrichment
    subject_reference = None
    if shot.main_character_id:
        char = await crud.get_character(db, shot.main_character_id)
        if char:
            if char.image_url:
                # Use image as subject reference (S2V-01)
                subject_reference = [{
                    "type": "character",
                    "image": [char.image_url]
                }]
            else:
                # No image: enrich the text prompt for consistency
                char_description = f" (角色: {char.name}, 特征: {char.body_type}, {char.personality}, {char.description})"
                full_prompt += char_description

    print(f">>> [_submit_one_shot] Submitting shot {shot.id} to MiniMax...")
    try:
        task_id = await minimax_client.submit_video_task(
            prompt=full_prompt,
            duration=shot.duration,
            resolution=shot.resolution,
            subject_reference=subject_reference,
            callback_url=settings.minimax_callback_url,
        )
    except Exception as exc:
        print(f">>> [_submit_one_shot] FAILED shot {shot.id}: {exc}")
        logger.error(
            "Failed to submit shot %s (episode %s): %s",
            shot.id,
            shot.episode_id,
            exc,
        )
        raise exc  # Re-raise to let the orchestrator know it failed

    print(f">>> [_submit_one_shot] SUCCESS shot {shot.id}, task_id={task_id}")
    await crud.create_video_task(db, task_id=task_id, shot=shot)
    
    # If the callback URL is localhost, start a background poller as a fallback
    if "localhost" in settings.minimax_callback_url or "127.0.0.1" in settings.minimax_callback_url:
        logger.info("Callback URL is localhost, triggering fallback background poller for task_id=%s", task_id)
        asyncio.create_task(_poll_task_until_complete(task_id))
        
    return task_id


from db.database import get_session

async def submit_project_shots(
    db: AsyncSession,
    project_id: str,
    shot_ids: list[str] | None = None,
) -> list[str]:
    """Concurrently submit selected shots (or all) for a project.

    Returns the list of successfully created task_ids.
    """
    print(f"\n>>> [ORCHESTRATOR] submit_project_shots called for project {project_id}")
    print(f">>> [ORCHESTRATOR] RECEIVED SHOT_IDS: {shot_ids}")
    logger.info("Submitting project shots for project %s (explicit IDs: %s)", project_id, shot_ids)
    shots = await crud.get_shots_by_project(db, project_id)
    print(f"\n>>> DEBUG: Found {len(shots)} shots in DB\n")
    logger.info("Total shots found for project %s: %d", project_id, len(shots))
    if not shots:
        raise ValueError(f"No shots found for project {project_id}")

    if shot_ids is not None:
        shots = [s for s in shots if s.id in shot_ids]
        logger.info("Filtered to %d requested shot(s)", len(shots))
        if not shots:
            raise ValueError(f"No matching shots found for IDs: {shot_ids}")

    # If shot_ids are explicitly provided, we ALLOW re-submission (re-generating)
    # If not provided (submit all), we only submit those without tasks
    if shot_ids is not None:
        shots_to_submit = shots
    else:
        tasks = await crud.get_tasks_by_project(db, project_id)
        existing_shot_ids = {t.shot_id for t in tasks}
        shots_to_submit = [s for s in shots if s.id not in existing_shot_ids]
        logger.info("Found %d existing tasks, %d shots remaining to submit", len(existing_shot_ids), len(shots_to_submit))

    if not shots_to_submit:
        logger.info("No new shots to submit for project %s", project_id)
        return []

    print(f"\n>>> [ORCHESTRATOR] SUBMITTING {len(shots_to_submit)} SHOTS for project {project_id}")
    logger.info("Submitting %d shots for project %s", len(shots_to_submit), project_id)

    task_ids = []
    # Use the existing session sequentially to avoid detached object errors
    for shot in shots_to_submit:
        try:
            print(f">>> [ORCHESTRATOR] Processing shot {shot.id}")
            tid = await _submit_one_shot(db, shot)
            if tid:
                task_ids.append(tid)
        except Exception as exc:
            # If explicit shot_ids were provided (single or subset), raise the error
            if shot_ids is not None:
                print(f">>> [ORCHESTRATOR] Explicit submission FAILED: {exc}")
                raise exc
            # Otherwise (batch "submit all"), log and continue
            print(f">>> [ORCHESTRATOR] Batch shot {shot.id} error: {exc}")
            logger.error("Error submitting shot %s: %s", shot.id, exc)

    logger.info(
        "Submitted %d/%d shots successfully for project %s",
        len(task_ids),
        len(shots_to_submit),
        project_id,
    )
    return task_ids
