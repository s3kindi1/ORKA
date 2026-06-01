"""Unit tests for RBAC role hierarchy."""

from src.models.membership import UserRole, has_minimum_role, role_level, ROLE_HIERARCHY


def test_role_hierarchy_order():
    assert role_level(UserRole.viewer) < role_level(UserRole.finance)
    assert role_level(UserRole.finance) < role_level(UserRole.analyst)
    assert role_level(UserRole.analyst) < role_level(UserRole.manager)
    assert role_level(UserRole.manager) < role_level(UserRole.org_admin)
    assert role_level(UserRole.org_admin) < role_level(UserRole.super_admin)


def test_super_admin_passes_all_role_checks():
    for role in UserRole:
        assert has_minimum_role(UserRole.super_admin, role)


def test_viewer_fails_all_elevated_checks():
    elevated = [UserRole.finance, UserRole.analyst, UserRole.manager, UserRole.org_admin, UserRole.super_admin]
    for role in elevated:
        assert not has_minimum_role(UserRole.viewer, role)


def test_org_admin_passes_manager_and_below():
    for role in [UserRole.viewer, UserRole.finance, UserRole.analyst, UserRole.manager, UserRole.org_admin]:
        assert has_minimum_role(UserRole.org_admin, role)


def test_org_admin_fails_super_admin_check():
    assert not has_minimum_role(UserRole.org_admin, UserRole.super_admin)
