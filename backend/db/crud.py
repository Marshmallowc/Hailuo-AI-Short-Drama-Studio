"""Reusable async CRUD helpers for all ORM models."""

from __future__ import annotations

from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from db.models import Episode, Project, Shot, VideoTask, Character
from models.schema import ProjectSchema, ShotSchema, CharacterSchema, VideoTaskStatus


# ---------------------------------------------------------------------------
# Project
# ---------------------------------------------------------------------------


async def get_all_projects(db: AsyncSession) -> list[Project]:
    result = await db.execute(
        select(Project).order_by(Project.created_at.desc())
    )
    return list(result.scalars().all())


async def create_project(
    db: AsyncSession,
    *,
    idea: str,
    script: ProjectSchema,
) -> Project:
    async with db.begin():
        db_project = Project(
            title=script.title,
            genre=script.genre,
            synopsis=script.synopsis,
            idea=idea,
            episode_duration_min=script.episode_duration_min,
        )
        db.add(db_project)
        await db.flush()  # populate id before creating children

        # 1. Create characters FIRST to get their real UUIDs and build a mapping
        char_mapping = {}
        for char_schema in script.characters:
            temp_id = char_schema.id  # e.g. "char_0"
            db_char = Character(
                project_id=db_project.id,
                name=char_schema.name,
                role=char_schema.role,
                gender=char_schema.gender,
                image_url=char_schema.image_url,
                body_type=char_schema.body_type,
                personality=char_schema.personality,
                description=char_schema.description,
            )
            db.add(db_char)
            await db.flush()  # populate db_char.id
            if temp_id:
                char_mapping[temp_id] = db_char.id

        # 2. Create episodes and shots, using the mapping to link main characters
        for ep_schema in script.episodes:
            db_episode = Episode(
                project_id=db_project.id,
                episode_index=ep_schema.episode_index,
                title=ep_schema.title,
                synopsis=ep_schema.synopsis,
            )
            db.add(db_episode)
            await db.flush()

            for shot_schema in ep_schema.shots:
                # Map the temporary character ID (if any) to the real DB UUID
                main_char_id = None
                if shot_schema.main_character_id:
                    main_char_id = char_mapping.get(shot_schema.main_character_id)

                shot = Shot(
                    episode_id=db_episode.id,
                    project_id=db_project.id,
                    shot_index=shot_schema.shot_index,
                    prompt=shot_schema.prompt,
                    first_frame=shot_schema.first_frame,
                    last_frame=shot_schema.last_frame,
                    camera_meta=shot_schema.camera_meta,
                    env_meta=shot_schema.env_meta,
                    camera_instruction=shot_schema.camera_instruction,
                    duration=shot_schema.duration,
                    resolution=shot_schema.resolution,
                    main_character_id=main_char_id,
                    action_beats=shot_schema.action_beats,
                )
                db.add(shot)

    await db.refresh(db_project)
    return db_project


async def get_project_with_shots(
    db: AsyncSession, project_id: str
) -> Project | None:
    result = await db.execute(
        select(Project)
        .options(
            selectinload(Project.episodes).selectinload(Episode.shots),
            selectinload(Project.characters)
        )
        .where(Project.id == project_id)
    )
    return result.scalars().first()


async def delete_project(db: AsyncSession, project_id: str) -> bool:
    """Delete a project and all its cascading children (episodes, shots, etc.)."""
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalars().first()
    if not project:
        return False
    
    await db.delete(project)
    await db.commit()
    return True


# ---------------------------------------------------------------------------
# Shot
# ---------------------------------------------------------------------------


async def get_shots_by_project(
    db: AsyncSession, project_id: str
) -> list[Shot]:
    result = await db.execute(
        select(Shot)
        .options(selectinload(Shot.episode))
        .where(Shot.project_id == project_id)
        .order_by(Shot.id)
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Episode
# ---------------------------------------------------------------------------


async def get_episode_by_index(
    db: AsyncSession, project_id: str, episode_index: int
) -> Episode | None:
    result = await db.execute(
        select(Episode)
        .where(Episode.project_id == project_id, Episode.episode_index == episode_index)
        .options(selectinload(Episode.shots))
    )
    return result.scalars().first()


async def upsert_shot(
    db: AsyncSession,
    episode_id: str,
    project_id: str,
    shot_schema: ShotSchema,
) -> Shot:
    """Update an existing shot by index or create a new one."""
    # Find existing
    result = await db.execute(
        select(Shot).where(
            Shot.episode_id == episode_id,
            Shot.shot_index == shot_schema.shot_index
        )
    )
    existing_shot = result.scalars().first()

    if existing_shot:
        existing_shot.prompt = shot_schema.prompt
        existing_shot.first_frame = shot_schema.first_frame
        existing_shot.last_frame = shot_schema.last_frame
        existing_shot.camera_meta = shot_schema.camera_meta
        existing_shot.env_meta = shot_schema.env_meta
        existing_shot.camera_instruction = shot_schema.camera_instruction
        existing_shot.duration = shot_schema.duration
        existing_shot.resolution = shot_schema.resolution
        existing_shot.main_character_id = shot_schema.main_character_id
        existing_shot.action_beats = shot_schema.action_beats
        db_shot = existing_shot
    else:
        db_shot = Shot(
            episode_id=episode_id,
            project_id=project_id,
            shot_index=shot_schema.shot_index,
            prompt=shot_schema.prompt,
            first_frame=shot_schema.first_frame,
            last_frame=shot_schema.last_frame,
            camera_meta=shot_schema.camera_meta,
            env_meta=shot_schema.env_meta,
            camera_instruction=shot_schema.camera_instruction,
            duration=shot_schema.duration,
            resolution=shot_schema.resolution,
            main_character_id=shot_schema.main_character_id,
            action_beats=shot_schema.action_beats,
        )
        db.add(db_shot)

    await db.commit()
    await db.refresh(db_shot)
    return db_shot


# ---------------------------------------------------------------------------
# Character CRUD
# ---------------------------------------------------------------------------


async def create_character(
    db: AsyncSession, project_id: str | None, char_data: CharacterSchema
) -> Character:
    db_char = Character(
        project_id=project_id,
        name=char_data.name,
        role=char_data.role,
        gender=char_data.gender,
        image_url=char_data.image_url,
        body_type=char_data.body_type,
        personality=char_data.personality,
        description=char_data.description,
    )
    db.add(db_char)
    await db.commit()
    await db.refresh(db_char)
    return db_char


async def get_characters_by_project(db: AsyncSession, project_id: str) -> list[Character]:
    result = await db.execute(select(Character).where(Character.project_id == project_id))
    return list(result.scalars().all())


async def delete_character(db: AsyncSession, character_id: str) -> bool:
    stmt = delete(Character).where(Character.id == character_id)
    result = await db.execute(stmt)
    await db.commit()
    return result.rowcount > 0


async def get_character(db: AsyncSession, character_id: str) -> Character | None:
    result = await db.execute(select(Character).where(Character.id == character_id))
    return result.scalar_one_or_none()


# ---------------------------------------------------------------------------
# Character Library
# ---------------------------------------------------------------------------


async def get_library_characters(db: AsyncSession) -> list[Character]:
    """Retrieve characters that belong to the global library (project_id is NULL)."""
    result = await db.execute(select(Character).where(Character.project_id == None))
    return list(result.scalars().all())


async def clone_character_to_project(
    db: AsyncSession, character_id: str, target_project_id: str
) -> Character | None:
    """Clone a character (e.g. from library) into a specific project."""
    source_char = await get_character(db, character_id)
    if not source_char:
        return None
    
    new_char = Character(
        project_id=target_project_id,
        name=source_char.name,
        role=source_char.role,
        gender=source_char.gender,
        image_url=source_char.image_url,
        body_type=source_char.body_type,
        personality=source_char.personality,
        description=source_char.description,
    )
    db.add(new_char)
    await db.commit()
    await db.refresh(new_char)
    return new_char


# ---------------------------------------------------------------------------
# VideoTask
# ---------------------------------------------------------------------------


async def create_video_task(
    db: AsyncSession,
    *,
    task_id: str,
    shot: Shot,
) -> VideoTask:
    vt = VideoTask(
        task_id=task_id,
        shot_id=shot.id,
        project_id=shot.project_id,
        episode_index=shot.episode.episode_index if shot.episode else 0,
        shot_index=shot.shot_index,
        status=VideoTaskStatus.PENDING,
    )
    db.add(vt)
    await db.commit()
    await db.refresh(vt)
    return vt


async def get_task_by_minimax_id(
    db: AsyncSession, task_id: str
) -> VideoTask | None:
    result = await db.execute(
        select(VideoTask).where(VideoTask.task_id == task_id)
    )
    return result.scalars().first()


async def update_task_status(
    db: AsyncSession,
    *,
    task_id: str,
    status: VideoTaskStatus,
    file_id: str | None = None,
    error_msg: str | None = None,
) -> VideoTask | None:
    """Update the status of a VideoTask. Returns None if task_id not found."""
    from datetime import datetime, timezone

    values: dict = {"status": status.value, "updated_at": datetime.now(timezone.utc)}
    if file_id is not None:
        values["file_id"] = file_id
    if error_msg is not None:
        values["error_msg"] = error_msg

    await db.execute(
        update(VideoTask).where(VideoTask.task_id == task_id).values(**values)
    )
    await db.commit()
    return await get_task_by_minimax_id(db, task_id)


async def get_tasks_by_project(
    db: AsyncSession, project_id: str
) -> list[VideoTask]:
    result = await db.execute(
        select(VideoTask)
        .where(VideoTask.project_id == project_id)
        .order_by(VideoTask.episode_index, VideoTask.shot_index)
    )
    return list(result.scalars().all())
