import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Eye, Plus, Search, Trash2, Zap } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, ConfirmDialog, Field, Modal, PageHeader, SelectField, StatusBadge, TextArea, useToast } from '@/components/common/ui'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { billingService, invoiceService, invoiceTemplate, isStitchInvoiceLayout, paymentService, type InvoiceProduct } from '@/services/billing.service'
import { customerService } from '@/services/customer.service'
import { crmService } from '@/services/crm.service'
import { inventoryService, productService } from '@/services/inventory.service'
import { organizationService } from '@/services/organization.service'
import type { BillingSnapshot, GstLine, Invoice, PartyAddress } from '@/types/api'
import { CustomerSelect } from '@/features/crm/customers/CustomerSelect'
import { billingLogo, readExtras } from '@/features/billing/extras'
import { hasInvoiceAddress, hasSeparateShipping } from '@/features/billing/invoiceAddresses'
import { downloadPdfBlob, downloadSheet, printSheet } from '@/features/billing/printSheet'
import { readBillPrintFormat } from '@/features/billing/printPreferences'
import { ThermalBill } from '@/features/billing/ThermalBill'
import { buildTaxInvoice, TaxInvoiceSheet, type TaxInvoiceLine } from '@/features/billing/TaxInvoiceSheet'
import { paiseFields, previewGst } from '@/utils/gst'
import { formatInr, fromPaise, toPaise } from '@/utils/money'
import { upiPayUri } from '@/utils/upi'
import { whatsAppInvoiceUrl } from '@/utils/whatsapp'
import './InvoiceEditor.css'

const emptyParty = (): PartyAddress => ({ name: '', line1: '', line2: '', city: '', district: '', state: '', postal_code: '', country: 'IN', gstin: '', phone: '', email: '' })

type DraftLine = {
  product_id: string
  description: string
  sku: string
  hsn: string
  quantity: string
  unit: string
  unit_price: string
  discount: string
  gst_rate: number
  exempt: boolean
  warehouse_id: string
}

function blankLine(): DraftLine {
  return { product_id: '', description: '', sku: '', hsn: '', quantity: '1', unit: '', unit_price: '0', discount: '0', gst_rate: 18, exempt: false, warehouse_id: '' }
}

export function InvoicesPage() {
  const session = useSession()
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: () => invoiceService.list() })
  const customers = useQuery({ queryKey: ['customers-all'], queryFn: () => customerService.list({ page_size: 100 }) })
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: crmService.statuses })
  const [customerId, setCustomerId] = useState('')
  const [status, setStatus] = useState('')
  const rows = (invoices.data?.items ?? [])
    .filter((invoice) => (!customerId || invoice.customer_id === customerId) && (!status || invoice.status_id === status) && (!session.branchId || invoice.branch_id === session.branchId))
    .map((invoice) => {
      const customer = customers.data?.items.find((item) => item.id === invoice.customer_id)
      const party = invoice.billing_snapshot?.bill_to ?? invoice.billing_snapshot?.to
      return {
        invoice,
        customerName: customer?.display_name || party?.name,
        phone: customer?.phone || party?.phone,
        gstin: customer?.tax_registration_no || party?.gstin,
        label: statuses.data?.items.find((item) => item.id === invoice.status_id)?.label ?? 'Draft',
        path: `/billing/invoices/${invoice.id}`,
      }
    })
  return (
    <div>
      <PageHeader title="Bills" subtitle="To correct a posted bill, cancel it or issue a credit note.">
        {session.can('invoices.quick') && <Link to="/billing/invoices/quick" className="workspace-new-invoice"><Zap size={16} /> Quick billing</Link>}
        {session.can('invoices.create') ? <Link to="/billing/invoices/new" className="hidden lg:block"><Button>Create Bill</Button></Link> : null}
      </PageHeader>
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:flex-wrap">
        <div className="min-w-0 sm:min-w-56">
          <CustomerSelect value={customerId} onChange={setCustomerId} allowEmpty emptyLabel="All customers" placeholder="Search customers" />
        </div>
        <select aria-label="Filter bills by status" className="control max-w-36 px-2 py-2 text-sm sm:max-w-none sm:px-3" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {(statuses.data?.items ?? []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </div>
      {invoices.isLoading ? <p role="status" className="panel p-4 text-sm text-muted">Loading bills…</p>
        : invoices.isError ? <div role="alert" className="panel flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
          <p>{apiError(invoices.error)}</p>
          <Button variant="secondary" onClick={() => void invoices.refetch()}>Retry</Button>
        </div>
        : rows.length === 0 ? <p className="panel p-4 text-sm text-muted">No bills found.</p>
        : <>
      <ul className="space-y-3 lg:hidden" aria-label="Bills">
        {rows.map(({ invoice, customerName, phone, gstin, label, path }) => (
          <li key={invoice.id} className="panel space-y-3 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link className="block wrap-anywhere font-semibold text-brand hover:underline" to={path}>{invoice.invoice_no}</Link>
                {customerName && <p className="mt-0.5 wrap-anywhere text-sm">{customerName}</p>}
                <time className="mt-0.5 block text-xs text-muted" dateTime={invoice.invoice_date}>{invoice.invoice_date}</time>
              </div>
              <StatusBadge value={label} />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-brand/5 px-3 py-2.5 text-sm">
              <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-2 border-b border-line pb-2">
                <dt className="text-muted">Total</dt><dd className="wrap-anywhere text-base font-bold tabular-nums">{formatInr(invoice.grand_total)}</dd>
              </div>
              <div><dt className="text-xs text-muted">Paid</dt><dd className="wrap-anywhere font-medium tabular-nums">{formatInr(invoice.amount_paid)}</dd></div>
              <div><dt className="text-xs text-muted">Balance</dt><dd className="wrap-anywhere font-semibold tabular-nums">{formatInr(invoice.balance_due)}</dd></div>
            </dl>
            <details className="text-sm">
              <summary className="w-fit cursor-pointer py-1 font-medium text-muted">Tax details</summary>
              <dl className="mt-1 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-xs text-muted">Subtotal</dt><dd className="wrap-anywhere">{formatInr(invoice.subtotal)}</dd></div>
                <div><dt className="text-xs text-muted">GST</dt><dd className="wrap-anywhere">{formatInr(invoice.tax_total)}</dd></div>
                {gstin && <div className="col-span-2"><dt className="text-xs text-muted">GSTIN</dt><dd className="wrap-anywhere">{gstin}</dd></div>}
              </dl>
            </details>
            <ShareButton invoice={invoice} phone={phone} name={customerName} className="w-full min-h-11" />
          </li>
        ))}
      </ul>
      <div className="data-table hidden lg:block">
        <table className="min-w-full text-sm">
          <thead className="text-left text-muted"><tr>{['Bill no.', 'Date', 'Customer', 'GSTIN', 'Subtotal', 'GST', 'Total', 'Paid', 'Balance', 'Status', ''].map((heading) => <th key={heading} className="px-2 py-2">{heading}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ invoice, customerName, phone, gstin, label, path }) => {
              return (
                <tr key={invoice.id} className="border-t border-line">
                  <td className="px-2 py-2"><Link className="font-mono underline" to={path}>{invoice.invoice_no}</Link></td>
                  <td className="px-2 py-2">{invoice.invoice_date}</td>
                  <td className="px-2 py-2">{customerName}</td>
                  <td className="px-2 py-2">{gstin}</td>
                  <td className="px-2 py-2">{formatInr(invoice.subtotal)}</td>
                  <td className="px-2 py-2">{formatInr(invoice.tax_total)}</td>
                  <td className="px-2 py-2">{formatInr(invoice.grand_total)}</td>
                  <td className="px-2 py-2">{formatInr(invoice.amount_paid)}</td>
                  <td className="px-2 py-2">{formatInr(invoice.balance_due)}</td>
                  <td className="px-2 py-2"><StatusBadge value={label} /></td>
                  <td className="px-2 py-2"><ShareButton invoice={invoice} phone={phone} name={customerName} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      </>}
    </div>
  )
}

export function InvoiceEditorPage({ quick = false }: { quick?: boolean }) {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const session = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const existing = useQuery({ queryKey: ['invoice', id], enabled: !isNew, queryFn: () => invoiceService.get(id!) })
  const items = useQuery({ queryKey: ['invoice-items', id], enabled: !isNew, queryFn: () => invoiceService.items(id!) })
  const products = useQuery({
    queryKey: ['invoice-product-options', session.organizationId, quick],
    queryFn: async () => quick ? invoiceService.quickProducts('', 100) : (await productService.list({ page_size: 100 })).items,
  })
  const warehouses = useQuery({ queryKey: ['warehouses'], queryFn: inventoryService.warehouses, enabled: !quick })
  const quickWarehouses = useQuery({
    queryKey: ['quick-invoice-warehouses', session.organizationId, session.branchId],
    queryFn: () => invoiceService.quickWarehouses(session.branchId),
    enabled: quick,
  })
  const settings = useQuery({ queryKey: ['billing-settings'], queryFn: billingService.settings })
  const selectedTemplate = invoiceTemplate(settings.data?.configuration)
  const rates = useQuery({ queryKey: ['tax-rates'], queryFn: billingService.taxRates })
  const organization = useQuery({ queryKey: ['organization', session.organizationId], enabled: Boolean(session.organizationId), queryFn: () => organizationService.get(session.organizationId!) })
  const addresses = useQuery({ queryKey: ['org-addresses', session.organizationId], enabled: Boolean(session.organizationId), queryFn: () => organizationService.addresses(session.organizationId!) })
  const extras = session.organizationId ? readExtras(session.organizationId) : null
  const [from, setFrom] = useState<PartyAddress>(emptyParty())
  const [to, setTo] = useState<PartyAddress>(emptyParty())
  const [billTo, setBillTo] = useState<PartyAddress>(emptyParty())
  const [useBillingForShipping, setUseBillingForShipping] = useState(true)
  const shipTo = useBillingForShipping ? billTo : to
  const [customerId, setCustomerId] = useState('')
  const customerSelection = useRef('')
  const [loadingCustomer, setLoadingCustomer] = useState(false)
  const [invoiceDate, setInvoiceDate] = useState(() => {
    const today = new Date()
    if (quick) today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
    return today.toISOString().slice(0, 10)
  })
  const [dueDate, setDueDate] = useState('')
  const [reference, setReference] = useState('')
  const [salesOrderId, setSalesOrderId] = useState('')
  const [place, setPlace] = useState(extras?.placeOfSupply ?? '')
  const [terms, setTerms] = useState(String(settings.data?.default_payment_terms_days ?? ''))
  const [notes, setNotes] = useState('')
  const [shipping, setShipping] = useState('0')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [itemEdit, setItemEdit] = useState<{ index: number | null; line: DraftLine } | null>(null)
  const [productSearch, setProductSearch] = useState('')
  const productSearchInput = useRef<HTMLInputElement>(null)
  const [productSearchOpen, setProductSearchOpen] = useState(false)
  const scanPending = useRef(false)
  const searchTerm = productSearch.trim()
  const productMatches = useQuery({
    queryKey: ['bill-product-search', session.organizationId, quick, searchTerm],
    queryFn: async () => quick ? invoiceService.quickProducts(searchTerm) : (await productService.list({ q: searchTerm, page_size: 15 })).items,
    enabled: productSearchOpen && Boolean(searchTerm),
  })
  const [preview, setPreview] = useState(false)
  const [customerOpen, setCustomerOpen] = useState(false)
  const [newCustomer, setNewCustomer] = useState({ display_name: '', phone: '', email: '', gstin: '', line1: '', city: '', state: '', postal_code: '' })
  const queryClient = useQueryClient()
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: crmService.statuses })
  const statusKey = statuses.data?.items.find((item) => item.id === existing.data?.status_id)?.status_key
  const locked = statusKey === 'cancelled'
  const paid = Number(existing.data?.amount_paid ?? 0)
  const hydrated = useRef(false)

  useEffect(() => {
    const registered = addresses.data?.find((address) => address.is_default) ?? addresses.data?.[0]
    if (!organization.data || from.name || (quick && !addresses.isSuccess)) return
    setFrom({
      ...emptyParty(),
      name: organization.data.display_name,
      line1: registered?.line1 ?? '',
      line2: registered?.line2 ?? '',
      city: registered?.city ?? '',
      state: registered?.state_region ?? '',
      postal_code: registered?.postal_code ?? '',
      country: registered?.country_code ?? 'IN',
      gstin: organization.data.tax_registration_no ?? '',
      phone: organization.data.phone ?? '',
      email: organization.data.email ?? '',
    })
  }, [organization.data, addresses.data, addresses.isSuccess, from.name, quick])

  useEffect(() => {
    if (hydrated.current || !existing.data || !items.data) return
    hydrated.current = true
    const snapshot = existing.data.billing_snapshot
    if (snapshot?.from) setFrom(snapshot.from)
    if (snapshot?.to) setTo(snapshot.to)
    const savedBilling = hasInvoiceAddress(snapshot?.bill_to) ? snapshot?.bill_to : snapshot?.to
    if (savedBilling) setBillTo(savedBilling)
    setUseBillingForShipping(!hasSeparateShipping(savedBilling, snapshot?.to))
    setCustomerId(existing.data.customer_id)
    setInvoiceDate(String(existing.data.invoice_date).slice(0, 10))
    setDueDate(existing.data.due_date ? String(existing.data.due_date).slice(0, 10) : '')
    setNotes(existing.data.notes ?? '')
    setShipping(existing.data.shipping_amount)
    setReference(snapshot?.reference_no ?? '')
    setPlace(snapshot?.place_of_supply ?? '')
    setTerms(snapshot?.payment_terms ?? '')
    setSalesOrderId(existing.data.sales_order_id ?? '')
    setLines(snapshot?.lines?.length ? snapshot.lines.map((line) => ({
      product_id: line.product_id ?? '',
      description: line.description,
      sku: line.sku ?? '',
      hsn: line.hsn ?? '',
      quantity: line.quantity,
      unit: line.unit ?? '',
      unit_price: line.unit_price,
      discount: line.discount ?? '0',
      gst_rate: line.gst_rate ?? 0,
      exempt: line.exempt ?? false,
      warehouse_id: line.warehouse_id ?? '',
    })) : items.data.map((item) => ({
      product_id: item.product_id ?? '',
      description: item.description,
      sku: '',
      hsn: '',
      quantity: item.quantity,
      unit: '',
      unit_price: item.unit_price,
      discount: item.discount_amount,
      gst_rate: 0,
      exempt: false,
      warehouse_id: item.warehouse_id ?? '',
    })))
  }, [existing.data, items.data])

  const inclusive = Boolean(settings.data?.tax_inclusive_pricing)
  const buyerState = quick ? from.state : billTo.state || shipTo.state
  const computed = useMemo(() => lines.map((line) => {
    const split = previewGst({
      quantity: line.quantity || 0,
      unitPrice: line.unit_price || 0,
      discount: line.discount || 0,
      ratePercent: extras?.gstEnabled === false ? 0 : line.gst_rate,
      sellerState: from.state,
      buyerState,
      inclusive,
      exempt: line.exempt || extras?.gstEnabled === false,
    })
    return { line, split, money: paiseFields(split) }
  }), [lines, from.state, buyerState, inclusive, extras?.gstEnabled])
  const totals = computed.reduce((sum, row) => ({
    taxable: sum.taxable + row.split.taxablePaise,
    discount: sum.discount + toPaise(row.line.discount),
    cgst: sum.cgst + row.split.cgstPaise,
    sgst: sum.sgst + row.split.sgstPaise,
    igst: sum.igst + row.split.igstPaise,
    total: sum.total + row.split.totalPaise,
  }), { taxable: 0, discount: 0, cgst: 0, sgst: 0, igst: 0, total: 0 })
  const grand = totals.total + toPaise(shipping)
  const treatment = computed.some((row) => row.split.treatment === 'inter') ? 'inter' : computed.every((row) => row.split.treatment === 'exempt') ? 'exempt' : 'intra'
  const showDiscount = extras?.discountEnabled !== false
  const discountFor = (quantity: string, price: string) => {
    if (!showDiscount) return '0'
    const amount = (Number(quantity) || 0) * (Number(price) || 0) * (Number(extras?.defaultDiscount) || 0) / 100
    return amount ? amount.toFixed(2) : '0'
  }

  const walkInParty = { ...emptyParty(), name: 'Walk-in Customer', state: from.state }
  const snapshot = (): BillingSnapshot => ({
    from, to: quick ? walkInParty : shipTo, bill_to: quick ? walkInParty : billTo, place_of_supply: quick ? from.state : place, reference_no: reference, payment_terms: terms, treatment,
    show_discount: showDiscount,
    upi_id: extras?.upiEnabled ? extras.upiId : undefined,
    merchant_name: extras?.merchantName || from.name,
    lines: computed.map((row): GstLine => ({
      product_id: row.line.product_id || null,
      description: row.line.description,
      sku: row.line.sku,
      hsn: row.line.hsn,
      quantity: row.line.quantity,
      unit: row.line.unit,
      unit_price: row.line.unit_price,
      discount: row.line.discount,
      gst_rate: row.line.gst_rate,
      exempt: row.line.exempt,
      taxable: row.money.taxable,
      cgst: row.money.cgst,
      sgst: row.money.sgst,
      igst: row.money.igst,
      total: row.money.total,
      warehouse_id: row.line.warehouse_id || null,
    })),
  })

  const payload = () => ({
    customer_id: customerId,
    branch_id: session.branchId || null,
    invoice_date: invoiceDate,
    due_date: dueDate || null,
    shipping_amount: shipping || 0,
    notes: notes || null,
    billing_snapshot: snapshot(),
    sales_order_id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(salesOrderId) ? salesOrderId : null,
    items: computed.map((row) => ({
      product_id: row.line.product_id || null,
      description: row.line.description,
      quantity: row.line.quantity,
      unit_price: row.line.unit_price,
      discount_amount: showDiscount ? row.line.discount || 0 : 0,
      tax_rate: row.line.exempt ? 0 : row.line.gst_rate,
      tax_amount: row.money.tax,
      warehouse_id: row.line.warehouse_id || null,
    })),
  })

  const invoiceTotal = Number(fromPaise(grand))
  const belowPaid = !isNew && paid > 0 && invoiceTotal + 0.009 < paid
  const invalidItems = !lines.length || lines.some((line) => !line.description.trim() || !(Number(line.quantity) > 0) || !line.unit_price.trim() || !(Number(line.unit_price) >= 0))
  const quickReady = settings.isSuccess && addresses.isSuccess && Boolean(from.name)
  const missingGstState = quick && quickReady && !from.state.trim() && computed.some((row) => row.split.taxPaise > 0)
  const saveLocked = locked || belowPaid || invalidItems || loadingCustomer || (quick && !quickReady) || missingGstState

  const save = useMutation({
    mutationFn: async (mode: 'draft' | 'confirm' | 'post') => {
      if (quick) {
        const { branch_id, invoice_date, billing_snapshot, items } = payload()
        return invoiceService.createQuick({ branch_id, invoice_date, billing_snapshot, items })
      }
      const wasPosted = Boolean(existing.data?.issued_at) || statusKey === 'posted'
      const body = { ...payload(), reopen: mode === 'draft' || (mode === 'confirm' && wasPosted) }
      const invoice = !isNew && existing.data ? await invoiceService.update(existing.data.id, body) : await invoiceService.create(body)
      if (mode === 'draft' || (wasPosted && mode === 'post')) return invoice
      const approved = await invoiceService.approve(invoice.id)
      if (mode === 'confirm') return approved
      return invoiceService.post(approved.id)
    },
    onSuccess: (invoice) => {
      toast(quick ? 'Walk-in bill posted' : 'Invoice saved. Totals shown after save come from the server.')
      queryClient.invalidateQueries({ queryKey: ['invoice', invoice.id] })
      queryClient.invalidateQueries({ queryKey: ['invoice-items', invoice.id] })
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      if (quick) queryClient.invalidateQueries({ queryKey: ['customers-all'] })
      navigate(`/billing/invoices/${invoice.id}`)
    },
    onError: (error) => toast(apiError(error), 'error'),
  })

  const chooseCustomer = async (nextId: string) => {
    customerSelection.current = nextId
    setCustomerId(nextId)
    setBillTo(emptyParty())
    setTo(emptyParty())
    setLoadingCustomer(Boolean(nextId))
    if (!nextId) return
    const result = await Promise.all([
      queryClient.fetchQuery({ queryKey: ['customer', nextId], queryFn: () => customerService.get(nextId) }),
      customerService.addresses(nextId),
    ]).catch((error) => {
      if (customerSelection.current === nextId) toast(apiError(error), 'error')
      return null
    })
    if (customerSelection.current !== nextId) return
    setLoadingCustomer(false)
    if (!result) return
    const [customer, saved] = result
    const billing = saved.find((address) => address.address_type === 'billing') ?? saved[0]
    const shippingAddress = saved.find((address) => address.address_type === 'shipping') ?? billing
    const party = (address: typeof billing, name: string): PartyAddress => ({
      ...emptyParty(),
      name,
      line1: address?.line1 ?? '',
      line2: address?.line2 ?? '',
      city: address?.city ?? '',
      state: address?.state_region ?? '',
      postal_code: address?.postal_code ?? '',
      country: address?.country_code ?? 'IN',
      gstin: customer.tax_registration_no ?? '',
      phone: customer.phone ?? '',
      email: customer.email ?? '',
    })
    const nextTo = party(shippingAddress, customer.display_name)
    setTo(nextTo)
    setBillTo(party(billing, customer.display_name))
  }

  const withProduct = (line: DraftLine, product: InvoiceProduct): DraftLine => ({
    ...line,
    product_id: product.id,
    description: product.name,
    sku: product.sku,
    unit_price: product.selling_price,
    discount: discountFor(line.quantity, product.selling_price),
    gst_rate: gstFromDescription(product.description),
    exempt: false,
  })
  const addProduct = (product: InvoiceProduct) => {
    setLines((current) => [...current, withProduct(blankLine(), product)])
    setProductSearch('')
    if (quick) productSearchInput.current?.focus()
  }
  const matches = productMatches.data ?? []
  const taxRates = [...new Set([0, 5, 12, 18, 28, ...(rates.data?.items ?? []).map((rate) => Number(rate.rate)), itemEdit?.line.gst_rate ?? 0])].sort((a, b) => a - b)
  const addressLabel = (party: PartyAddress) => [party.name, party.state, party.postal_code].filter(Boolean).join(' · ')
  const fromLabel = addressLabel(from)
  const shipLabel = addressLabel(shipTo)
  const billLabel = addressLabel(billTo)
  const separateShipping = hasSeparateShipping(billTo, shipTo)
  const recipientSummary = separateShipping ? `Bill to: ${billLabel} · Ship to: ${shipLabel}` : (billLabel || shipLabel) && `To: ${billLabel || shipLabel}`
  const addressSummary = [fromLabel && `From: ${fromLabel}`, recipientSummary].filter(Boolean).join(' · ')
  const actions = (
    <div className="flex flex-col gap-2">
      <Button disabled={saveLocked || save.isPending || (!quick && !customerId)} onClick={() => save.mutate('post')}>{save.isPending ? 'Saving…' : quick ? 'Post walk-in bill' : 'Generate invoice'}</Button>
      {!quick && <>
        <Button variant="secondary" disabled={saveLocked || save.isPending || !customerId} onClick={() => save.mutate('confirm')}>Save and confirm</Button>
        <Button variant="ghost" className="bg-(--surface-low)" disabled={saveLocked || save.isPending || !customerId} onClick={() => save.mutate('draft')}>Save draft</Button>
      </>}
      <Button variant="ghost" onClick={() => navigate('/billing/invoices')}>Cancel</Button>
    </div>
  )

  return (
    <div className="space-y-4">
      <PageHeader title={quick ? 'Quick billing' : isNew ? 'Create bill' : existing.data?.invoice_no || 'Bill'} subtitle={quick ? 'Scan or add items to bill a walk-in customer.' : 'Select a customer and add bill items. Addresses and notes are below.'}>
        {isNew && (quick || session.can('invoices.quick')) && <Link className="self-center text-sm font-semibold text-brand hover:underline" to={quick ? '/billing/invoices/new' : '/billing/invoices/quick'}>{quick ? 'Open full bill editor' : 'Quick billing'}</Link>}
        {!quick && <Button variant="secondary" onClick={() => setPreview(true)}><Eye size={16} /> Preview invoice</Button>}
      </PageHeader>
      {quick && (settings.isError || organization.isError || addresses.isError) && <p role="alert" className="notice">Could not load company billing details. Refresh the page to try again.</p>}
      {locked ? <p className="notice">This invoice is cancelled, so the sheet cannot be edited.</p> : null}
      {!locked && paid > 0 ? <p className="notice">Payments of {formatInr(paid)} are already recorded. Keep the invoice total at or above that amount. The invoice number stays the same.</p> : null}
      {belowPaid ? <p className="notice">The invoice total is below the amount already paid.</p> : null}
      <div className="bill-editor">
        <div className="bill-editor-grid">
        <div className="min-w-0 space-y-3">
          {!quick && <section className="panel bill-editor-fields p-4" aria-label="Bill details">
            <div className="relative min-w-0">
              <CustomerSelect label="Customer" required value={customerId} onChange={chooseCustomer} />
              {session.can('customers.create') ? <button type="button" className="absolute top-0 right-0 text-xs font-medium text-brand hover:underline" onClick={() => setCustomerOpen(true)}>+ New customer</button> : null}
            </div>
            <Field label="Invoice date" type="date" required value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} />
            <Field label="Due date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            <Field label="Terms (d)" inputMode="numeric" value={terms} onChange={(event) => setTerms(event.target.value)} />
          </section>}
          <section className="panel">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <h2 className="flex items-center gap-2 font-display font-semibold">Bill items <span className="status status-info" aria-label={`${lines.length} items`}>{lines.length}</span></h2>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <form className="relative min-w-0 flex-1" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setProductSearchOpen(false) }} onSubmit={async (event) => {
                  event.preventDefault()
                  if (!searchTerm || scanPending.current) return
                  scanPending.current = true
                  const code = searchTerm.toLowerCase()
                  try {
                    const results = productMatches.data ?? (await productMatches.refetch()).data ?? []
                    const scanned = results.find((product) => product.barcode?.toLowerCase() === code || product.sku.toLowerCase() === code)
                    if (scanned || results.length === 1) addProduct(scanned ?? results[0])
                  } finally {
                    scanPending.current = false
                  }
                }}>
                  <Search size={14} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted" />
                  <input ref={productSearchInput} autoFocus={quick} className="control w-full min-w-40 bg-(--surface-low) py-1.5 pr-2 pl-7 text-xs" aria-label="Scan barcode or search products" placeholder="Scan barcode or add product…" value={productSearch} onFocus={() => setProductSearchOpen(true)} onChange={(event) => { setProductSearch(event.target.value); setProductSearchOpen(true) }} onKeyDown={(event) => { if (event.key === 'Escape') setProductSearchOpen(false) }} />
                  {productSearchOpen && searchTerm ? <div className="menu-panel absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto p-1 text-xs">
                    {matches.map((product) => <button className="menu-item" key={product.id} type="button" onClick={() => addProduct(product)}><strong>{product.name}</strong><span className="block text-muted">{product.sku} · {formatInr(product.selling_price)}</span></button>)}
                    {!matches.length ? <p className="p-2 text-muted">{productMatches.isFetching ? 'Searching…' : productMatches.isError ? 'Unable to search products' : 'No matching products'}</p> : null}
                  </div> : null}
                </form>
                <Button type="button" className="shrink-0 px-2.5 py-1.5 text-xs" onClick={() => setItemEdit({ index: null, line: { ...blankLine(), gst_rate: Number(extras?.defaultRate || 18) } })}><Plus size={14} /> Add item</Button>
              </div>
            </div>
            <div className="data-table bill-items-table">
              <table className="w-full text-left text-xs">
                <thead><tr>{['Item / HSN', 'Qty', 'Rate (₹)', 'GST %', 'Amount'].map((heading, index) => <th scope="col" key={heading} className={index ? 'text-right' : ''}>{heading}</th>)}<th scope="col"><span className="sr-only">Remove item</span></th></tr></thead>
                <tbody>
                  {!computed.length ? <tr><td colSpan={6} className="p-6 text-center text-muted">Scan a barcode, search products, or add an item.</td></tr> : computed.map((row, index) => (
                    <tr key={index}>
                      <td>
                        <button type="button" className="block text-left text-sm font-semibold hover:text-brand hover:underline" onClick={() => setItemEdit({ index, line: { ...row.line } })}>{row.line.description || 'Unnamed item'}</button>
                        <span className="break-words font-mono text-[11px] text-muted">{[row.line.hsn && `HSN ${row.line.hsn}`, row.line.unit || row.line.sku].filter(Boolean).join(' · ')}</span>
                      </td>
                      <td className="text-right"><input className="bill-item-number w-10" inputMode="decimal" aria-label={`Item ${index + 1} quantity`} value={row.line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} /></td>
                      <td className="text-right"><input className="bill-item-number w-16" inputMode="decimal" aria-label={`Item ${index + 1} rate in rupees`} value={row.line.unit_price} onChange={(event) => updateLine(index, { unit_price: event.target.value })} /></td>
                      <td className="whitespace-nowrap text-right">{row.line.exempt ? 'Exempt' : `${row.line.gst_rate}%`}</td>
                      <td className="whitespace-nowrap text-right font-semibold" title="Amount before GST">{formatInr(row.money.taxable)}</td>
                      <td className="text-right"><button type="button" className="icon-button p-1 text-muted hover:text-danger" aria-label={`Remove item ${index + 1}`} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {!quick && <details className="panel bill-editor-details">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block font-display text-sm font-semibold">Addresses, references & notes</span>
                {addressSummary ? <span className="mt-1 block text-xs text-muted">{addressSummary}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-brand">Edit <ChevronDown size={14} /></span>
            </summary>
            <div className="grid gap-3 border-t border-line p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={selectedTemplate.layout === 'standard' ? 'Reference number' : 'PO number'} value={reference} onChange={(event) => setReference(event.target.value)} />
                <Field label="Sales order reference" value={salesOrderId} onChange={(event) => setSalesOrderId(event.target.value)} />
                <Field label="Place of supply" value={place} onChange={(event) => setPlace(event.target.value)} />
                <Field label="Additional charges" value={shipping} onChange={(event) => setShipping(event.target.value)} />
              </div>
              <TextArea label="Notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} />
              <PartyCard title="From" party={from} onChange={setFrom} />
              <PartyCard title={useBillingForShipping ? 'To' : 'Bill to'} party={billTo} onChange={setBillTo} />
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="size-4 accent-brand" checked={useBillingForShipping} onChange={(event) => setUseBillingForShipping(event.target.checked)} />
                Use billing address for shipping
              </label>
              {!useBillingForShipping && <PartyCard title="Ship to" party={to} onChange={setTo} />}
            </div>
          </details>}
        </div>
        <aside className="panel bill-editor-summary space-y-3 p-4">
          <div className="border-b border-line pb-3">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">{quick ? 'Walk-in Customer' : 'Summary'}</p>
            <p className="mt-1 text-xs text-brand">{treatment === 'intra' ? 'Intra-state · CGST + SGST' : treatment === 'inter' ? 'Inter-state · IGST' : 'Exempt'}</p>
          </div>
          <div className="space-y-1.5">
            <SummaryLine label="Taxable" value={formatInr(fromPaise(totals.taxable))} />
            <SummaryLine label="Discount" value={formatInr(fromPaise(totals.discount))} />
            <SummaryLine label="CGST" value={formatInr(fromPaise(totals.cgst))} />
            <SummaryLine label="SGST" value={formatInr(fromPaise(totals.sgst))} />
            <SummaryLine label="IGST" value={formatInr(fromPaise(totals.igst))} />
            {!quick && <SummaryLine label="Additional charges" value={formatInr(shipping)} />}
            <div className="flex items-end justify-between gap-3 border-t border-line pt-3">
              <span className="font-display text-sm font-semibold">Grand total</span>
              <span className="font-display text-xl font-bold tabular-nums">{formatInr(fromPaise(grand))}</span>
            </div>
          </div>
          {!quick && !customerId ? <p className="text-xs text-muted">Select a customer before saving.</p> : null}
          {(quick || customerId) && invalidItems ? <p className="text-xs text-muted">{lines.length ? 'Enter a valid quantity and rate for every item.' : 'Add at least one bill item before saving.'}</p> : null}
          {missingGstState && <p className="text-xs text-danger">Set the company’s billing state before posting a taxable walk-in bill.</p>}
          {actions}
        </aside>
        </div>
      </div>
      <Modal title={itemEdit?.index == null ? 'Add bill item' : 'Edit bill item'} open={Boolean(itemEdit)} onClose={() => setItemEdit(null)}>
        {itemEdit ? <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
          event.preventDefault()
          if (!itemEdit.line.description.trim()) return
          const { index, line } = itemEdit
          setLines((current) => index == null ? [...current, line] : current.map((entry, i) => i === index ? line : entry))
          setItemEdit(null)
        }}>
          <SelectField label="Product" value={itemEdit.line.product_id} onChange={(event) => {
            const product = products.data?.find((entry) => entry.id === event.target.value)
            setItemEdit({ ...itemEdit, line: product ? withProduct(itemEdit.line, product) : { ...itemEdit.line, product_id: '', sku: '' } })
          }}>
            <option value="">Custom item</option>
            {itemEdit.line.product_id && !products.data?.some((item) => item.id === itemEdit.line.product_id) ? <option value={itemEdit.line.product_id}>{itemEdit.line.description}</option> : null}
            {(products.data ?? []).map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </SelectField>
          <Field label="Description" required value={itemEdit.line.description} onChange={(event) => patchItem({ description: event.target.value })} />
          <Field label="HSN" value={itemEdit.line.hsn} onChange={(event) => patchItem({ hsn: event.target.value })} />
          <Field label="Unit" value={itemEdit.line.unit} onChange={(event) => patchItem({ unit: event.target.value })} />
          <Field label="Quantity" required inputMode="decimal" value={itemEdit.line.quantity} onChange={(event) => patchItem({ quantity: event.target.value })} />
          <Field label="Rate (₹)" required inputMode="decimal" value={itemEdit.line.unit_price} onChange={(event) => patchItem({ unit_price: event.target.value })} />
          {showDiscount ? <Field label="Discount (₹)" inputMode="decimal" value={itemEdit.line.discount} onChange={(event) => patchItem({ discount: event.target.value })} /> : null}
          <SelectField label="GST" value={itemEdit.line.exempt ? 'exempt' : String(itemEdit.line.gst_rate)} onChange={(event) => patchItem(event.target.value === 'exempt' ? { exempt: true, gst_rate: 0 } : { exempt: false, gst_rate: Number(event.target.value) })}>
            <option value="exempt">Exempt</option>
            {taxRates.map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
          </SelectField>
          <SelectField label="Warehouse" value={itemEdit.line.warehouse_id} onChange={(event) => patchItem({ warehouse_id: event.target.value })}>
            <option value="">Default warehouse</option>
            {((quick ? quickWarehouses.data : warehouses.data?.items) ?? []).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </SelectField>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setItemEdit(null)}>Cancel</Button>
            <Button type="submit">{itemEdit.index == null ? 'Add item' : 'Save item'}</Button>
          </div>
        </form> : null}
      </Modal>
      <Modal title="New customer" open={customerOpen} onClose={() => setCustomerOpen(false)}>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (event) => {
          event.preventDefault()
          try {
            const customer = await customerService.create({
              customer_code: `CUS-${Date.now().toString().slice(-6)}`,
              customer_type: 'business',
              display_name: newCustomer.display_name,
              email: newCustomer.email || null,
              phone: newCustomer.phone || null,
              tax_registration_no: newCustomer.gstin || null,
              is_active: true,
            })
            if (newCustomer.line1) {
              const address = { customer_id: customer.id, line1: newCustomer.line1, city: newCustomer.city || null, state_region: newCustomer.state || null, postal_code: newCustomer.postal_code || null, country_code: 'IN' }
              await customerService.addAddress(customer.id, { ...address, address_type: 'billing' })
              await customerService.addAddress(customer.id, { ...address, address_type: 'shipping' })
            }
            const party: PartyAddress = {
              ...emptyParty(),
              name: newCustomer.display_name,
              line1: newCustomer.line1,
              city: newCustomer.city,
              state: newCustomer.state,
              postal_code: newCustomer.postal_code,
              gstin: newCustomer.gstin,
              phone: newCustomer.phone,
              email: newCustomer.email,
            }
            customerSelection.current = customer.id
            setLoadingCustomer(false)
            setCustomerId(customer.id)
            setTo(party)
            setBillTo(party)
            setUseBillingForShipping(true)
            if (!place && newCustomer.state) setPlace(newCustomer.state)
            setNewCustomer({ display_name: '', phone: '', email: '', gstin: '', line1: '', city: '', state: '', postal_code: '' })
            setCustomerOpen(false)
            toast('Customer created')
            queryClient.invalidateQueries({ queryKey: ['customers-all'] })
            queryClient.invalidateQueries({ queryKey: ['customers'] })
          } catch (error) {
            toast(apiError(error), 'error')
          }
        }}>
          <Field label="Customer name" value={newCustomer.display_name} onChange={(event) => setNewCustomer({ ...newCustomer, display_name: event.target.value })} required />
          <Field label="Phone" value={newCustomer.phone} onChange={(event) => setNewCustomer({ ...newCustomer, phone: event.target.value })} />
          <Field label="Email" type="email" value={newCustomer.email} onChange={(event) => setNewCustomer({ ...newCustomer, email: event.target.value })} />
          <Field label="GSTIN" value={newCustomer.gstin} onChange={(event) => setNewCustomer({ ...newCustomer, gstin: event.target.value })} />
          <div className="sm:col-span-2"><Field label="Address" value={newCustomer.line1} onChange={(event) => setNewCustomer({ ...newCustomer, line1: event.target.value })} /></div>
          <Field label="City" value={newCustomer.city} onChange={(event) => setNewCustomer({ ...newCustomer, city: event.target.value })} />
          <Field label="State" value={newCustomer.state} onChange={(event) => setNewCustomer({ ...newCustomer, state: event.target.value })} />
          <Field label="Pincode" value={newCustomer.postal_code} onChange={(event) => setNewCustomer({ ...newCustomer, postal_code: event.target.value })} />
          <div className="sm:col-span-2 flex justify-end"><Button type="submit">Create customer</Button></div>
        </form>
      </Modal>
      <Modal title="Invoice preview" wide open={preview} onClose={() => setPreview(false)}>
        <TaxInvoiceSheet invoice={buildTaxInvoice({
          ...selectedTemplate,
          purchaseOrder: reference,
          paymentTerms: terms,
          businessName: from.name,
          logo: settings.data && billingLogo(settings.data.configuration, extras?.logoDataUrl),
          seller: from,
          buyer: billTo,
          shipTo,
          invoiceNo: existing.data?.invoice_no || 'Draft',
          invoiceDate,
          dueDate,
          placeOfSupply: place || billTo.state,
          supplyType: treatment === 'inter' ? 'Inter-state' : treatment === 'exempt' ? 'Exempt' : 'Intra-state',
          showDiscount,
          notes,
          shipping,
          lines: computed.map((row): TaxInvoiceLine => ({
            description: row.line.description,
            sku: row.line.sku,
            hsn: row.line.hsn,
            quantity: row.line.quantity,
            unit: row.line.unit,
            unitPrice: row.line.unit_price,
            discount: row.line.discount,
            gstRate: row.line.exempt ? 0 : row.line.gst_rate,
            cgst: row.money.cgst,
            sgst: row.money.sgst,
            igst: row.money.igst,
            total: row.money.total,
          })),
        })} />
      </Modal>
    </div>
  )

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line))
  }

  function patchItem(patch: Partial<DraftLine>) {
    setItemEdit((current) => current ? { ...current, line: { ...current.line, ...patch } } : null)
  }
}

function gstFromDescription(description?: string | null) {
  const match = description?.match(/GST:\s*(\d+)/)
  return match ? Number(match[1]) : 18
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

function PartyCard({ title, party, onChange }: { title: string; party: PartyAddress; onChange: (party: PartyAddress) => void }) {
  const set = (key: keyof PartyAddress) => (event: ChangeEvent<HTMLInputElement>) => onChange({ ...party, [key]: event.target.value })
  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
          <p className="mt-0.5 text-sm font-medium">{party.name || 'Add a name'}</p>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Name" value={party.name} onChange={set('name')} /></div>
        <div className="sm:col-span-2"><Field label="Address" value={party.line1} onChange={set('line1')} /></div>
        <div className="sm:col-span-2"><Field label="Address line 2" value={party.line2} onChange={set('line2')} /></div>
        <Field label="State" value={party.state} onChange={set('state')} />
        <Field label="Pincode" value={party.postal_code} onChange={set('postal_code')} />
        <div className="sm:col-span-2"><Field label="GSTIN" value={party.gstin} onChange={set('gstin')} /></div>
        <Field label="Phone" value={party.phone} onChange={set('phone')} />
        <Field label="Email" value={party.email} onChange={set('email')} />
      </div>
    </section>
  )
}

export function InvoiceDetailPage() {
  const { id = '' } = useParams()
  const session = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const billingSettings = useQuery({ queryKey: ['billing-settings'], queryFn: billingService.settings })
  const invoice = useQuery({ queryKey: ['invoice', id], queryFn: () => invoiceService.get(id) })
  const items = useQuery({ queryKey: ['invoice-items', id], queryFn: () => invoiceService.items(id) })
  const history = useQuery({ queryKey: ['invoice-payments', id], queryFn: () => invoiceService.payments(id) })
  const customer = useQuery({ queryKey: ['customer', invoice.data?.customer_id], enabled: Boolean(invoice.data?.customer_id), queryFn: () => customerService.get(invoice.data!.customer_id) })
  const methods = useQuery({ queryKey: ['payment-methods'], queryFn: billingService.paymentMethods })
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: crmService.statuses })
  const [qr, setQr] = useState('')
  const [amount, setAmount] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const submittingPayment = useRef(false)
  const recordPayment = useMutation({
    mutationFn: (customerId: string) => paymentService.create({
      customer_id: customerId,
      invoice_id: id,
      amount,
      payment_method_id: methods.data?.items[0]?.id ?? null,
      branch_id: session.branchId,
    }),
    onSuccess: async () => {
      setAmount('')
      toast('Payment recorded')
      await Promise.all(
        ['invoice', 'invoice-payments', 'invoices', 'invoices-for-payment', 'payments', 'billing-dashboard', 'outstanding', 'recent-invoices']
          .map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      )
    },
    onError: (error) => toast(apiError(error), 'error'),
    onSettled: () => { submittingPayment.current = false },
  })
  const data = invoice.data
  const extras = session.organizationId ? readExtras(session.organizationId) : null
  if (!data) return <p className="text-sm">Loading invoice…</p>
  const snapshot = data.billing_snapshot ?? {}
  const printFormat = session.organizationId ? readBillPrintFormat(session.organizationId) : 'a4'
  const upiId = snapshot.upi_id || (extras?.upiEnabled ? extras.upiId : '')
  const statusKey = statuses.data?.items.find((item) => item.id === data.status_id)?.status_key
  const canEdit = session.can('invoices.create') && statusKey !== 'cancelled'
  const view = buildTaxInvoice({
    ...invoiceTemplate(billingSettings.data?.configuration),
    purchaseOrder: snapshot.reference_no,
    paymentTerms: snapshot.payment_terms,
    businessName: snapshot.from?.name || extras?.merchantName || 'Business',
    logo: billingSettings.data && billingLogo(billingSettings.data.configuration, extras?.logoDataUrl),
    seller: snapshot.from,
    buyer: hasInvoiceAddress(snapshot.bill_to) ? snapshot.bill_to : hasInvoiceAddress(snapshot.to) ? snapshot.to : { name: customer.data?.display_name },
    shipTo: snapshot.to,
    invoiceNo: data.invoice_no,
    invoiceDate: data.invoice_date,
    dueDate: data.due_date,
    placeOfSupply: snapshot.place_of_supply || snapshot.bill_to?.state,
    supplyType: snapshot.treatment === 'inter' ? 'Inter-state' : snapshot.treatment === 'exempt' ? 'Exempt' : 'Intra-state',
    showDiscount: snapshot.show_discount !== false && extras?.discountEnabled !== false,
    notes: data.notes,
    shipping: data.shipping_amount,
    grandTotal: data.grand_total,
    lines: snapshot.lines?.length ? snapshot.lines.map((line) => ({
      description: line.description,
      sku: line.sku,
      hsn: line.hsn,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unit_price,
      discount: line.discount,
      gstRate: line.exempt ? 0 : line.gst_rate,
      cgst: line.cgst,
      sgst: line.sgst,
      igst: line.igst,
      total: line.total,
    })) : (items.data ?? []).map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unit_price,
      discount: item.discount_amount,
      gstRate: 0,
      cgst: '0',
      sgst: '0',
      igst: item.tax_amount,
      total: item.line_total,
    })),
  })
  const downloadInvoice = async () => {
    if (isStitchInvoiceLayout(view.layout)) {
      downloadPdfBlob(await invoiceService.pdfBlob(data.id), data.invoice_no)
    } else {
      await downloadSheet(data.invoice_no)
    }
  }
  return (
    <div className="space-y-4">
      <PageHeader title={data.invoice_no} subtitle={`${data.invoice_date} · Balance ${formatInr(data.balance_due)}`}>
        {canEdit ? <Link to={`/billing/invoices/${data.id}/edit`}><Button variant="secondary">Edit invoice</Button></Link> : null}
        <Button variant="secondary" disabled={billingSettings.isPending} onClick={() => downloadInvoice().catch((error) => toast(apiError(error), 'error'))}>Download PDF</Button>
        <Button variant="secondary" disabled={billingSettings.isPending || (!snapshot.lines?.length && !items.isSuccess)} onClick={() => printSheet(data.invoice_no, printFormat)}>Print bill</Button>
        <ShareButton invoice={data} phone={customer.data?.phone} name={customer.data?.display_name} />
        {statusKey !== 'cancelled' ? <Button onClick={async () => {
          if (!upiId) return toast('Add a UPI ID in Billing Settings first.', 'error')
          const uri = upiPayUri({ upiId, merchantName: snapshot.merchant_name || extras?.merchantName || snapshot.from?.name || 'Merchant', amount: String(data.balance_due || data.grand_total), invoiceNo: data.invoice_no })
          setQr(await QRCode.toDataURL(uri))
        }}>Generate UPI QR</Button> : null}
        {session.can('invoices.cancel') ? <Button variant="danger" onClick={() => setConfirmCancel(true)}>Cancel invoice</Button> : null}
      </PageHeader>
      <div id="invoice-print"><TaxInvoiceSheet invoice={view} /></div>
      {printFormat !== 'a4' ? <div id="thermal-bill-print" hidden><ThermalBill invoice={view} /></div> : null}
      <section className="panel overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">Payment history</h2>
        </div>
        <div className="data-table rounded-none border-0">
          <table className="min-w-full text-left text-sm">
            <thead className="text-muted"><tr>{['Payment', 'Date', 'Amount', 'Reference', 'Status'].map((heading) => <th key={heading} className="px-3 py-2 font-medium">{heading}</th>)}</tr></thead>
            <tbody>
              {history.isLoading ? <tr><td className="px-3 py-6 text-muted" colSpan={5}>Loading payments…</td></tr> : (history.data ?? []).length === 0 ? <tr><td className="px-3 py-6 text-muted" colSpan={5}>No payment history</td></tr> : (history.data ?? []).map((payment) => (
                <tr key={payment.payment_id} className="border-t border-line">
                  <td className="px-3 py-2 font-medium">{payment.payment_no || '—'}</td>
                  <td className="px-3 py-2">{payment.payment_date || '—'}</td>
                  <td className="px-3 py-2 tabular-nums">{formatInr(payment.amount_applied)}</td>
                  <td className="px-3 py-2">{payment.reference_no || '—'}</td>
                  <td className="px-3 py-2"><StatusBadge value={payment.payment_status || 'completed'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-sm text-muted">A QR code does not confirm payment. Record the payment after you reconcile it.</p>
      {session.can('payments.create') && statusKey !== 'cancelled' ? (
        <form className="flex flex-wrap items-end gap-2" aria-busy={recordPayment.isPending} onSubmit={(event) => {
          event.preventDefault()
          if (submittingPayment.current) return
          submittingPayment.current = true
          recordPayment.mutate(data.customer_id)
        }}>
          <Field label="Record payment" value={amount} disabled={recordPayment.isPending} onChange={(event) => setAmount(event.target.value)} required />
          <Button type="submit" pendingLabel={recordPayment.isPending ? 'Recording payment…' : undefined}>Record payment</Button>
        </form>
      ) : null}
      <ConfirmDialog
        open={confirmCancel}
        title="Cancel invoice"
        message={`Cancel ${data.invoice_no}? This cannot be undone from the invoice screen.`}
        confirmLabel="Cancel invoice"
        dismissLabel="Keep invoice"
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false)
          invoiceService.cancel(data.id)
            .then(() => {
              toast('Invoice cancelled')
              queryClient.invalidateQueries({ queryKey: ['invoice', id] })
            })
            .catch((error) => toast(apiError(error), 'error'))
        }}
      />
      <Modal title="UPI QR" open={Boolean(qr)} onClose={() => setQr('')}>
        <img src={qr} alt="UPI QR code" className="mx-auto h-56 w-56" />
        <p className="mt-2 text-center text-sm">{upiId}</p>
        <p className="text-center text-sm">Amount {formatInr(data.balance_due || data.grand_total)}</p>
        <Button className="mt-3" onClick={() => { const link = document.createElement('a'); link.href = qr; link.download = `${data.invoice_no}-upi.png`; link.click() }}>Download QR</Button>
      </Modal>
    </div>
  )
}

function ShareButton({ invoice, phone, name, className }: { invoice: Invoice; phone?: string | null; name?: string | null; className?: string }) {
  const toast = useToast()
  return <Button variant="secondary" className={className} onClick={() => {
    try {
      const url = whatsAppInvoiceUrl({
        phone: phone || '',
        customerName: name || 'Customer',
        invoiceNo: invoice.invoice_no,
        invoiceDate: invoice.invoice_date,
        grandTotal: invoice.grand_total,
        amountPaid: invoice.amount_paid,
        balanceDue: invoice.balance_due || '0',
        invoiceUrl: `${window.location.origin}/billing/invoices/${invoice.id}`,
      })
      window.open(url, '_blank', 'noopener')
    } catch (error) {
      toast(apiError(error), 'error')
    }
  }}>Share on WhatsApp</Button>
}
