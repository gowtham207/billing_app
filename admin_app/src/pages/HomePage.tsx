import { useQuery } from '@tanstack/react-query'
import { Building2, Download, ReceiptText, Shield, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, apiError } from '@/api'
import { Button, DataTable, PageHeader, StatusBadge } from '@/ui'

const colors = ['#07566b', '#117a94', '#486371', '#77cde4', '#b37927']
const number = new Intl.NumberFormat()

function money(amount: number, currency: string, compact = false) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 2 : undefined,
  }).format(amount)
}

function csvCell(value: string | number) {
  const text = String(value)
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function HomePage() {
  const [days, setDays] = useState(30)
  const [selectedCurrency, setSelectedCurrency] = useState('')
  const query = useQuery({ queryKey: ['admin-overview', days], queryFn: () => adminApi.overview(days) })
  const report = query.data
  const organizations = report?.organizations ?? []
  const currencies = [...new Set(organizations.flatMap((org) => org.billing.map((item) => item.currency)))].sort()
  const currency = currencies.includes(selectedCurrency) ? selectedCurrency : currencies[0]
  const activity = organizations.map((org) => {
    const billing = org.billing.find((item) => item.currency === currency)
    return { ...org, invoices: billing?.invoices ?? 0, total: Number(billing?.total ?? 0) }
  }).sort((a, b) => b.total - a.total || b.invoices - a.invoices)
  const leaders = activity.filter((org) => org.total > 0).slice(0, 5)
  const total = activity.reduce((sum, org) => sum + org.total, 0)
  const maximum = leaders[0]?.total ?? 1
  const active = organizations.filter((org) => org.status === 'active').length
  const cards = [
    { label: 'Organizations', value: number.format(organizations.length), detail: number.format(active) + ' active', Icon: Building2, to: '/organizations' },
    { label: 'Workspace users', value: number.format(report?.users ?? 0), detail: 'Registered workspace accounts', Icon: Users, to: '/users' },
    { label: 'Administrators', value: number.format(report?.administrators ?? 0), detail: 'Active platform accounts', Icon: Shield, to: '/admins' },
    { label: 'Invoice volume', value: currency ? money(total, currency, true) : '—', detail: 'Non-cancelled sales invoices', Icon: ReceiptText },
  ]

  function exportReport() {
    const rows = [
      ['Organization', 'Active members', 'Currency', 'Invoice count', 'Invoiced total', 'Status'],
      ...activity.map((org) => [org.name, org.members, currency ?? '', org.invoices, org.total, org.status]),
    ]
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'billing-activity-' + days + 'd.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Overview & reports" subtitle="Monitor organizations, user access, and billing activity across PeakSuite.">
        <select className="control px-2 text-sm" aria-label="Report period" value={days} onChange={(event) => setDays(Number(event.target.value))}>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
        <Button variant="secondary" disabled={!organizations.length} onClick={exportReport}><Download size={15} /> Export report</Button>
      </PageHeader>
      {query.isError && <p role="alert" className="notice">{apiError(query.error)} <button className="font-semibold underline" onClick={() => void query.refetch()}>Retry</button></p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, detail, Icon, to }) => {
          const content = <>
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted">{label}<span className="metric-icon"><Icon size={16} /></span></div>
            <p className="mt-2 text-[1.85rem] leading-tight font-semibold tracking-tight tabular-nums">{report ? value : '—'}</p>
            <p className="mt-1 text-xs text-muted">{detail}</p>
          </>
          return to
            ? <Link key={label} to={to} className="panel metric-card p-4">{content}</Link>
            : <section key={label} className="panel p-4">{content}</section>
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="panel min-w-0 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-semibold">Tenant billing volume</h2><p className="mt-1 text-xs text-muted">Top organizations by invoiced amount</p></div>
            {currencies.length > 1 && <select className="control px-2 py-1 text-xs" aria-label="Currency" value={currency} onChange={(event) => setSelectedCurrency(event.target.value)}>
              {currencies.map((code) => <option key={code}>{code}</option>)}
            </select>}
          </div>
          {leaders.length && currency ? (
            <div className="mt-5 flex gap-3">
              <div className="flex h-40 shrink-0 flex-col justify-between text-right text-[10px] text-muted" aria-hidden="true">
                {[1, 0.75, 0.5, 0.25, 0].map((fraction) => <span key={fraction}>{money(maximum * fraction, currency, true)}</span>)}
              </div>
              <ul className="billing-chart grid min-w-0 flex-1 gap-2" style={{ gridTemplateColumns: 'repeat(' + leaders.length + ', minmax(0, 1fr))' }}>
                {leaders.map((org, index) => (
                  <li key={org.id} className="min-w-0 text-center">
                    <div className="flex h-40 items-end justify-center">
                      <span className="w-3/5 max-w-14 rounded-t-sm" style={{ height: (org.total / maximum * 100) + '%', backgroundColor: colors[index] }} title={org.name + ' · ' + money(org.total, currency)} />
                    </div>
                    <span className="mt-2 block truncate text-xs text-muted" title={org.name}>{org.name}</span>
                    <span className="sr-only">{money(org.total, currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="grid min-h-44 place-items-center text-sm text-muted">{query.isLoading ? 'Loading billing activity…' : 'No billing volume in this period.'}</p>}
        </section>
        <section className="panel p-4 sm:p-5">
          <h2 className="font-semibold">Module adoption report</h2>
          <p className="mt-1 text-xs text-muted">Organizations with each module enabled</p>
          <ul className="mt-4 space-y-2.5">
            {report?.modules.map((module, index) => (
              <li key={module.name}>
                <div className="mb-1 flex justify-between gap-2 text-xs"><span>{module.name}</span><span className="shrink-0 text-muted">{module.enabled} / {organizations.length}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full" style={{ width: (module.enabled / organizations.length * 100) + '%', backgroundColor: colors[index % colors.length] }} />
                </div>
              </li>
            ))}
          </ul>
          {!report?.modules.length && <p className="text-sm text-muted">{query.isLoading ? 'Loading modules…' : 'No module adoption data.'}</p>}
        </section>
      </div>
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
          <h2 className="font-semibold">Tenant activity report</h2>
          <Link to="/organizations" className="text-xs font-semibold text-brand hover:underline">Manage organizations</Link>
        </div>
        <DataTable
          rows={activity}
          rowKey={(org) => org.id}
          empty={query.isLoading ? 'Loading tenant activity…' : 'No organizations to report.'}
          columns={[
            { key: 'name', label: 'Organization', render: (org) => <Link className="font-medium hover:underline" to={'/organizations/' + org.id}>{org.name}</Link> },
            { key: 'members', label: 'Active members', render: (org) => number.format(org.members) },
            { key: 'invoices', label: 'Invoices', render: (org) => number.format(org.invoices) },
            { key: 'total', label: 'Invoiced total', render: (org) => currency ? money(org.total, currency) : '—' },
            { key: 'status', label: 'Status', render: (org) => <StatusBadge value={org.status} /> },
          ]}
        />
      </section>
    </div>
  )
}
