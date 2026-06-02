"""Unit tests for dashboard service — widget config validation, edit guard."""

import pytest

from src.services.dashboard import _validate_widget_config
from src.core.exceptions import ValidationError


class TestWidgetConfigValidation:
    def test_valid_config_passes(self):
        _validate_widget_config({"source": "campaigns", "metric": "spend", "date_range": "30d"})

    def test_empty_config_passes(self):
        _validate_widget_config({})

    def test_non_object_config_raises(self):
        with pytest.raises(ValidationError):
            _validate_widget_config([1, 2, 3])  # type: ignore[arg-type]

    def test_string_config_raises(self):
        with pytest.raises(ValidationError):
            _validate_widget_config("bad")  # type: ignore[arg-type]


class TestEditGuard:
    def test_non_owner_cannot_edit(self):
        from uuid import uuid4
        from unittest.mock import MagicMock
        from src.models.dashboard import Dashboard
        from src.services.dashboard import _assert_can_edit

        owner_id = uuid4()
        other_id = uuid4()

        d = MagicMock(spec=Dashboard)
        d.owner_id = owner_id

        from src.core.exceptions import ForbiddenError
        with pytest.raises(ForbiddenError):
            _assert_can_edit(d, other_id)

    def test_owner_can_edit(self):
        from uuid import uuid4
        from unittest.mock import MagicMock
        from src.models.dashboard import Dashboard
        from src.services.dashboard import _assert_can_edit

        owner_id = uuid4()
        d = MagicMock(spec=Dashboard)
        d.owner_id = owner_id
        _assert_can_edit(d, owner_id)  # should not raise
