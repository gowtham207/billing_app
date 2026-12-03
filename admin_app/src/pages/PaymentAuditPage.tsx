import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { adminApi, apiError, type PaymentDeletion } from '@/api'
import { Button, DataTable, Modal, PageHeader, StatusBadge } from '@/ui'

function amount(value: string, currency: string) {
  return currency + ' ' + value
}

export function PaymentAuditPage() {
  const [page, setPage] = useState(1)
  const [organizationId, setOrganizationId] = useState('')
  const [selected, setSelected] = useState<PaymentDeletion | null>(null)
  const organizations = useQuery({ queryKey: ['admin-orgs'], queryFn: () => adminApi.organizations() })
  const audit = useQuery({
    queryKey: ['admin-payment-deletions', page, organizationId],
    queryFn: () => adminApi.paymentDeletions(page, organizationId),
  })
  const pageCount = Math.max(1, Math.ceil((audit.data?.total ?? 0) / (audit.data?.page_size ?? 25)))
  const payment = selected?.payment

  return (
    <div className="space-y-4">
      <PageHeader title="Payment audit log" subtitle="Review deleted customer payments and the invoice allocations reversed by each deletion.">
        <select
          aria-label="Filter by organization"
          className="control px-3 py-2 text-sm"
          value={organizationId}
          onChange={(event) => { setOrganizationId(event.target.value); setPage(1) }}
        >
          <option value="">All organizations</option>
          {organizations.data?.items.map((org) => <option key={org.id} value={org.id}>{org.display_name}</option>)}
        </select>
      </PageHeader>
      <DataTable
        rows={audit.data?.items ?? []}
        empty={audit.isError ? apiError(audit.error) : audit.isPending ? 'Loading payment deletions…' : 'No payment deletions found.'}
        rowKey={(entry) => entry.id}
        columns={[
          { key: 'date', label: 'Deleted at', render: (entry) => new Date(entry.deleted_at).toLocaleString() },
          { key: 'organization', label: 'Organization', render: (entry) => entry.organization_name ?? '—' },
          { key: 'payment', label: 'Payment', render: (entry) => entry.payment?.payment_no ?? entry.payment_id ?? '—' },
          { key: 'amount', label: 'Amount', render: (entry) => entry.payment ? amount(entry.payment.amount, entry.payment.currency) : '—' },
          { key: 'actor', label: 'Deleted by', render: (entry) => entry.actor_email ?? '—' },
          { key: 'details', label: '', render: (entry) => <Button variant="ghost" onClick={() => setSelected(entry)}>View details</Button> },
        ]}
      />
      {(page > 1 || pageCount > 1) && <div className="flex items-center justify-end gap-3 text-sm">
        <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page} of {Math.max(page, pageCount)}</span>
        <Button variant="secondary" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</Button>
      </div>}
      <Modal title={payment ? 'Deleted payment ' + payment.payment_no : 'Payment deletion details'} open={selected !== null} onClose={() => setSelected(null)}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Payment ID</dt><dd className="break-all">{selected?.payment_id ?? '—'}</dd>
          <dt className="text-muted">Organization</dt><dd>{selected?.organization_name ?? '—'}</dd>
          <dt className="text-muted">Deleted by</dt><dd className="break-all">{selected?.actor_email ?? '—'}</dd>
          {payment && <>
            <dt className="text-muted">Payment date</dt><dd>{payment.payment_date}</dd>
            <dt className="text-muted">Amount</dt><dd>{amount(payment.amount, payment.currency)}</dd>
            <dt className="text-muted">Status at deletion</dt><dd><StatusBadge value={payment.status} /></dd>
            <dt className="text-muted">Reference</dt><dd>{payment.reference_no || '—'}</dd>
            <dt className="text-muted">Customer ID</dt><dd className="break-all">{payment.customer_id}</dd>
          </>}
        </dl>
        {payment && <div className="mt-4 border-t border-line pt-3 text-sm">
          <h3 className="mb-2 font-semibold">Reversed invoice allocations</h3>
          {payment.allocations.length ? <ul className="space-y-2">
            {payment.allocations.map((allocation) => {
              const id = allocation.invoice_id ?? allocation.purchase_invoice_id
              return <li key={id} className="flex flex-wrap justify-between gap-2"><span className="break-all text-muted" title={id}>{allocation.invoice_no ?? id}</span><span>{amount(allocation.amount, payment.currency)}</span></li>
            })}
          </ul> : <p className="text-muted">This payment had no invoice allocations.</p>}
        </div>}
      </Modal>
    </div>
  )
}
