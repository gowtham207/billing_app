"""Register the organization opt-in for quick billing."""

from alembic import op

revision = "0007_quick_billing_feature"
down_revision = "0006_billing_configuration"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        INSERT INTO app.modules (module_key, name)
        VALUES ('quick_billing', 'Quick billing')
        ON CONFLICT (module_key) DO NOTHING
    """)


def downgrade() -> None:
    op.execute("""
        DELETE FROM app.plan_modules
        WHERE module_id IN (SELECT id FROM app.modules WHERE module_key = 'quick_billing')
    """)
    op.execute("DELETE FROM app.modules WHERE module_key = 'quick_billing'")
