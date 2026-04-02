"""Router: video submission and project status."""

from __future__ import annotations

import logging

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from db import crud
from db.database import get_db
from models.schema import (
    ProjectStatusResponse,
    SubmitShotsRequest,
    SubmitShotsResponse,
    VideoTaskSchema,
    VideoTaskStatus,
)
from services.video_orchestrator import submit_project_shots

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/video", tags=["video"])


@router.post(
    "/submit/{project_id}",
    response_model=SubmitShotsResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Submit selected (or all) shots for a project to MiniMax",
)
async def submit_shots(
    project_id: str,
    body: Optional[SubmitShotsRequest] = None,
    db: AsyncSession = Depends(get_db),
) -> SubmitShotsResponse:
    print(f"\n>>> [ROUTER] RECEIVED SUBMIT REQUEST FOR PROJECT: {project_id}")
    print(f">>> [ROUTER] SHOT IDS IN BODY: {body.shot_ids if body else 'None'}")
    if body is None:
        body = SubmitShotsRequest()

    project = await crud.get_project_with_shots(db, project_id)
    print(f">>> [ROUTER] Found project? {project is not None}")
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project {project_id} not found",
        )

    try:
        task_ids = await submit_project_shots(db, project_id, shot_ids=body.shot_ids)
    except Exception as exc:
        print(f">>> [ROUTER] Submission FAILED: {exc}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    return SubmitShotsResponse(
        project_id=project_id,
        submitted=len(task_ids),
        task_ids=task_ids,
    )


@router.get(
    "/status/{project_id}",
    response_model=ProjectStatusResponse,
    summary="Get the current status of all video tasks for a project",
)
async def get_project_status(
    project_id: str,
    db: AsyncSession = Depends(get_db),
) -> ProjectStatusResponse:
    project = await crud.get_project_with_shots(db, project_id)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project {project_id} not found",
        )

    tasks = await crud.get_tasks_by_project(db, project_id)
    task_schemas = [VideoTaskSchema.model_validate(t) for t in tasks]

    counts = {s: 0 for s in VideoTaskStatus}
    for t in task_schemas:
        counts[t.status] += 1

    return ProjectStatusResponse(
        project_id=project_id,
        total=len(task_schemas),
        pending=counts[VideoTaskStatus.PENDING],
        processing=counts[VideoTaskStatus.PROCESSING],
        success=counts[VideoTaskStatus.SUCCESS],
        failed=counts[VideoTaskStatus.FAILED],
        tasks=task_schemas,
    )
