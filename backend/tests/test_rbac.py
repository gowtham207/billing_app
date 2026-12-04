import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.api.v1 import access, admin, common
from app.core.deps import Context, module_access, require_org_permission, require_write
from app.schemas.generated import OrganizationMemberUpdate, RoleUpdate
from app.schemas.requests import IdList


class WorkspacePermissionTest(unittest.TestCase):
    def setUp(self):
        self.ctx = Context(
            user=None, session_id=uuid4(), organization_id=uuid4(), is_platform_admin=False,
        )
        self.db = Mock()

    def test_write_grants_read_and_read_does_not_grant_write(self):
        self.ctx.permissions = {"billing.write", "reports.read"}
        require_write(self.ctx, "billing.read")
        with self.assertRaises(HTTPException) as denied:
            require_write(self.ctx, "reports.write")
        self.assertEqual(denied.exception.status_code, 403)

    def test_dashboard_mutation_requires_write_even_with_read_access(self):
        self.ctx.permissions = {"reports.read"}
        guard = module_access("reports.read", "reports.write", "analytics")
        with patch("app.core.deps._feature_enabled", return_value=True):
            guard(SimpleNamespace(method="GET"), self.db, self.ctx)
            with self.assertRaises(HTTPException) as denied:
                guard(SimpleNamespace(method="PUT"), self.db, self.ctx)
        self.assertEqual(denied.exception.status_code, 403)

    def test_owner_permissions_remain_scoped_to_the_selected_organization(self):
        self.ctx.role_keys = {"owner"}
        require_org_permission(self.ctx, self.ctx.organization_id, "settings.write")
        with self.assertRaises(HTTPException) as denied:
            require_org_permission(self.ctx, uuid4(), "settings.write")
        self.assertEqual(denied.exception.status_code, 403)

    def test_workspace_manager_cannot_rename_role_to_owner(self):
        self.ctx.permissions = {"access.manage"}
        role = SimpleNamespace(role_key="staff")
        with patch.object(access, "get_scoped", return_value=role):
            with self.assertRaises(HTTPException) as denied:
                access.update_role(uuid4(), RoleUpdate(role_key="owner"), self.db, self.ctx)
        self.assertEqual(denied.exception.status_code, 422)
        self.db.flush.assert_not_called()

    def test_workspace_manager_cannot_transfer_an_existing_membership(self):
        self.ctx.permissions = {"access.manage"}
        with patch.object(access, "get_scoped", return_value=SimpleNamespace(user_id=uuid4())):
            with self.assertRaises(HTTPException) as denied:
                access.update_member(uuid4(), OrganizationMemberUpdate(user_id=uuid4()), self.db, self.ctx)
        self.assertEqual(denied.exception.status_code, 422)
        self.db.flush.assert_not_called()

    def test_workspace_manager_cannot_delegate_a_permission_they_lack(self):
        self.ctx.permissions = {"access.manage"}
        permission_id = uuid4()
        self.db.scalars.side_effect = [Mock(all=Mock(return_value=[SimpleNamespace(permission_key="billing.write")])), []]
        with patch.object(access, "get_scoped", return_value=SimpleNamespace(role_key="staff")):
            with self.assertRaises(HTTPException) as denied:
                access.assign_permissions(uuid4(), IdList(ids=[permission_id]), self.db, self.ctx)
        self.assertEqual(denied.exception.status_code, 403)
        self.db.query.assert_not_called()

    def test_inventory_reader_cannot_write_attachments(self):
        self.ctx.permissions = {"inventory.read"}
        with patch.object(common, "_feature_enabled", return_value=True):
            common._attachment_access(self.db, self.ctx, "product")
            with self.assertRaises(HTTPException) as denied:
                common._attachment_access(self.db, self.ctx, "product", write=True)
        self.assertEqual(denied.exception.status_code, 403)

    def test_builtin_permission_cannot_be_deleted(self):
        self.db.get.return_value = SimpleNamespace(permission_key="billing.read")
        with self.assertRaises(HTTPException) as denied:
            admin.delete_permission(uuid4(), self.db, self.ctx)
        self.assertEqual(denied.exception.status_code, 422)
        self.db.delete.assert_not_called()
