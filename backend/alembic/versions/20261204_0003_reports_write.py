"""Add a separate permission for report and dashboard changes."""

from alembic import op

revision = "0003_reports_write"
down_revision = "0002_workspace_memberships"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO app.permissions (permission_key, module_key, description)
        VALUES ('reports.write', 'analytics', 'Manage reports and dashboards')
        ON CONFLICT (permission_key) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM app.permissions WHERE permission_key = 'reports.write'")
