"""Backfill the payment and invoice audit timeline."""

from alembic import op

revision = "0004_financial_audit"
down_revision = "0003_reports_write"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        DECLARE
            tenant uuid;
            previous_tenant text := current_setting('app.current_organization_id', true);
        BEGIN
            FOR tenant IN SELECT id FROM app.organizations LOOP
                PERFORM set_config('app.current_organization_id', tenant::text, true);

                INSERT INTO app.audit_logs (
                    organization_id, actor_user_id, action, entity_type, entity_id,
                    created_at, after_data, request_id
                )
                SELECT tenant, records.actor_id, 'existing', records.entity_type, records.id,
                       records.created_at, records.snapshot, 'financial-audit-backfill'
                FROM (
                    SELECT p.id, p.received_by AS actor_id, p.created_at, 'payments' AS entity_type,
                           jsonb_build_object(
                               'payment_no', p.payment_no, 'payment_date', p.payment_date,
                               'amount', p.amount::text, 'currency', trim(p.currency),
                               'status', p.payment_status, 'direction', p.payment_direction,
                               'customer_id', p.customer_id, 'supplier_id', p.supplier_id,
                               'reference_no', p.reference_no
                           ) AS snapshot
                    FROM app.payments p WHERE p.organization_id = tenant
                    UNION ALL
                    SELECT i.id, i.created_by, i.created_at, 'sales_invoices',
                           jsonb_build_object(
                               'invoice_no', i.invoice_no, 'invoice_date', i.invoice_date,
                               'amount', i.grand_total::text, 'currency', trim(i.currency), 'status', s.status_key
                           )
                    FROM app.sales_invoices i
                    LEFT JOIN app.status_definitions s ON s.organization_id = tenant AND s.id = i.status_id
                    WHERE i.organization_id = tenant
                    UNION ALL
                    SELECT i.id, (
                               SELECT h.changed_by FROM app.status_history h
                               WHERE h.organization_id = tenant AND h.module_key = 'purchasing'
                                 AND h.entity_type = 'purchase_invoice' AND h.entity_id = i.id
                                 AND h.from_status_id IS NULL
                               ORDER BY h.changed_at, h.id LIMIT 1
                           ), i.created_at, 'purchase_invoices',
                           jsonb_build_object(
                               'invoice_no', i.purchase_invoice_no, 'invoice_date', i.invoice_date,
                               'amount', i.grand_total::text, 'currency', trim(i.currency), 'status', s.status_key
                           )
                    FROM app.purchase_invoices i
                    LEFT JOIN app.status_definitions s ON s.organization_id = tenant AND s.id = i.status_id
                    WHERE i.organization_id = tenant
                ) records
                WHERE NOT EXISTS (
                    SELECT 1 FROM app.audit_logs a
                    WHERE a.organization_id = tenant AND a.entity_type = records.entity_type
                      AND a.entity_id = records.id AND a.action IN ('create', 'existing')
                );

                INSERT INTO app.audit_logs (
                    organization_id, actor_user_id, action, entity_type, entity_id,
                    created_at, before_data, after_data, request_id
                )
                SELECT tenant, h.changed_by, 'status_change', h.entity_type || 's', h.entity_id,
                       h.changed_at, jsonb_build_object('status', source_status.status_key),
                       jsonb_build_object('status', target_status.status_key, 'invoice_no',
                           coalesce(sales.invoice_no, purchase.purchase_invoice_no)),
                       'financial-audit-backfill'
                FROM app.status_history h
                JOIN app.status_definitions target_status ON target_status.organization_id = tenant AND target_status.id = h.to_status_id
                JOIN app.status_definitions source_status ON source_status.organization_id = tenant AND source_status.id = h.from_status_id
                LEFT JOIN app.sales_invoices sales ON h.entity_type = 'sales_invoice'
                    AND sales.organization_id = tenant AND sales.id = h.entity_id
                LEFT JOIN app.purchase_invoices purchase ON h.entity_type = 'purchase_invoice'
                    AND purchase.organization_id = tenant AND purchase.id = h.entity_id
                WHERE h.organization_id = tenant AND h.entity_type IN ('sales_invoice', 'purchase_invoice')
                  AND h.from_status_id <> h.to_status_id
                  AND NOT EXISTS (
                      SELECT 1 FROM app.audit_logs a
                      WHERE a.organization_id = tenant AND a.entity_type = h.entity_type || 's'
                        AND a.entity_id = h.entity_id AND a.action = 'status_change'
                        AND a.created_at = h.changed_at AND a.after_data->>'status' = target_status.status_key
                  );
            END LOOP;
            PERFORM set_config('app.current_organization_id', coalesce(previous_tenant, ''), true);
        END $$;
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM app.audit_logs WHERE request_id = 'financial-audit-backfill'")
