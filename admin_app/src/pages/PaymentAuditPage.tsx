import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { adminApi, apiError, type FinancialAuditEntry, type FinancialAuditSnapshot } from '@/api'
import { Button, DataTable, Modal, PageHeader, StatusBadge } from '@/ui'

const recordTypes = {
  payments: 'Payment',
  sales_invoices: 'Sales bill',
  purchase_invoices: 'Supplier bill',
}

const actions: Record<string, string> = {
  existing: 'Existing record',
  create: 'Created',
  update: 'Updated',
  status_change: 'Status changed',
  allocate: 'Allocated',
  refund: 'Refunded',
  delete: 'Deleted',
}

function snapshot(entry: FinancialAuditEntry) {
  return entry.after ?? entry.before
}

function recordNumber(entry: FinancialAuditEntry) {
  const details = snapshot(entry)
  return details?.payment_no ?? details?.invoice_no ?? entry.entity_id ?? '—'
}

function amount(details: FinancialAuditSnapshot | null) {
  return details?.amount && details.currency ? `${details.currency} ${details.amount}` : '—'
}

export function PaymentAuditPage() {
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<{ organization_id?: string; entity_type?: string; action?: string }>({})
  const [selected, setSelected] = useState<FinancialAuditEntry | null>(null)
  const organizations = useQuery({ queryKey: ['admin-orgs'], queryFn: () => adminApi.organizations() })
  const audit = useQuery({
    queryKey: ['admin-payment-audit', page, filters],
    queryFn: () => adminApi.paymentAudit(page, filters),
  })
  const pageCount = Math.max(1, Math.ceil((audit.data?.total ?? 0) / (audit.data?.page_size ?? 25)))

  function changeFilter(key: keyof typeof filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value || undefined }))
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Payment and bill audit log" subtitle="Review customer payments, supplier payments, sales bills, and supplier bills." />
      <div className="flex flex-wrap gap-2">
        <select aria-label="Filter by organization" className="control px-3 py-2 text-sm" value={filters.organization_id ?? ''} onChange={(event) => changeFilter('organization_id', event.target.value)}>
          <option value="">All organizations</option>
          {organizations.data?.items.map((org) => <option key={org.id} value={org.id}>{org.display_name}</option>)}
        </select>
        <select aria-label="Filter by record type" className="control px-3 py-2 text-sm" value={filters.entity_type ?? ''} onChange={(event) => changeFilter('entity_type', event.target.value)}>
          <option value="">All record types</option>
          {Object.entries(recordTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Filter by action" className="control px-3 py-2 text-sm" value={filters.action ?? ''} onChange={(event) => changeFilter('action', event.target.value)}>
          <option value="">All actions</option>
          {Object.entries(actions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {organizations.isError && <p role="alert" className="text-sm text-danger">{apiError(organizations.error)}</p>}
      <DataTable
        rows={audit.data?.items ?? []}
        empty={audit.isError ? apiError(audit.error) : audit.isPending ? 'Loading audit entries…' : 'No audit entries found.'}
        rowKey={(entry) => entry.id}
        columns={[
          { key: 'date', label: 'Date and time', render: (entry) => new Date(entry.created_at).toLocaleString() },
          { key: 'organization', label: 'Organization', render: (entry) => entry.organization_name ?? '—' },
          { key: 'record', label: 'Record', render: (entry) => <><div>{recordNumber(entry)}</div><div className="text-xs text-muted">{recordTypes[entry.entity_type]}</div></> },
          { key: 'action', label: 'Action', render: (entry) => actions[entry.action] ?? entry.action },
          { key: 'amount', label: 'Amount', render: (entry) => amount(snapshot(entry)) },
          { key: 'actor', label: 'User', render: (entry) => entry.actor_email ?? '—' },
          { key: 'details', label: '', render: (entry) => <Button variant="ghost" onClick={() => setSelected(entry)}>View details</Button> },
        ]}
      />
      {(page > 1 || pageCount > 1) && <div className="flex items-center justify-end gap-3 text-sm">
        <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page} of {Math.max(page, pageCount)}</span>
        <Button variant="secondary" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</Button>
      </div>}
      <Modal title={selected ? recordNumber(selected) : 'Audit details'} open={selected !== null} onClose={() => setSelected(null)}>
        {selected && <AuditDetails entry={selected} />}
      </Modal>
    </div>
  )
}

function AuditDetails({ entry }: { entry: FinancialAuditEntry }) {
  const details = snapshot(entry)
  const allocations = entry.action === 'allocate' ? entry.after?.allocations : entry.before?.allocations
  const previousAmount = amount(entry.before)
  const currentAmount = amount(details)

  return (
    <div className="space-y-3 text-sm">
      {entry.action === 'existing' && <p className="text-muted">This snapshot shows the record as it appeared when it was added to the audit log.</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="text-muted">Action</dt><dd>{actions[entry.action] ?? entry.action}</dd>
        <dt className="text-muted">Date and time</dt><dd>{new Date(entry.created_at).toLocaleString()}</dd>
        <dt className="text-muted">Record ID</dt><dd className="break-all">{entry.entity_id ?? '—'}</dd>
        <dt className="text-muted">Organization</dt><dd>{entry.organization_name ?? '—'}</dd>
        <dt className="text-muted">User</dt><dd className="break-all">{entry.actor_email ?? '—'}</dd>
        {(details?.payment_date || details?.invoice_date) && <><dt className="text-muted">Record date</dt><dd>{details.payment_date ?? details.invoice_date}</dd></>}
        {details?.direction && <><dt className="text-muted">Direction</dt><dd>{details.direction === 'in' ? 'Customer payment' : 'Supplier payment'}</dd></>}
        {currentAmount !== '—' && <><dt className="text-muted">Amount</dt><dd>{previousAmount !== '—' && previousAmount !== currentAmount ? `${previousAmount} → ` : ''}{currentAmount}</dd></>}
        {details?.status && <><dt className="text-muted">Status</dt><dd className="flex flex-wrap items-center gap-2">{entry.before?.status && entry.before.status !== details.status && <><StatusBadge value={entry.before.status} /><span>→</span></>}<StatusBadge value={details.status} /></dd></>}
        {details?.reference_no && <><dt className="text-muted">Reference</dt><dd>{details.reference_no}</dd></>}
        {details?.customer_id && <><dt className="text-muted">Customer ID</dt><dd className="break-all">{details.customer_id}</dd></>}
        {details?.supplier_id && <><dt className="text-muted">Supplier ID</dt><dd className="break-all">{details.supplier_id}</dd></>}
        {details?.replacement_id && <><dt className="text-muted">Replacement ID</dt><dd className="break-all">{details.replacement_id}</dd></>}
      </dl>
      {!!allocations?.length && <div className="border-t border-line pt-3">
        <h3 className="mb-2 font-semibold">{entry.action === 'allocate' ? 'Applied to bills' : 'Reversed allocations'}</h3>
        <ul className="space-y-2">
          {allocations.map((allocation) => {
            const id = allocation.invoice_id ?? allocation.purchase_invoice_id
            return <li key={id} className="flex flex-wrap justify-between gap-2"><span className="break-all text-muted" title={id}>{allocation.invoice_no ?? id}</span><span>{details?.currency} {allocation.amount}</span></li>
          })}
        </ul>
      </div>}
    </div>
  )
}
