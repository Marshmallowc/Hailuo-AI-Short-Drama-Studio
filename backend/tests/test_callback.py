"""Integration tests for the MiniMax callback endpoint."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from httpx import AsyncClient
import pytest_asyncio

# Import the app with a test DB
import os
os.environ.setdefault("MINIMAX_API_KEY", "test")
os.environ.setdefault("MINIMAX_API_BASE", "https://api.minimaxi.com/v1")
os.environ.setdefault("MINIMAX_MODEL", "MiniMax-Hailuo-2.3")
os.environ.setdefault("CALLBACK_BASE_URL", "http://localhost:8000")
os.environ.setdefault("LLM_API_KEY", "test")
os.environ.setdefault("LLM_API_BASE", "https://api.openai.com/v1")
os.environ.setdefault("LLM_MODEL", "gpt-4o-mini")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./test.db")

from main import app  # noqa: E402


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_callback_challenge_verification(client):
    """MiniMax challenge handshake must be echoed back within 3 seconds."""
    response = client.post(
        "/api/v1/callback/minimax",
        json={"challenge": "abc123"},
    )
    assert response.status_code == 200
    assert response.json()["challenge"] == "abc123"


def test_callback_unknown_task_id_is_handled_gracefully(client):
    """Unknown task_id should not cause a 500 error."""
    response = client.post(
        "/api/v1/callback/minimax",
        json={"task_id": "nonexistent", "status": "success", "file_id": "f1"},
    )
    assert response.status_code == 200


def test_callback_missing_body_fields(client):
    """Empty body should return 200 (no challenge, no task_id — silently ignored)."""
    response = client.post(
        "/api/v1/callback/minimax",
        json={},
    )
    assert response.status_code == 200
