import { useState, type ReactElement } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Archive, ReceiptText, TriangleAlert, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button, DataTable, Skeleton } from '@/components/common/ui'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { dashboardService } from '@/services/dashboard.service'
import type { Invoice } from '@/types/api'
import { formatInr, fromPaise, toPaise } from '@/utils/money'
import './DashboardPage.css'

const periods = ['Last 7 days', 'This month'] as const
type Period = typeof periods[number]
const chartDate = new Intl.DateTimeFormat('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function formatChartDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : chartDate.format(date)
}

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function paymentStatus(invoice: Invoice, today: string) {
  const balance = invoice.balance_due == null
    ? toPaise(invoice.grand_total) - toPaise(invoice.amount_paid)
    : toPaise(invoice.balance_due)
  if (balance <= 0) return { label: 'Paid', tone: 'success' }
  if (invoice.due_date && invoice.due_date < today) return { label: 'Overdue', tone: 'danger' }
  return { label: 'Pending', tone: 'warning' }
}

export function DashboardPage() {
  const session = useSession()
  const [period, setPeriod] = useState<Period>('This month')
  const org = session.organizationId
  const billing = Boolean(org && session.can('billing.read'))
  const crm = Boolean(org && session.can('crm.read'))
  const inventoryAccess = Boolean(org && session.can('inventory.read'))
  const sales = useQuery({ queryKey: ['sales-summary', org], queryFn: dashboardService.sales, enabled: billing })
  const outstanding = useQuery({ queryKey: ['outstanding', org], queryFn: dashboardService.outstanding, enabled: billing })
  const customers = useQuery({ queryKey: ['customer-summary', org], queryFn: dashboardService.customers, enabled: crm })
  const inventory = useQuery({ queryKey: ['inventory-summary', org], queryFn: dashboardService.inventory, enabled: inventoryAccess })
  const chart = useQuery({ queryKey: ['sales-chart', org], queryFn: dashboardService.salesChart, enabled: billing })
  const invoices = useQuery({ queryKey: ['recent-invoices', org], queryFn: dashboardService.recentInvoices, enabled: billing })
  const recentCustomers = useQuery({ queryKey: ['recent-customers', org], queryFn: dashboardService.recentCustomers, enabled: crm })
  const activities = useQuery({ queryKey: ['recent-activities', org], queryFn: dashboardService.recentActivities, enabled: crm })
  const products = useQuery({ queryKey: ['top-products', org], queryFn: dashboardService.topProducts, enabled: billing })
  const failedRequests = [
    ...(billing ? [sales, outstanding, chart, invoices, products] : []),
    ...(crm ? [customers, recentCustomers, activities] : []),
    ...(inventoryAccess ? [inventory] : []),
  ].filter((query) => query.isError)

  const now = new Date()
  const today = localDate(now)
  const start = period === 'This month'
    ? new Date(now.getFullYear(), now.getMonth(), 1)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
  const from = localDate(start)
  let cumulative = 0
  const points = (chart.data ?? [])
    .map((row) => 'day' in row ? { date: row.day, total: Number(row.amount) } : { date: row.period, total: Number(row.total) })
    .filter(({ date }) => date >= from && date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((point) => ({ ...point, cumulative: cumulative += point.total }))
  const peak = points.reduce((max, point) => Math.max(max, point.total), 0)
  const total = sales.data?.total
  const due = outstanding.data?.outstanding
  const pending = outstanding.data?.count
  const collected = total != null && due != null ? toPaise(total) - toPaise(due) : undefined
  const invoiceCount = sales.data?.count
  const lowStock = inventory.data?.low_stock
  const customerNames = new Map(recentCustomers.data?.map((customer) => [customer.id, customer.display_name]))
  const recentBilled = new Map<string, number>()
  for (const invoice of invoices.data ?? []) {
    recentBilled.set(invoice.customer_id, (recentBilled.get(invoice.customer_id) ?? 0) + toPaise(invoice.grand_total))
  }

  return (
    <div className="dashboard">
      <div className="dashboard-heading">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p>Sales, collections, customers, and stock for the selected organization.</p>
        </div>
        {billing ? (
          <div className="dashboard-period" role="group" aria-label="Chart date range">
            {periods.map((option) => <button key={option} type="button" aria-pressed={option === period} onClick={() => setPeriod(option)}>{option}</button>)}
          </div>
        ) : null}
      </div>

      {!org && <p className="panel p-4 text-sm text-muted">Your account has no active workspace organization. Ask your administrator to check your membership.</p>}
      {org && !billing && !crm && !inventoryAccess && <p className="panel p-4 text-sm text-muted">Your account needs billing, CRM, or inventory access to see dashboard data.</p>}
      {failedRequests.length > 0 && (
        <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p>Some dashboard data could not load. {apiError(failedRequests[0].error)}</p>
          <Button variant="secondary" onClick={() => { void Promise.all(failedRequests.map((query) => query.refetch())) }}>Retry</Button>
        </div>
      )}

      {billing ? <div className="dashboard-metrics">
        <Metric label="Total sales" value={total == null ? '—' : formatInr(total)} to="/billing"
          detail={collected == null ? undefined : `${formatInr(fromPaise(collected))} collected${total ? ` · ${(collected / toPaise(total) * 100).toFixed(1)}% settled` : ''}`} />
        <Metric label="Pending payments" value={due == null ? '—' : formatInr(due)} to="/billing/payments"
          indicator={pending ? <span className="status status-warning">Due</span> : undefined}
          detail={pending == null ? undefined : pending === 1 ? '1 invoice awaiting customer payment' : `${pending} invoices awaiting customer payment`} tone="warning" />
        <Metric label="Total bills" value={invoiceCount} to="/billing/invoices" indicator={<ReceiptText size={16} />}
          detail={invoiceCount == null || pending == null ? undefined : `${invoiceCount - pending} settled · ${pending} pending`} />
      </div> : null}

      {crm || inventoryAccess ? <div className="dashboard-metrics">
        {crm ? <Metric compact label="Total customers" value={customers.data?.customers} to="/crm/customers" indicator={<Users size={17} />} /> : null}
        {inventoryAccess ? <>
          <Metric compact label="Total products" value={inventory.data?.products} to="/inventory/products" indicator={<Archive size={17} />} />
          <Metric compact label="Low stock products" value={lowStock} to="/inventory/stock" indicator={<TriangleAlert size={17} />}
            tone={lowStock ? 'warning' : undefined} detail={lowStock ? 'Reorder needed' : undefined} />
        </> : null}
      </div> : null}

      {billing ? <div className="dashboard-pair">
        <section className="panel dashboard-chart">
          <div className="dashboard-panel-heading">
            <div><h2>{period === 'This month' ? 'Monthly revenue' : 'Weekly revenue'}</h2><p>Billed volume by invoice date</p></div>
            {points.length > 0 ? <span className="dashboard-peak">Peak {formatInr(peak)}</span> : null}
          </div>
          <ChartFrame loading={chart.isLoading} failed={chart.isError} empty={points.length === 0}>
            <BarChart data={points}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="date" tick={axisTick} tickFormatter={formatChartDate} tickLine={false} minTickGap={18} />
              <YAxis width={44} tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value) => formatInr(Number(value))} />
              <Bar name="Revenue" dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={64} isAnimationActive={false}>
                {points.map((point) => <Cell key={point.date} fill={point.total === peak ? 'var(--brand)' : 'var(--cyan)'} />)}
              </Bar>
            </BarChart>
          </ChartFrame>
        </section>
        <section className="panel dashboard-chart">
          <div className="dashboard-panel-heading">
            <div><h2>Sales trend</h2><p>Cumulative billed revenue</p></div>
            <span className="status status-info">{points.length} {points.length === 1 ? 'data point' : 'data points'}</span>
          </div>
          <ChartFrame loading={chart.isLoading} failed={chart.isError} empty={points.length === 0}>
            <AreaChart data={points}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="date" tick={axisTick} tickFormatter={formatChartDate} tickLine={false} minTickGap={18} padding={{ left: 14, right: 14 }} />
              <YAxis width={44} tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value) => formatInr(Number(value))} />
              <Area name="Cumulative sales" dataKey="cumulative" stroke="var(--brand)" strokeWidth={2} fill="var(--brand-soft)" fillOpacity={0.65} isAnimationActive={false}
                dot={{ r: 3, fill: 'var(--surface)', strokeWidth: 2 }} />
            </AreaChart>
          </ChartFrame>
        </section>
      </div> : null}

      {billing || crm ? <div className="dashboard-pair">
        {billing ? <section className="panel dashboard-table dashboard-invoices">
          <div className="dashboard-panel-heading"><h2>Recent bills</h2><Link to="/billing/invoices">View all</Link></div>
          <DataTable rows={(invoices.data ?? []).slice(0, 2)} rowKey={(row) => row.id} empty={invoices.isLoading ? 'Loading bills…' : invoices.isError ? 'Unable to load bills' : 'No bills yet'}
            columns={[
              { key: 'record', label: 'Bill no.', render: (row) => <Link className="font-mono" to={`/billing/invoices/${row.id}`}>{row.invoice_no}</Link> },
              { key: 'customer', label: 'Customer', render: (row) => row.billing_snapshot?.to?.name || row.billing_snapshot?.bill_to?.name || customerNames.get(row.customer_id) || '—' },
              { key: 'amount', label: 'Amount', render: (row) => <span className="whitespace-nowrap">{formatInr(row.grand_total)}</span> },
              { key: 'status', label: 'Status', render: (row) => {
                const status = paymentStatus(row, today)
                return <span className={`status status-${status.tone}`}>{status.label}</span>
              } },
            ]} />
        </section> : null}
        {crm ? <section className="panel dashboard-table dashboard-customers">
          <div className="dashboard-panel-heading"><h2>Recent customers</h2><Link to="/crm/customers">View all</Link></div>
          <DataTable rows={(recentCustomers.data ?? []).slice(0, 2)} rowKey={(row) => row.id} empty={recentCustomers.isLoading ? 'Loading customers…' : recentCustomers.isError ? 'Unable to load customers' : 'No customers yet'}
            columns={[
              { key: 'record', label: 'Record', render: (row) => <Link to={`/crm/customers/${row.id}`}>{row.display_name}</Link> },
              { key: 'contact', label: 'Contact', render: (row) => row.email || row.phone || '—' },
              ...(billing ? [{ key: 'billed', label: 'Recent billed', render: (row: NonNullable<typeof recentCustomers.data>[number]) => {
                const amount = recentBilled.get(row.id)
                return amount == null ? '—' : <span className="whitespace-nowrap">{formatInr(fromPaise(amount))}</span>
              } }] : []),
            ]} />
        </section> : null}
      </div> : null}

      {Boolean(activities.data?.length || products.data?.length) ? <div className="dashboard-pair">
        {activities.data?.length ? <section className="panel dashboard-table">
          <div className="dashboard-panel-heading"><h2>Recent tasks</h2><Link to="/crm/activities">View all</Link></div>
          <DataTable rows={activities.data} empty="No tasks yet" rowKey={(row) => row.id}
            columns={[{ key: 'subject', label: 'Subject', render: (row) => row.subject }]} />
        </section> : null}
        {products.data?.length ? <section className="panel dashboard-table">
          <div className="dashboard-panel-heading"><h2>Top-selling products</h2>{inventoryAccess ? <Link to="/inventory/products">View all</Link> : null}</div>
          <DataTable rows={products.data.slice(0, 8)} empty="No posted sales yet" rowKey={(row, index) => String(row.sku ?? index)}
            columns={[
              { key: 'product', label: 'Product', render: (row) => String(row.name ?? row.product_name ?? row.sku ?? 'Product') },
              { key: 'quantity', label: 'Quantity', render: (row) => String(row.quantity ?? '—') },
            ]} />
        </section> : null}
      </div> : null}
    </div>
  )
}

const axisTick = { fill: 'var(--muted)', fontSize: 10 }
const tooltipStyle = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--ink)' }

function Metric({ label, value, to, tone, compact, indicator, detail }: {
  label: string; value?: string | number; to: string; tone?: 'warning'
  compact?: boolean; indicator?: ReactElement; detail?: string
}) {
  return (
    <Link to={to} className={`panel dashboard-metric ${compact ? 'dashboard-metric-compact' : ''} ${tone ? `dashboard-metric-${tone}` : ''}`}>
      <div>
        <h2>{label}</h2>
        <div className="dashboard-metric-reading">
          <p>{value ?? '—'}</p>
          {detail ? <span>{detail}</span> : null}
        </div>
      </div>
      {indicator ? <div className="dashboard-metric-indicator">{indicator}</div> : null}
    </Link>
  )
}

function ChartFrame({ loading, failed, empty, children }: { loading: boolean; failed: boolean; empty: boolean; children: ReactElement }) {
  return <div className="dashboard-chart-frame">
    {loading ? <Skeleton /> : failed || empty ? <p>{failed ? 'Unable to load sales data' : 'No sales in this date range'}</p>
      : <ResponsiveContainer width="100%" height="100%" minWidth={0}>{children}</ResponsiveContainer>}
  </div>
}
