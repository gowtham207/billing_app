-- Seed fictional client-demo records for the existing TechnologyPeak workspace.
-- Run with psql -v ON_ERROR_STOP=1. Pass -v dry_run=1 to verify and roll back.
BEGIN;

CREATE TEMP TABLE demo_target ON COMMIT DROP AS
SELECT id, default_currency
FROM app.organizations
WHERE archived_at IS NULL
  AND 'technologypeak' IN (
    regexp_replace(lower(display_name), '[^a-z0-9]', '', 'g'),
    regexp_replace(lower(code), '[^a-z0-9]', '', 'g')
  );

DO $$
DECLARE tenant uuid;
BEGIN
  SELECT id INTO STRICT tenant FROM demo_target;
  PERFORM pg_advisory_xact_lock(hashtext('technologypeak-client-demo'), hashtext(tenant::text));
  PERFORM set_config('app.current_organization_id', tenant::text, true);
EXCEPTION
  WHEN no_data_found OR too_many_rows THEN
    RAISE EXCEPTION 'Expected exactly one non-archived TechnologyPeak organization';
END $$;

INSERT INTO app.customers (organization_id, customer_code, display_name, email)
SELECT t.id, d.code, d.name, lower(d.code) || '@example.test'
FROM demo_target t CROSS JOIN (VALUES
  ('DEMO-C01', '[Demo] Oakline Retail'), ('DEMO-C02', '[Demo] Harbor Office Supply'),
  ('DEMO-C03', '[Demo] Bluebird Services'), ('DEMO-C04', '[Demo] Cedar Workshop'),
  ('DEMO-C05', '[Demo] Juniper Traders'), ('DEMO-C06', '[Demo] Maple Design Studio'),
  ('DEMO-C07', '[Demo] Birch Distribution'), ('DEMO-C08', '[Demo] Elm Stationery')
) d(code, name)
ON CONFLICT (organization_id, customer_code) DO NOTHING;

INSERT INTO app.suppliers (organization_id, supplier_code, name, email)
SELECT t.id, d.code, d.name, lower(d.code) || '@example.test'
FROM demo_target t CROSS JOIN (VALUES
  ('DEMO-S01', '[Demo] Oakline Packaging'), ('DEMO-S02', '[Demo] Harbor Logistics'),
  ('DEMO-S03', '[Demo] Cedar Office Products'), ('DEMO-S04', '[Demo] Elm Wholesale')
) d(code, name)
ON CONFLICT (organization_id, supplier_code) DO NOTHING;

INSERT INTO app.units (organization_id, name, symbol, decimal_places)
SELECT id, '[Demo] Each', 'demo-ea', 0 FROM demo_target
ON CONFLICT DO NOTHING;

INSERT INTO app.products (organization_id, unit_id, sku, name, purchase_price, selling_price, reorder_level)
SELECT t.id, u.id, p.sku, p.name, p.cost, p.price, p.reorder
FROM demo_target t JOIN app.units u ON u.organization_id = t.id AND u.symbol = 'demo-ea'
CROSS JOIN (VALUES
  ('DEMO-P01', '[Demo] A4 paper box', 900, 1250, 12),
  ('DEMO-P02', '[Demo] Shipping carton pack', 310, 475, 10),
  ('DEMO-P03', '[Demo] Thermal label roll', 145, 220, 20),
  ('DEMO-P04', '[Demo] Desk organizer', 440, 675, 8),
  ('DEMO-P05', '[Demo] Barcode scanner', 2400, 3500, 5),
  ('DEMO-P06', '[Demo] Document folder pack', 115, 190, 15)
) p(sku, name, cost, price, reorder)
ON CONFLICT (organization_id, sku) DO NOTHING;

INSERT INTO app.warehouses (organization_id, code, name)
SELECT id, 'DEMO-W01', '[Demo] Central warehouse' FROM demo_target
ON CONFLICT (organization_id, code) DO NOTHING;

WITH opening_balances AS (
INSERT INTO app.stock_balances (organization_id, warehouse_id, product_id, quantity_on_hand, average_cost)
SELECT t.id, w.id, p.id, d.quantity, p.purchase_price
FROM demo_target t
JOIN app.warehouses w ON w.organization_id = t.id AND w.code = 'DEMO-W01'
JOIN app.products p ON p.organization_id = t.id
JOIN (VALUES ('DEMO-P01', 48), ('DEMO-P02', 35), ('DEMO-P03', 8),
             ('DEMO-P04', 16), ('DEMO-P05', 3), ('DEMO-P06', 72)) d(sku, quantity) ON d.sku = p.sku
ON CONFLICT DO NOTHING
RETURNING organization_id, warehouse_id, product_id, quantity_on_hand, average_cost
)
INSERT INTO app.stock_movements
  (organization_id, warehouse_id, product_id, movement_type, quantity_delta, unit_cost, source_type, notes)
SELECT organization_id, warehouse_id, product_id, 'opening', quantity_on_hand, average_cost,
       'opening', 'Fictional client demo opening stock'
FROM opening_balances;

INSERT INTO app.expense_categories (organization_id, name)
SELECT t.id, d.name FROM demo_target t
CROSS JOIN (VALUES ('[Demo] Freight'), ('[Demo] Utilities'), ('[Demo] Supplies')) d(name)
ON CONFLICT (organization_id, name) DO NOTHING;

INSERT INTO app.expenses (organization_id, category_id, expense_no, expense_date, amount, currency, vendor_name, description)
SELECT t.id, c.id, d.code, CURRENT_DATE - d.days_ago, d.amount, t.default_currency, d.vendor, d.description
FROM demo_target t JOIN app.expense_categories c ON c.organization_id = t.id
JOIN (VALUES
  ('DEMO-EXP01', '[Demo] Freight', 2, 2400, '[Demo] Harbor Logistics', 'Sample local delivery'),
  ('DEMO-EXP02', '[Demo] Utilities', 7, 3200, '[Demo] Cedar Utilities', 'Sample warehouse electricity'),
  ('DEMO-EXP03', '[Demo] Supplies', 9, 1150, '[Demo] Oakline Packaging', 'Sample packing material'),
  ('DEMO-EXP04', '[Demo] Supplies', 13, 810, '[Demo] Elm Wholesale', 'Sample office supplies')
) d(code, category, days_ago, amount, vendor, description) ON d.category = c.name
ON CONFLICT (organization_id, expense_no) DO NOTHING;

WITH samples AS (
  SELECT t.id AS organization_id, t.default_currency, c.id AS customer_id,
         p.id AS product_id, p.name, p.selling_price, d.quantity, d.code
  FROM demo_target t
  JOIN app.customers c ON c.organization_id = t.id
  JOIN (VALUES
    ('DEMO-Q01', 'DEMO-C01', 'DEMO-P01', 10), ('DEMO-Q02', 'DEMO-C02', 'DEMO-P02', 25),
    ('DEMO-Q03', 'DEMO-C03', 'DEMO-P05', 4), ('DEMO-Q04', 'DEMO-C04', 'DEMO-P03', 15)
  ) d(code, customer_code, sku, quantity) ON d.customer_code = c.customer_code
  JOIN app.products p ON p.organization_id = t.id AND p.sku = d.sku
), new_quotes AS (
  INSERT INTO app.quotations (organization_id, customer_id, quotation_no, valid_until, currency, subtotal, grand_total, notes)
  SELECT organization_id, customer_id, code, CURRENT_DATE + 21, default_currency,
         quantity * selling_price, quantity * selling_price, 'Fictional client demo quotation'
  FROM samples
  ON CONFLICT (organization_id, quotation_no) DO NOTHING
  RETURNING id, organization_id, quotation_no
)
INSERT INTO app.quotation_items (organization_id, quotation_id, product_id, description, quantity, unit_price, line_total)
SELECT q.organization_id, q.id, s.product_id, s.name, s.quantity, s.selling_price, s.quantity * s.selling_price
FROM new_quotes q JOIN samples s ON s.organization_id = q.organization_id AND s.code = q.quotation_no;

SELECT
  (SELECT count(*) FROM app.customers c JOIN demo_target t ON t.id = c.organization_id WHERE c.customer_code ~ '^DEMO-C0[1-8]$') AS customers,
  (SELECT count(*) FROM app.suppliers s JOIN demo_target t ON t.id = s.organization_id WHERE s.supplier_code ~ '^DEMO-S0[1-4]$') AS suppliers,
  (SELECT count(*) FROM app.products p JOIN demo_target t ON t.id = p.organization_id WHERE p.sku ~ '^DEMO-P0[1-6]$') AS products,
  (SELECT count(*) FROM app.stock_balances b JOIN app.warehouses w ON w.id = b.warehouse_id JOIN demo_target t ON t.id = b.organization_id WHERE w.code = 'DEMO-W01') AS stock_balances,
  (SELECT count(*) FROM app.expenses e JOIN demo_target t ON t.id = e.organization_id WHERE e.expense_no ~ '^DEMO-EXP0[1-4]$') AS expenses,
  (SELECT count(*) FROM app.quotations q JOIN demo_target t ON t.id = q.organization_id WHERE q.quotation_no ~ '^DEMO-Q0[1-4]$') AS quotations;

\if :{?dry_run}
ROLLBACK;
\else
COMMIT;
\endif
