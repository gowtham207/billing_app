import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button, ConfirmDialog, Modal, PageHeader, StatusBadge, TextArea, useToast } from '@/components/common/ui'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { customerService } from '@/services/customer.service'
import type { Customer } from '@/types/api'
import { formatInr } from '@/utils/money'
import { blankCustomer, CustomerFormFields, saveCustomer, type CustomerForm } from '@/features/crm/customers/customerForm'

export function CustomersPage() {
  const session = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('customer')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState<CustomerForm>(blankCustomer())
  const [removeId, setRemoveId] = useState<string | null>(null)
  const customers = useQuery({
    queryKey: ['customers', q, status, page],
    queryFn: () => customerService.list({ q, page, page_size: 20, is_active: status === '' ? undefined : status === 'active' }),
  })
  const save = useMutation({
    mutationFn: () => saveCustomer(form, editing?.id),
    onSuccess: (customer) => {
      toast('Customer saved')
      setOpen(false)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      queryClient.invalidateQueries({ queryKey: ['customer', customer.id] })
      queryClient.invalidateQueries({ queryKey: ['customer-addresses', customer.id] })
      setParams({ customer: customer.id })
    },
    onError: (error) => toast(apiError(error), 'error'),
  })

  const rows = customers.data?.items ?? []
  return (
    <div>
      <PageHeader title="Customers" subtitle="Open a customer to see contact details, addresses, and notes.">
        <Button variant="secondary" onClick={() => exportCustomers(rows)}>Export customers</Button>
        {session.can('customers.create') ? <Button onClick={() => { setEditing(null); setForm(blankCustomer()); setOpen(true) }}>Add customer</Button> : null}
      </PageHeader>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="control px-3 py-2 text-sm" aria-label="Search customers" placeholder="Search customers" value={q} onChange={(event) => { setQ(event.target.value); setPage(1) }} />
        <select className="control px-3 py-2 text-sm" aria-label="Customer status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      <div className={`grid items-start gap-4 ${selectedId ? 'xl:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]' : ''}`}>
      <div className="panel min-w-0 overflow-hidden">
      <div className="data-table">
        <table className="min-w-full text-left text-sm">
          <thead className="text-muted"><tr>{['Name', 'Code', 'Mobile', 'GSTIN', 'Type', 'Status', ''].map((heading) => <th key={heading} className="px-3 py-2 font-medium">{heading}</th>)}</tr></thead>
          <tbody>
            {rows.map((customer) => (
              <tr key={customer.id} className={`border-t border-line ${selectedId === customer.id ? 'bg-brand/10' : ''}`}>
                <td className="px-3 py-2">
                  <Link className="font-semibold text-brand hover:underline" to={`?customer=${customer.id}`} aria-current={selectedId === customer.id ? 'true' : undefined}>{customer.display_name}</Link>
                  {customer.email ? <span className="block text-xs text-muted">{customer.email}</span> : null}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{customer.customer_code}</td>
                <td className="px-3 py-2">{customer.phone || '—'}</td>
                <td className="px-3 py-2">{customer.tax_registration_no || '—'}</td>
                <td className="px-3 py-2 capitalize">{customer.customer_type}</td>
                <td className="px-3 py-2"><StatusBadge value={customer.is_active ? 'Active' : 'Inactive'} /></td>
                <td className="px-3 py-2 text-right">
                  {session.can('customers.update') ? <Button variant="ghost" onClick={() => { setEditing(customer); setForm({ ...blankCustomer(), ...customer, customer_type: customer.customer_type, email: customer.email ?? '', phone: customer.phone ?? '', tax_registration_no: customer.tax_registration_no ?? '' }); setOpen(true) }}>Edit</Button> : null}
                  {session.can('customers.delete') ? <Button variant="ghost" onClick={() => setRemoveId(customer.id)}>Delete</Button> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="p-6 text-sm text-muted">{customers.isLoading ? 'Loading customers…' : customers.isError ? apiError(customers.error) : 'No customers match this search.'}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-sm">
        <span>{rows.length ? `Showing ${(page - 1) * 20 + 1}–${(page - 1) * 20 + rows.length} of ${customers.data?.total}` : '0 customers'}</span>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
          <Button variant="secondary" disabled={(customers.data?.page ?? 1) * (customers.data?.page_size ?? 20) >= (customers.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>Next</Button>
        </div>
      </div>
      </div>
      {selectedId ? <CustomerPreview id={selectedId} close={() => setParams({})} /> : null}
      </div>
      <Modal title={editing ? 'Edit customer' : 'Add customer'} open={open} onClose={() => setOpen(false)}>
        <CustomerFormFields form={form} onChange={setForm} pending={save.isPending} submitLabel="Save customer" onSubmit={(event) => { event.preventDefault(); save.mutate() }} />
      </Modal>
      <ConfirmDialog open={Boolean(removeId)} title="Delete customer" message="This removes the customer when the server allows it." onClose={() => setRemoveId(null)} onConfirm={() => {
        if (!removeId) return
        customerService.remove(removeId).then(() => {
          toast('Customer deleted')
          queryClient.invalidateQueries({ queryKey: ['customers'] })
          if (selectedId === removeId) setParams({})
        }).catch((error) => toast(apiError(error), 'error')).finally(() => setRemoveId(null))
      }} />
    </div>
  )
}

function CustomerActions({ id }: { id: string }) {
  return <div className="flex flex-wrap gap-2">
    <Link className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-(--on-brand) hover:brightness-95" to={`/crm/opportunities?customer=${id}`}>New opportunity</Link>
    <Link className="control px-3 py-2 text-sm font-semibold hover:bg-brand/10" to={`/crm/activities?customer=${id}`}>Log activity</Link>
  </div>
}

function CustomerPreview({ id, close }: { id: string; close: () => void }) {
  const session = useSession()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (window.matchMedia('(max-width: 1279px)').matches) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [id])
  const customer = useQuery({ queryKey: ['customer', id], queryFn: () => customerService.get(id) })
  const addresses = useQuery({ queryKey: ['customer-addresses', id], queryFn: () => customerService.addresses(id), enabled: Boolean(customer.data) })
  const balances = useQuery({ queryKey: ['customer-outstanding', id], queryFn: () => customerService.outstanding(id), enabled: Boolean(customer.data) && session.can('billing.read') })
  const data = customer.data
  const address = addresses.data?.find((item) => item.is_default) ?? addresses.data?.[0]
  return <aside ref={panel} aria-label="Customer details" className="panel scroll-mt-16 space-y-4 p-4 max-xl:order-first">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="font-mono text-xs text-brand">{data?.customer_code}</p>
        <h2 className="break-words font-display text-lg font-semibold">{data?.display_name ?? 'Customer details'}</h2>
        {data ? <StatusBadge value={data.is_active ? 'Active' : 'Inactive'} /> : null}
      </div>
      <Button variant="ghost" onClick={close}>Close</Button>
    </div>
    {data ? <>
      {session.can('billing.read') ? <dl className="grid grid-cols-2 gap-2 rounded-lg bg-(--surface-low) p-3">
        <Fact label="Total billed" value={balances.data?.billed == null ? null : formatInr(balances.data.billed)} />
        <Fact label="Open balance" value={balances.data?.outstanding == null ? null : formatInr(balances.data.outstanding)} />
      </dl> : null}
      <dl className="space-y-2 break-words">
        <Fact label="Email" value={data.email} />
        <Fact label="Mobile" value={data.phone} />
        <Fact label="Address" value={address ? [address.line1, address.line2, address.city, address.state_region, address.postal_code].filter(Boolean).join(', ') : null} />
      </dl>
      <div className="space-y-3 border-t border-line pt-3">
        {session.can('crm.write') ? <CustomerActions id={id} /> : null}
        <Link className="text-sm font-semibold text-brand hover:underline" to={`/crm/customers/${id}`}>View full details</Link>
      </div>
    </> : <p className="text-sm text-muted">{customer.isError ? apiError(customer.error) : 'Loading customer…'}</p>}
  </aside>
}

function exportCustomers(rows: Customer[]) {
  const header = ['name', 'code', 'email', 'phone', 'gstin', 'type', 'status']
  const lines = rows.map((row) => [row.display_name, row.customer_code, row.email ?? '', row.phone ?? '', row.tax_registration_no ?? '', row.customer_type, row.is_active ? 'active' : 'inactive'].join(','))
  const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'customers.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export function CustomerDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const session = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<CustomerForm>(blankCustomer())
  const [note, setNote] = useState('')
  const customer = useQuery({ queryKey: ['customer', id], queryFn: () => customerService.get(id) })
  const addresses = useQuery({ queryKey: ['customer-addresses', id], queryFn: () => customerService.addresses(id) })
  const notes = useQuery({ queryKey: ['customer-notes', id], queryFn: () => customerService.notes(id) })
  const outstanding = useQuery({ queryKey: ['customer-outstanding', id], queryFn: () => customerService.outstanding(id) })
  const save = useMutation({
    mutationFn: () => saveCustomer(form, id),
    onSuccess: () => {
      toast('Customer saved')
      setEditing(false)
      queryClient.invalidateQueries({ queryKey: ['customer', id] })
      queryClient.invalidateQueries({ queryKey: ['customer-addresses', id] })
      queryClient.invalidateQueries({ queryKey: ['customer-notes', id] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (error) => toast(apiError(error), 'error'),
  })
  const data = customer.data
  const canWrite = session.can('customers.update')
  if (customer.isError) return <p className="text-sm text-danger">This customer could not be loaded.</p>
  if (!data) return <p className="text-sm text-muted">Loading customer…</p>
  const owed = formatInr(String(outstanding.data?.outstanding ?? data.opening_balance))

  return (
    <div className="space-y-4">
      <PageHeader title={data.display_name} subtitle={data.customer_code}>
        <StatusBadge value={data.is_active ? 'Active' : 'Inactive'} />
        {canWrite ? <Button onClick={() => { setForm({ ...blankCustomer(), display_name: data.display_name, customer_code: data.customer_code, customer_type: data.customer_type, email: data.email ?? '', phone: data.phone ?? '', tax_registration_no: data.tax_registration_no ?? '', is_active: data.is_active }); setEditing(true) }}>Edit customer</Button> : null}
        <Button variant="secondary" onClick={() => navigate('/crm/customers')}>Back</Button>
      </PageHeader>
      {session.can('crm.write') ? <CustomerActions id={id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Summary label="Outstanding" value={owed} />
        <Summary label="Type" value={data.customer_type === 'business' ? 'Business' : 'Individual'} />
        <Summary label="Credit limit" value={formatInr(data.credit_limit)} />
        <Summary label="Opening balance" value={formatInr(data.opening_balance)} />
      </div>
      <section className="panel p-4">
        <h2 className="mb-3 text-sm font-semibold">Contact</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label="Email" value={data.email} />
          <Fact label="Mobile" value={data.phone} />
          <Fact label="GSTIN" value={data.tax_registration_no} />
          <Fact label="Legal name" value={data.legal_name} />
          <Fact label="Customer code" value={data.customer_code} />
          <Fact label="Status" value={data.is_active ? 'Active' : 'Inactive'} />
        </dl>
      </section>
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel flex min-h-64 flex-col p-4">
          <h2 className="mb-3 text-sm font-semibold">Addresses</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {(addresses.data ?? []).map((item) => (
              <article key={item.id} className="rounded-lg border border-line p-3 text-sm">
                <p className="mb-1 text-xs font-medium tracking-wide text-muted uppercase">{item.address_type}</p>
                <p>{item.line1}</p>
                {item.line2 ? <p>{item.line2}</p> : null}
                <p>{[item.city, item.state_region, item.postal_code].filter(Boolean).join(', ') || '—'}</p>
              </article>
            ))}
          </div>
          {(addresses.data ?? []).length === 0 ? <p className="text-sm text-muted">No saved addresses.</p> : null}
        </section>
        <section className="panel flex min-h-64 flex-col p-4">
          <h2 className="mb-3 text-sm font-semibold">Notes</h2>
          <div className="mb-3 space-y-2">
            {(notes.data ?? []).map((item) => (
              <article key={item.id} className="rounded-lg border border-line p-3 text-sm">
                <p className="whitespace-pre-wrap">{item.note}</p>
                <p className="mt-1 text-xs text-muted">{item.created_at ? new Date(item.created_at).toLocaleString() : ''}</p>
              </article>
            ))}
            {(notes.data ?? []).length === 0 ? <p className="text-sm text-muted">No notes yet.</p> : null}
          </div>
          {canWrite ? (
            <form className="mt-auto grid gap-2" onSubmit={async (event) => {
              event.preventDefault()
              if (!note.trim()) return
              try {
                await customerService.addNote(id, note.trim())
                setNote('')
                queryClient.invalidateQueries({ queryKey: ['customer-notes', id] })
              } catch (error) {
                toast(apiError(error), 'error')
              }
            }}>
              <TextArea label="Add a note" value={note} onChange={(event) => setNote(event.target.value)} />
              <div><Button type="submit">Save note</Button></div>
            </form>
          ) : null}
        </section>
      </div>
      <Modal title="Edit customer" open={editing} onClose={() => setEditing(false)} wide>
        <CustomerFormFields form={form} onChange={setForm} pending={save.isPending} submitLabel="Save customer" onSubmit={(event) => { event.preventDefault(); save.mutate() }} />
      </Modal>
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm">{value || '—'}</dd>
    </div>
  )
}
