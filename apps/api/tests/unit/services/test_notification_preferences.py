"""Unit tests for notification quiet-hours parsing (§M3)."""

from datetime import time

import pytest

from src.api.v1.notifications import _parse_quiet_hour
from src.core.exceptions import ValidationError


def test_parses_valid_hh_mm():
    assert _parse_quiet_hour("22:00") == time(22, 0)
    assert _parse_quiet_hour("07:30") == time(7, 30)


def test_empty_or_none_clears_quiet_hours():
    assert _parse_quiet_hour(None) is None
    assert _parse_quiet_hour("") is None


def test_invalid_time_raises_validation_error():
    for bad in ["notatime", "25:00", "12:99", "12"]:
        with pytest.raises(ValidationError):
            _parse_quiet_hour(bad)
