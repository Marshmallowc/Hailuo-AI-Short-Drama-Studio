"""Router: POST /api/v1/script/generate — runs the director agent and persists the script."""

from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from db.crud import (
    create_project,
    get_all_projects,
    get_episode_by_index,
    get_project_with_shots,
    upsert_shot,
)
from db.database import get_db
from models.schema import (
    GenerateEpisodeRequest,
    GenerateEpisodeResponse,
    GenerateScriptRequest,
    GenerateScriptResponse,
    ProjectListResponse,
    ProjectSummarySchema,
    ShotSchema,
    ProjectSchema,
    CharacterSchema,
    RhythmAnalysisResponse,
)
from services.director_agent import generate_episode_detail, generate_outline
from services.export_service import generate_docx

from typing import AsyncGenerator, Dict, Set
import asyncio

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/script", tags=["script"])


class ScriptGenerationManager:
    """Manages background LLM script generation tasks.
    
    This allows generations to continue even after a client disconnects,
    and multiple clients (SSE listeners) to receive the same real-time updates.
    """
    def __init__(self):
        self._tasks: Dict[str, asyncio.Task] = {}
        self._queues: Dict[str, Set[asyncio.Queue]] = {}

    def is_generating(self, project_id: str, episode_index: int) -> bool:
        key = f"{project_id}_{episode_index}"
        return key in self._tasks and not self._tasks[key].done()

    def stop_generation(self, project_id: str, episode_index: int):
        key = f"{project_id}_{episode_index}"
        if key in self._tasks:
            self._tasks[key].cancel()
            logger.info("Cancelled generation task for %s", key)

    async def start_generation(
        self, 
        project_id: str, 
        episode_index: int, 
        db_factory,
        generation_func, 
        **kwargs
    ):
        key = f"{project_id}_{episode_index}"
        if self.is_generating(project_id, episode_index):
            return

        self._queues[key] = set()
        
        async def run_and_broadcast():
            try:
                # Pop internal ID before calling the LLM generation func
                episode_obj_id = kwargs.pop('episode_obj_id')
                
                async for shot in generation_func(episode_index=episode_index, **kwargs):
                    # Persist to DB using a fresh session from the factory
                    async with db_factory() as db:
                        from db.crud import upsert_shot
                        db_shot = await upsert_shot(db, episode_obj_id, project_id, shot)
                        # No need for manual commit here as upsert_shot does it
                        
                        # Convert DB model back to schema to include the generated ID
                        shot_with_id = ShotSchema.model_validate(db_shot)

                    # Broadcast to all active SSE queues
                    if key in self._queues:
                        for q in self._queues[key]:
                            await q.put(shot_with_id)
                
                # Signal completion
                if key in self._queues:
                    for q in self._queues[key]:
                        await q.put(None)
            except Exception as e:
                logger.error("Background generation failed for %s: %s", key, e)
                if key in self._queues:
                    for q in self._queues[key]:
                        await q.put(e)
            finally:
                self._tasks.pop(key, None)
                self._queues.pop(key, None)

        self._tasks[key] = asyncio.create_task(run_and_broadcast())

    async def subscribe(self, project_id: str, episode_index: int) -> AsyncGenerator[ShotSchema | None | Exception, None]:
        key = f"{project_id}_{episode_index}"
        if key not in self._queues:
            return  # No active generation to subscribe to
            
        queue = asyncio.Queue()
        self._queues[key].add(queue)
        try:
            while True:
                item = await queue.get()
                yield item
                if item is None or isinstance(item, Exception):
                    break
        finally:
            if key in self._queues:
                self._queues[key].discard(queue)

script_gen_manager = ScriptGenerationManager()


@router.get(
    "/",
    response_model=ProjectListResponse,
    summary="List all recent projects with basic info",
)
async def get_projects_endpoint(
    db: AsyncSession = Depends(get_db),
) -> ProjectListResponse:
    projects = await get_all_projects(db)
    return ProjectListResponse(
        projects=[ProjectSummarySchema.model_validate(p) for p in projects]
    )


@router.post(
    "/outline",
    response_model=GenerateScriptResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate a project outline (no shots)",
)
async def generate_outline_endpoint(
    body: GenerateScriptRequest,
    db: AsyncSession = Depends(get_db),
) -> GenerateScriptResponse:
    try:
        script = await generate_outline(
            idea=body.idea,
            num_episodes=body.num_episodes,
            episode_duration_min=body.episode_duration_min,
        )
        script.episode_duration_min = body.episode_duration_min
    except ValueError as exc:
        logger.error("Director outline failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Outline generation failed: {exc}",
        )

    project = await create_project(db, idea=body.idea, script=script)
    # Important: Re-fetch with selectinload to ensure all relationships (episodes, shots, characters) 
    # are eagerly loaded. This avoids a 'MissingGreenlet' error during Pydantic validation.
    full_project = await get_project_with_shots(db, project.id)
    return GenerateScriptResponse(
        project_id=project.id, 
        script=ProjectSchema.model_validate(full_project)
    )


@router.get(
    "/{project_id}",
    response_model=ProjectSchema,
    summary="Get project details including all episodes and shots",
)
async def get_project_endpoint(
    project_id: str,
    db: AsyncSession = Depends(get_db),
) -> ProjectSchema:
    project = await get_project_with_shots(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return ProjectSchema.model_validate(project)


    return {"project_id": project_id, "episodes": status_map}


@router.get(
    "/status/{project_id}",
    summary="Get the background generation status of all episodes in a project",
)
async def get_generation_status_endpoint(
    project_id: str,
    db: AsyncSession = Depends(get_db),
):
    project = await get_project_with_shots(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    status_map = {}
    for ep in project.episodes:
        status_map[ep.episode_index] = {
            "is_generating": script_gen_manager.is_generating(project_id, ep.episode_index),
            "shot_count": len(ep.shots)
        }
    
    return {"project_id": project_id, "episodes": status_map}


@router.delete(
    "/{project_id}",
    summary="Delete a project and all its associated data permanently",
)
async def delete_project_endpoint(
    project_id: str,
    db: AsyncSession = Depends(get_db),
):
    from db.crud import delete_project
    success = await delete_project(db, project_id)
    if not success:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"status": "success", "message": f"Project {project_id} deleted"}


@router.post(
    "/episode/{project_id}",
    response_model=GenerateEpisodeResponse,
    summary="Generate detailed shots for a specific episode",
)
async def generate_episode_endpoint(
    project_id: str,
    body: GenerateEpisodeRequest,
    db: AsyncSession = Depends(get_db),
) -> GenerateEpisodeResponse:
    project = await get_project_with_shots(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Find the specific episode
    episode_index = body.episode_index
    episode_obj = None
    for ep in project.episodes:
        if ep.episode_index == episode_index:
            episode_obj = ep
            break

    if not episode_obj:
        raise HTTPException(status_code=404, detail="Episode not found")

    try:
        shots = await generate_episode_detail(
            project_synopsis=project.synopsis,
            episode_title=episode_obj.title,
            episode_synopsis=episode_obj.synopsis,
            episode_index=episode_index,
            characters=[CharacterSchema.model_validate(c) for c in project.characters],
            shots_count=(project.episode_duration_min * 60) // 6,
        )
    except ValueError as exc:
        logger.error("Episode generation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Episode generation failed: {exc}",
        )

    # Save shots to DB and get them back with IDs
    from db.crud import upsert_shot
    saved_shots = []
    for shot in shots:
        s = await upsert_shot(db, episode_obj.id, project_id, shot)
        saved_shots.append(s)

    return GenerateEpisodeResponse(
        shots=[ShotSchema.model_validate(s) for s in saved_shots]
    )


@router.post(
    "/analyze/{project_id}",
    response_model=RhythmAnalysisResponse,
    summary="Analyze the rhythm and flow of a specific episode for 'No Dull Moments'",
)
async def analyze_episode_rhythm_endpoint(
    project_id: str,
    body: GenerateEpisodeRequest,
    db: AsyncSession = Depends(get_db),
) -> RhythmAnalysisResponse:
    project = await get_project_with_shots(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    episode_index = body.episode_index
    episode_obj = next((ep for ep in project.episodes if ep.episode_index == episode_index), None)
    if not episode_obj:
        raise HTTPException(status_code=404, detail="Episode not found")

    if not episode_obj.shots:
        raise HTTPException(status_code=400, detail="Episode has no shots to analyze")

    from services.director_agent import analyze_script_rhythm
    from models.schema import RhythmAnalysisSchema

    analysis_data = await analyze_script_rhythm(
        project_synopsis=project.synopsis,
        episode_title=episode_obj.title,
        shots=[ShotSchema.model_validate(s) for s in episode_obj.shots],
    )

    try:
        analysis = RhythmAnalysisSchema.model_validate(analysis_data)
    except Exception as e:
        logger.error("Rhythm analysis result validation failed: %s", e)
        raise HTTPException(status_code=500, detail="Analysis engine returned invalid data")

    return RhythmAnalysisResponse(
        project_id=project_id,
        episode_index=episode_index,
        analysis=analysis
    )


@router.get(
    "/episode/stream/{project_id}",
    summary="Stream detailed shots for a specific episode via SSE",
)
async def stream_episode_endpoint(
    project_id: str,
    episode_index: int,
    db: AsyncSession = Depends(get_db),
):
    project = await get_project_with_shots(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    episode_obj = next((ep for ep in project.episodes if ep.episode_index == episode_index), None)
    if not episode_obj:
        raise HTTPException(status_code=404, detail="Episode not found")

    from services.director_agent import generate_episode_detail_stream
    from db.database import get_session

    # Start generation in background if not already running
    if not script_gen_manager.is_generating(project_id, episode_index):
        # Calculate shots_count based on project preference
        # 1 min = 60s. At 6s/shot, that's 10 shots.
        # User sets 1 min -> (1 * 60) // 6 = 10.
        target_shots = (project.episode_duration_min * 60) // 6
        
        await script_gen_manager.start_generation(
            project_id=project_id,
            db_factory=get_session,
            generation_func=generate_episode_detail_stream,
            project_synopsis=project.synopsis,
            episode_title=episode_obj.title,
            episode_synopsis=episode_obj.synopsis,
            episode_index=episode_index,
            episode_obj_id=episode_obj.id,
            characters=[CharacterSchema.model_validate(c) for c in project.characters],
            shots_count=target_shots,
        )

    async def event_generator():
        # Subscribe to the background task's output
        async for item in script_gen_manager.subscribe(project_id, episode_index):
            if item is None:
                yield "data: [DONE]\n\n"
                break
            if isinstance(item, Exception):
                yield f"data: {json.dumps({'error': str(item)})}\n\n"
                break
            
            # Yield for SSE: "data: <json>\n\n"
            yield f"data: {item.model_dump_json()}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


async def cancel_episode_generation(
    project_id: str,
    episode_index: int,
):
    script_gen_manager.stop_generation(project_id, episode_index)
    return {"status": "cancelled", "project_id": project_id, "episode_index": episode_index}


@router.get(
    "/{project_id}/export",
    summary="Export the entire project script as a Microsoft Word (.docx) file",
)
async def get_project_export_endpoint(
    project_id: str,
    db: AsyncSession = Depends(get_db),
):
    project = await get_project_with_shots(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    # Convert ORM to Pydantic
    project_schema = ProjectSchema.model_validate(project)
    
    # Generate DOCX buffer
    try:
        docx_buffer = generate_docx(project_schema)
    except Exception as e:
        logger.error("Failed to generate DOCX for project %s: %s", project_id, e)
        raise HTTPException(status_code=500, detail=f"Export failed: {str(e)}")

    from urllib.parse import quote
    filename = f"Script_{project_schema.title.replace(' ', '_')}.docx"
    encoded_filename = quote(filename)
    
    return StreamingResponse(
        docx_buffer,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename*=utf-8''{encoded_filename}"}
    )
