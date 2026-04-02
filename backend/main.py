"""FastAPI application factory with lifespan management and router registration."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import settings
from db.database import init_db
from routers import callback, download, script, video, ws, character

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Initialise resources on startup; clean up on shutdown."""
    await init_db()
    logger = logging.getLogger(__name__)
    logger.info("Database initialised")

    if settings.enable_mock_videos and settings.app_env != "production":
        print("\n" + "="*60)
        print("  WARNING: SAFE-MOCK VIDEO GENERATION IS ENABLED")
        print("  Videos will be simulated without calling MiniMax API.")
        print("="*60 + "\n")

    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Hailuo AI Short Drama Platform",
        description="Generate AI short dramas using MiniMax Hailuo video API.",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register routers
    app.include_router(script.router)
    app.include_router(video.router)
    app.include_router(character.router)
    app.include_router(download.router)
    app.include_router(callback.router)
    app.include_router(ws.router)

    # Mount uploads
    import os
    upload_dir = "/Users/a1234/Marsh/myProject/hailuo/backend/uploads"
    if not os.path.exists(upload_dir):
        os.makedirs(upload_dir)
    app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")

    @app.get("/health", tags=["health"])
    async def health() -> dict:
        return {"status": "ok", "version": "1.0.0"}

    return app


app = create_app()
