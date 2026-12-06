"""Add extensible JSON configuration to billing settings."""

from alembic import op

revision = "0006_billing_configuration"
down_revision = "0005_invoice_number_format"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE app.billing_settings
        ADD COLUMN IF NOT EXISTS configuration jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(configuration) = 'object')
        """
    )


def downgrade() -> None:
    op.drop_column("billing_settings", "configuration", schema="app")
