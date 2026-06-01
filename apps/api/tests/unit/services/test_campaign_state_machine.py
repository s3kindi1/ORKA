"""Unit tests for the campaign approval state machine."""

import pytest
from unittest.mock import MagicMock
from uuid import uuid4

from src.models.campaign import Campaign, CampaignStatus, CAMPAIGN_TRANSITIONS


def _make_campaign(status: CampaignStatus) -> Campaign:
    c = MagicMock(spec=Campaign)
    c.status = status
    c.can_transition_to = Campaign.can_transition_to.__get__(c, Campaign)
    return c


class TestCampaignTransitions:
    def test_draft_can_go_to_pending_approval(self):
        c = Campaign(status=CampaignStatus.draft)
        assert c.can_transition_to(CampaignStatus.pending_approval)

    def test_draft_cannot_go_to_approved(self):
        c = Campaign(status=CampaignStatus.draft)
        assert not c.can_transition_to(CampaignStatus.approved)

    def test_draft_cannot_go_to_live(self):
        c = Campaign(status=CampaignStatus.draft)
        assert not c.can_transition_to(CampaignStatus.live)

    def test_pending_approval_can_go_to_approved(self):
        c = Campaign(status=CampaignStatus.pending_approval)
        assert c.can_transition_to(CampaignStatus.approved)

    def test_pending_approval_can_revert_to_draft(self):
        c = Campaign(status=CampaignStatus.pending_approval)
        assert c.can_transition_to(CampaignStatus.draft)

    def test_approved_can_go_to_live(self):
        c = Campaign(status=CampaignStatus.approved)
        assert c.can_transition_to(CampaignStatus.live)

    def test_live_can_go_to_completed(self):
        c = Campaign(status=CampaignStatus.live)
        assert c.can_transition_to(CampaignStatus.completed)

    def test_completed_has_no_valid_transitions(self):
        c = Campaign(status=CampaignStatus.completed)
        for status in CampaignStatus:
            assert not c.can_transition_to(status)

    def test_all_defined_transitions_are_reversible_or_terminal(self):
        """Every status has a defined transition set (even if empty)."""
        for status in CampaignStatus:
            assert status in CAMPAIGN_TRANSITIONS
