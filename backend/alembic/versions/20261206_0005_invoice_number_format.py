"""Store the sales invoice number format per organization."""

from alembic import op

revision = "0005_invoice_number_format"
down_revision = "0004_financial_audit"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE app.billing_settings ADD COLUMN IF NOT EXISTS invoice_number_format varchar(38)")


def downgrade() -> None:
    op.drop_column("billing_settings", "invoice_number_format", schema="app")
