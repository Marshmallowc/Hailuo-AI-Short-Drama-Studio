"""Tests for the task state machine."""

from __future__ import annotations

import pytest

from models.schema import VideoTaskStatus
from services.task_manager import _ALLOWED_TRANSITIONS, _parse_status


def test_parse_status_valid():
    assert _parse_status("success") == VideoTaskStatus.SUCCESS
    assert _parse_status("processing") == VideoTaskStatus.PROCESSING
    assert _parse_status("pending") == VideoTaskStatus.PENDING
    assert _parse_status("failed") == VideoTaskStatus.FAILED


def test_parse_status_case_insensitive():
    assert _parse_status("SUCCESS") == VideoTaskStatus.SUCCESS
    assert _parse_status("Processing") == VideoTaskStatus.PROCESSING


def test_parse_status_invalid():
    assert _parse_status("unknown") is None
    assert _parse_status("") is None


def test_allowed_transitions_pending():
    allowed = _ALLOWED_TRANSITIONS[VideoTaskStatus.PENDING]
    assert VideoTaskStatus.PROCESSING in allowed
    assert VideoTaskStatus.SUCCESS in allowed
    assert VideoTaskStatus.FAILED in allowed


def test_terminal_states_have_no_transitions():
    assert len(_ALLOWED_TRANSITIONS[VideoTaskStatus.SUCCESS]) == 0
    assert len(_ALLOWED_TRANSITIONS[VideoTaskStatus.FAILED]) == 0


def test_no_backward_transitions():
    # success -> pending should not be allowed
    assert VideoTaskStatus.PENDING not in _ALLOWED_TRANSITIONS[VideoTaskStatus.SUCCESS]
    # processing -> pending should not be allowed
    assert VideoTaskStatus.PENDING not in _ALLOWED_TRANSITIONS[VideoTaskStatus.PROCESSING]
