import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { FieldLabel } from '@/components/common/ui'
import { crmService } from '@/services/crm.service'
import type { Lead } from '@/types/api'

type LeadSelectProps = {
  value: string
  onChange: (leadId: string) => void
  label?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  allowEmpty?: boolean
  emptyLabel?: string
}

function detail(lead: Lead) {
  return [lead.company_name, lead.phone, lead.email].filter(Boolean).join(' · ')
}

function labelOf(lead: Lead) {
  return lead.company_name ? `${lead.contact_name} · ${lead.company_name}` : lead.contact_name
}

export function LeadSelect({ value, onChange, label, placeholder = 'Search leads', required, disabled, allowEmpty, emptyLabel = 'All leads' }: LeadSelectProps) {
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const selected = useQuery({ queryKey: ['lead', value], enabled: Boolean(value), queryFn: () => crmService.getLead(value) })
  const results = useQuery({
    queryKey: ['leads-search', query],
    enabled: open,
    queryFn: () => crmService.leads({ q: query || undefined, page_size: 20 }),
  })
  const matches = results.data?.items ?? []

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(text.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [text])

  useEffect(() => {
    setActive(0)
  }, [query, open])

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const pick = (leadId: string) => {
    onChange(leadId)
    setText('')
    setOpen(false)
  }

  const chooseActive = () => {
    if (allowEmpty && active === 0) {
      pick('')
      return
    }
    const lead = matches[allowEmpty ? active - 1 : active]
    if (lead) pick(lead.id)
  }

  return (
    <label className="block text-sm">
      {label ? <FieldLabel label={label} required={required} /> : null}
      <div className="relative" ref={box}>
        <input
          className="control w-full px-3 py-2"
          role="combobox"
          aria-required={required}
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          placeholder={value ? (selected.data ? labelOf(selected.data) : placeholder) : placeholder}
          value={open ? text : selected.data ? labelOf(selected.data) : ''}
          onFocus={() => {
            if (disabled) return
            setText('')
            setOpen(true)
          }}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            const count = matches.length + (allowEmpty ? 1 : 0)
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setOpen(true)
              setActive((index) => Math.min(index + 1, Math.max(count - 1, 0)))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === 'Enter' && open) {
              event.preventDefault()
              chooseActive()
            } else if (event.key === 'Escape') {
              setOpen(false)
              setText('')
            }
          }}
        />
        {required ? <input className="sr-only" tabIndex={-1} value={value} required onChange={() => undefined} aria-hidden="true" /> : null}
        {open && !disabled ? (
          <ul className="panel absolute z-30 mt-1 max-h-64 w-full overflow-auto py-1 shadow-lg" role="listbox">
            {allowEmpty ? (
              <li>
                <button type="button" className={`block w-full px-3 py-2 text-left text-sm ${active === 0 ? 'bg-brand/10' : ''}`} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActive(0)} onClick={() => pick('')}>{emptyLabel}</button>
              </li>
            ) : null}
            {results.isLoading ? <li className="px-3 py-2 text-sm text-muted">Searching leads…</li> : null}
            {!results.isLoading && matches.length === 0 ? <li className="px-3 py-2 text-sm text-muted">No leads found</li> : null}
            {matches.map((lead, index) => {
              const position = allowEmpty ? index + 1 : index
              return (
                <li key={lead.id}>
                  <button type="button" className={`block w-full px-3 py-2 text-left ${position === active ? 'bg-brand/10' : ''}`} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActive(position)} onClick={() => pick(lead.id)}>
                    <span className="block text-sm font-medium">{lead.contact_name}</span>
                    {detail(lead) ? <span className="block text-xs text-muted">{detail(lead)}</span> : null}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>
    </label>
  )
}
