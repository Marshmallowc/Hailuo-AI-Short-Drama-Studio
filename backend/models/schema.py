"""Pydantic request and response schemas for all API endpoints."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Enumerations
# ---------------------------------------------------------------------------


class VideoTaskStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    SUCCESS = "success"
    FAILED = "failed"


class VideoResolution(str, Enum):
    RES_768P = "768P"
    RES_1080P = "1080P"


class VideoDuration(int, Enum):
    SIX = 6
    TEN = 10


# ---------------------------------------------------------------------------
# Director Agent — Script Generation
# ---------------------------------------------------------------------------


class GenerateScriptRequest(BaseModel):
    idea: str = Field(
        ...,
        min_length=10,
        max_length=1000,
        description="User's creative idea for the short drama.",
    )
    num_episodes: int = Field(
        default=1,
        ge=1,
        le=10,
        description="Desired number of episodes.",
    )
    episode_duration_min: int = Field(
        default=3,
        ge=1,
        le=10,
        description="Target duration per episode in minutes.",
    )


class ShotSchema(BaseModel):
    id: Optional[str] = Field(default=None, description="Unique database ID for the shot.")
    shot_index: int = Field(..., description="0-based index within the episode.")
    prompt: str = Field(..., description="English prompt for MiniMax video generation.")
    first_frame: Optional[str] = Field(default=None, description="Detailed description of the first frame.")
    last_frame: Optional[str] = Field(default=None, description="Detailed description of the last frame.")
    camera_meta: Optional[str] = Field(default=None, description="Technical camera parameters (FOV, lens, etc.)")
    env_meta: Optional[str] = Field(default=None, description="Environmental metadata (lighting, texture, atmosphere).")
    camera_instruction: Optional[str] = Field(
        default=None,
        description="Optional MiniMax camera directive, e.g. '[Pan right]'.",
    )
    duration: VideoDuration = Field(default=VideoDuration.SIX)
    resolution: VideoResolution = Field(default=VideoResolution.RES_1080P)
    main_character_id: Optional[str] = Field(default=None, description="ID of the character in focus.")
    action_beats: Optional[str] = Field(
        default=None,
        description="Time-based action breakdown (e.g., [0-2s] Action A; [2-4s] Action B)."
    )

    model_config = {"from_attributes": True}

    @property
    def full_prompt(self) -> str:
        if self.camera_instruction:
            return f"{self.prompt} {self.camera_instruction}"
        return self.prompt


class EpisodeSchema(BaseModel):
    episode_index: int = Field(..., description="0-based episode index.")
    title: str
    synopsis: str
    shots: list[ShotSchema]

    model_config = {"from_attributes": True}


class CharacterSchema(BaseModel):
    id: Optional[str] = None
    name: str
    role: str = "supporting"
    image_url: Optional[str] = None
    body_type: Optional[str] = None
    personality: Optional[str] = None
    description: Optional[str] = None
    project_id: Optional[str] = None
    gender: Optional[str] = None

    model_config = {"from_attributes": True}


class ProjectSchema(BaseModel):
    title: str
    genre: str
    synopsis: str
    episode_duration_min: int = 3
    episodes: list[EpisodeSchema]
    characters: list[CharacterSchema] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class GenerateScriptResponse(BaseModel):
    project_id: str
    script: ProjectSchema


class ProjectSummarySchema(BaseModel):
    id: str
    title: str
    genre: str
    synopsis: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ProjectListResponse(BaseModel):
    projects: list[ProjectSummarySchema]


class GenerateEpisodeRequest(BaseModel):
    episode_index: int


class GenerateEpisodeResponse(BaseModel):
    shots: list[ShotSchema]


# ---------------------------------------------------------------------------
# Rhythm Analysis
# ---------------------------------------------------------------------------


class RhythmHighlight(BaseModel):
    shot_index: int
    type: str  # "hook" | "conflict" | "reversal"
    description: str


class RhythmRisk(BaseModel):
    shot_index: int
    risk_level: str  # "high" | "medium"
    reason: str
    fix_suggestion: str


class RhythmAnalysisSchema(BaseModel):
    score: int = Field(..., ge=0, le=100, description="Overall rhythm score.")
    summary: str = Field(..., description="Brief summary of the script's rhythm.")
    highlights: list[RhythmHighlight] = Field(default_factory=list)
    risks: list[RhythmRisk] = Field(default_factory=list)


class RhythmAnalysisResponse(BaseModel):
    project_id: str
    episode_index: int
    analysis: RhythmAnalysisSchema


# ---------------------------------------------------------------------------
# Video Submission
# ---------------------------------------------------------------------------


class SubmitShotsRequest(BaseModel):
    shot_ids: Optional[list[str]] = Field(
        default=None,
        description="Optional list of shot IDs to submit. If None, all unsubmitted shots are processed.",
    )


class SubmitShotsResponse(BaseModel):
    project_id: str
    submitted: int = Field(..., description="Number of shots successfully submitted.")
    task_ids: list[str]


# ---------------------------------------------------------------------------
# Video Task Status
# ---------------------------------------------------------------------------


class VideoTaskSchema(BaseModel):
    task_id: str
    shot_id: str
    project_id: str
    episode_index: int
    shot_index: int
    status: VideoTaskStatus
    file_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProjectStatusResponse(BaseModel):
    project_id: str
    total: int
    pending: int
    processing: int
    success: int
    failed: int
    tasks: list[VideoTaskSchema]


# ---------------------------------------------------------------------------
# MiniMax Webhook Callback
# ---------------------------------------------------------------------------


class MiniMaxCallbackRequest(BaseModel):
    """Payload sent by MiniMax to our callback endpoint."""

    # Challenge handshake (sent once for URL verification)
    challenge: Optional[str] = None

    # Task status update fields
    task_id: Optional[str] = None
    status: Optional[str] = None  # "processing" | "success" | "failed"
    file_id: Optional[str] = None

    class BaseResp(BaseModel):
        status_code: int
        status_msg: str

    base_resp: Optional[BaseResp] = None


class MiniMaxCallbackResponse(BaseModel):
    challenge: Optional[str] = None
    status: Optional[str] = None


# ---------------------------------------------------------------------------
# WebSocket Event
# ---------------------------------------------------------------------------


class WsEventType(str, Enum):
    SHOT_STATUS_UPDATE = "shot_status_update"
    PROJECT_COMPLETE = "project_complete"
    ERROR = "error"


class WsShotUpdate(BaseModel):
    event: WsEventType = WsEventType.SHOT_STATUS_UPDATE
    project_id: str
    shot_id: str
    task_id: str
    episode_index: int
    shot_index: int
    status: VideoTaskStatus
    file_id: Optional[str] = None
