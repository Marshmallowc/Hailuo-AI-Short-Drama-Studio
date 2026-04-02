"""Tests for the director agent output parser."""

from __future__ import annotations

import pytest

from models.schema import ProjectSchema, VideoDuration, VideoResolution


def _make_valid_raw() -> dict:
    return {
        "title": "The Last Signal",
        "genre": "Sci-Fi Drama",
        "synopsis": "In 2085, a lone engineer discovers a buried distress signal on Mars.",
        "episodes": [
            {
                "episode_index": 0,
                "title": "Discovery",
                "synopsis": "The engineer uncovers the signal source.",
                "shots": [
                    {
                        "shot_index": 0,
                        "prompt": "Wide aerial shot of a Martian desert at dusk, red dust swirling.",
                        "camera_instruction": "[Rise]",
                        "duration": 6,
                        "resolution": "1080P",
                    },
                    {
                        "shot_index": 1,
                        "prompt": "Engineer in a spacesuit kneels, brushing sand from a metallic panel.",
                        "camera_instruction": "[Push in]",
                        "duration": 6,
                        "resolution": "1080P",
                    },
                ],
            }
        ],
    }


def test_project_schema_validates_correctly():
    raw = _make_valid_raw()
    project = ProjectSchema.model_validate(raw)
    assert project.title == "The Last Signal"
    assert len(project.episodes) == 1
    assert len(project.episodes[0].shots) == 2


def test_shot_full_prompt_combines_camera_instruction():
    raw = _make_valid_raw()
    project = ProjectSchema.model_validate(raw)
    shot = project.episodes[0].shots[0]
    assert "[Rise]" in shot.full_prompt


def test_shot_with_no_camera_instruction():
    raw = _make_valid_raw()
    raw["episodes"][0]["shots"][0]["camera_instruction"] = None
    project = ProjectSchema.model_validate(raw)
    shot = project.episodes[0].shots[0]
    assert shot.full_prompt == shot.prompt


def test_invalid_duration_is_caught():
    raw = _make_valid_raw()
    raw["episodes"][0]["shots"][0]["duration"] = 999
    with pytest.raises(Exception):
        ProjectSchema.model_validate(raw)
