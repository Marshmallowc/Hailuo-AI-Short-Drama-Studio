"""SQLAlchemy ORM models for all domain entities."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_uuid() -> str:
    return str(uuid.uuid4())


# ---------------------------------------------------------------------------
# Project
# ---------------------------------------------------------------------------


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    title: Mapped[str] = mapped_column(String(256))
    genre: Mapped[str] = mapped_column(String(128))
    synopsis: Mapped[str] = mapped_column(Text)
    idea: Mapped[str] = mapped_column(Text)
    episode_duration_min: Mapped[int] = mapped_column(Integer, default=3)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow
    )

    episodes: Mapped[list[Episode]] = relationship(
        "Episode", back_populates="project", cascade="all, delete-orphan"
    )
    characters: Mapped[list[Character]] = relationship(
        "Character", back_populates="project", cascade="all, delete-orphan"
    )


# ---------------------------------------------------------------------------
# Character
# ---------------------------------------------------------------------------


class Character(Base):
    __tablename__ = "characters"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    project_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(128))
    role: Mapped[str] = mapped_column(String(64), default="supporting")
    gender: Mapped[str | None] = mapped_column(String(16), nullable=True)  # male | female | other
    image_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    body_type: Mapped[str | None] = mapped_column(Text, nullable=True)
    personality: Mapped[str | None] = mapped_column(Text, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow
    )

    project: Mapped[Project] = relationship("Project", back_populates="characters")


# ---------------------------------------------------------------------------
# Episode
# ---------------------------------------------------------------------------


class Episode(Base):
    __tablename__ = "episodes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    project_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=True
    )
    episode_index: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(256))
    synopsis: Mapped[str] = mapped_column(Text)

    project: Mapped[Project] = relationship("Project", back_populates="episodes")
    shots: Mapped[list[Shot]] = relationship(
        "Shot", back_populates="episode", cascade="all, delete-orphan"
    )


# ---------------------------------------------------------------------------
# Shot
# ---------------------------------------------------------------------------


class Shot(Base):
    __tablename__ = "shots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    episode_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("episodes.id", ondelete="CASCADE")
    )
    project_id: Mapped[str | None] = mapped_column(String(36), index=True)
    shot_index: Mapped[int] = mapped_column(Integer)
    prompt: Mapped[str] = mapped_column(Text)
    first_frame: Mapped[str] = mapped_column(Text, nullable=True)
    last_frame: Mapped[str] = mapped_column(Text, nullable=True)
    camera_meta: Mapped[str | None] = mapped_column(Text, nullable=True)
    env_meta: Mapped[str | None] = mapped_column(Text, nullable=True)
    camera_instruction: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration: Mapped[int] = mapped_column(Integer, default=6)
    resolution: Mapped[str] = mapped_column(String(16), default="1080P")
    main_character_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("characters.id", ondelete="SET NULL"), nullable=True
    )
    action_beats: Mapped[str | None] = mapped_column(Text, nullable=True)

    episode: Mapped[Episode] = relationship("Episode", back_populates="shots")
    video_task: Mapped[VideoTask | None] = relationship(
        "VideoTask", back_populates="shot", uselist=False
    )


# ---------------------------------------------------------------------------
# VideoTask
# ---------------------------------------------------------------------------


class VideoTask(Base):
    __tablename__ = "video_tasks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    task_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    shot_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("shots.id", ondelete="CASCADE"), unique=True
    )
    project_id: Mapped[str | None] = mapped_column(String(36), index=True)
    episode_index: Mapped[int] = mapped_column(Integer)
    shot_index: Mapped[int] = mapped_column(Integer)
    # State machine: pending -> processing -> success | failed
    status: Mapped[str] = mapped_column(String(32), default="pending", index=True)
    file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    error_msg: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    shot: Mapped[Shot] = relationship("Shot", back_populates="video_task")
