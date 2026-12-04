import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowRight, CircleAlert, Clock3, ReceiptText, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button, DataTable, Skeleton, StatusBadge } from '@/components/common/ui'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { dashboardService } from '@/services/dashboard.service'
import type { Invoice } from '@/types/api'

const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const billDateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function paymentStatus(invoice: Invoice, today: string) {
  if (Number(invoice.balance_due) <= 0) return 'Paid'
  if (invoice.due_date && invoice.due_date < today) return 'Overdue'
  return Number(invoice.amount_paid) > 0 ? 'Partially paid' : 'Unpaid'
}

export function BillingDashboardPage() {
  const { organizationId } = useSession()
  const [days, setDays] = useState(30)
  const [currency, setCurrency] = useState('')
  const summary = useQuery({
    queryKey: ['billing-dashboard', organizationId, days, currency],
    queryFn: () => dashboardService.billing(days, currency),
    placeholderData: keepPreviousData,
  })
  const data = summary.data
  const isoCurrency = /^[a-z]{3}$/i.test(data?.currency ?? '')
  const format = new Intl.NumberFormat('en-IN', isoCurrency ? { style: 'currency', currency: data?.currency } : {})
  const money = (value: string | number) => isoCurrency ? format.format(Number(value)) : `${data?.currency ?? ''} ${format.format(Number(value))}`.trim()
  const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
  const coverage = data && Number(data.billed) > 0 ? Math.min(100, Math.round(Number(data.collected) / Number(data.billed) * 100)) : 0
  const trend = data?.trend.map((point) => ({ day: point.day, amount: Number(point.amount) })) ?? []
  const cards = data ? [
    { label: 'Total billed', value: money(data.billed), detail: `${data.bills} ${data.bills === 1 ? 'bill' : 'bills'}`, icon: ReceiptText, tone: 'bg-brand/10 text-brand', to: '/billing/invoices' },
    { label: 'Collected', value: money(data.collected), detail: 'Applied to bills', icon: ArrowDownLeft, tone: 'bg-success/10 text-success', to: '/billing/payments' },
    { label: 'Outstanding', value: money(data.outstanding), detail: `${data.unpaid} ${data.unpaid === 1 ? 'bill' : 'bills'} with a balance`, icon: Wallet, tone: 'bg-brand/10 text-brand', to: '/billing/invoices' },
    { label: 'Overdue', value: money(data.overdue), detail: `${data.overdue_count} ${data.overdue_count === 1 ? 'bill' : 'bills'} past due`, icon: Clock3, tone: 'bg-warning/10 text-warning', to: '/billing/invoices' },
  ] : []

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="page-title">Billing dashboard</h1>
          <p className="mt-1 text-sm text-muted">Sales bills, collections, and balances for this organization.</p>
        </div>
        {data && data.currencies.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-muted">
            Currency
            <select className="control px-3 py-2 text-ink" value={currency || data.currency} onChange={(event) => setCurrency(event.target.value)}>
              {data.currencies.map((code) => <option key={code}>{code}</option>)}
            </select>
          </label>
        )}
      </header>
      {summary.isPending && <div aria-label="Loading billing dashboard" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => <Skeleton key={key} />)}
      </div>}
      {summary.isError && <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <p className="flex items-center gap-2"><CircleAlert size={16} /> {apiError(summary.error)}</p>
        <Button variant="secondary" onClick={() => void summary.refetch()}>Retry</Button>
      </div>}
      {data && <div className={`space-y-5 ${summary.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={summary.isPlaceholderData}>
        <section aria-label="All-time billing totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ label, value, detail, icon: Icon, tone, to }) => (
            <Link to={to} key={label} className="panel min-w-0 space-y-2 p-4 hover:border-brand">
              <span className="flex items-center justify-between gap-2 text-sm font-medium text-muted">{label}<span className={`rounded-lg p-2 ${tone}`}><Icon size={17} aria-hidden="true" /></span></span>
              <strong className="block font-display text-2xl leading-tight wrap-anywhere tabular-nums">{value}</strong>
              <span className="block text-xs text-muted">{detail}</span>
            </Link>
          ))}
        </section>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section className="panel min-w-0 p-4">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-semibold">Billing trend</h2><p className="mt-1 text-xs text-muted">Daily billed amount by invoice date</p></div>
              <select aria-label="Billing trend period" className="control px-3 py-1.5 text-sm" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {[7, 30, 90].map((period) => <option key={period} value={period}>Last {period} days</option>)}
              </select>
            </div>
            <div className="h-60">
              {trend.some((point) => point.amount > 0) ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={trend} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 3" />
                    <XAxis dataKey="day" minTickGap={28} tickFormatter={(day: string) => dayFormat.format(new Date(day))} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis width={55} tickFormatter={(value: number) => compact.format(value)} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip labelFormatter={(day) => dayFormat.format(new Date(String(day)))} formatter={(value) => [money(Number(value)), 'Billed']} contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)', borderRadius: 8 }} />
                    <Bar dataKey="amount" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="grid h-full place-items-center text-sm text-muted">No billed amounts in this period.</p>}
            </div>
          </section>
          <section className="panel flex flex-col gap-4 p-4">
            <div><h2 className="font-semibold">Collection progress</h2><p className="mt-1 text-xs text-muted">All-time bill balances</p></div>
            <div>
              <p className="mb-2 font-display text-3xl font-bold tabular-nums">{coverage}% <span className="text-sm font-medium text-muted">collected</span></p>
              <progress aria-label="Share of billed amount collected" className="h-2 w-full overflow-hidden rounded-full bg-line [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-brand [&::-moz-progress-bar]:bg-brand" value={coverage} max={100} />
            </div>
            <dl className="divide-y divide-line text-sm">
              <div className="flex justify-between gap-3 py-2"><dt className="text-muted">Collected</dt><dd className="font-semibold">{money(data.collected)}</dd></div>
              <div className="flex justify-between gap-3 py-2"><dt className="text-muted">Outstanding</dt><dd className="font-semibold">{money(data.outstanding)}</dd></div>
              <div className="flex justify-between gap-3 py-2"><dt className="text-muted">Of which overdue</dt><dd className="font-semibold">{money(data.overdue)}</dd></div>
            </dl>
            <Link to="/billing/payments" className="mt-auto inline-flex w-fit items-center gap-1 text-sm font-semibold text-brand hover:underline">View payments <ArrowRight size={14} /></Link>
          </section>
        </div>
        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 className="font-semibold">Recent bills</h2>
            <Link to="/billing/invoices" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">View all bills <ArrowRight size={14} /></Link>
          </div>
          <DataTable rows={data.recent} rowKey={(invoice) => invoice.id} empty="No bills to show." columns={[
            { key: 'number', label: 'Bill number', render: (invoice) => <Link className="font-semibold text-brand hover:underline" to={`/billing/invoices/${invoice.id}`}>{invoice.invoice_no}</Link> },
            { key: 'date', label: 'Bill date', render: (invoice) => billDateFormat.format(new Date(invoice.invoice_date)) },
            { key: 'due', label: 'Due date', render: (invoice) => invoice.due_date ? billDateFormat.format(new Date(invoice.due_date)) : '—' },
            { key: 'total', label: 'Total', render: (invoice) => money(invoice.grand_total) },
            { key: 'balance', label: 'Balance', render: (invoice) => money(invoice.balance_due ?? 0) },
            { key: 'status', label: 'Payment status', render: (invoice) => <StatusBadge value={paymentStatus(invoice, data.today)} /> },
          ]} />
        </section>
      </div>}
    </div>
  )
}
