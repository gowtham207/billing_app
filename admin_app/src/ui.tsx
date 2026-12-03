import { Eye, EyeOff, LoaderCircle, X } from 'lucide-react'
import { createContext, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

const ToastContext = createContext<(message: string, tone?: 'ok' | 'error') => void>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; tone: 'ok' | 'error' }[]>([])
  const push = (message: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now()
    setToasts((current) => [...current, { id, message, tone }])
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 5000)
  }
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed right-4 bottom-4 z-50 flex w-80 flex-col gap-2">
        {toasts.map((toast) => <div key={toast.id} className={`rounded-lg px-3 py-2 text-sm text-white ${toast.tone === 'error' ? 'bg-danger' : 'bg-navy'}`}>{toast.message}</div>)}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}

export function Button({ variant = 'primary', className = '', pendingLabel, disabled, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  pendingLabel?: string
}) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-electric',
    secondary: 'control text-ink hover:bg-brand/10',
    danger: 'bg-danger text-white',
    ghost: 'text-ink hover:bg-brand/10',
  }
  return (
    <button className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`} {...props} disabled={disabled || Boolean(pendingLabel)} aria-busy={pendingLabel ? true : props['aria-busy']}>
      {pendingLabel ? <><LoaderCircle size={16} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" />{pendingLabel}</> : children}
    </button>
  )
}

export function Field({ label, type, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      <span className="relative block">
        <input className={`control w-full px-3 py-2 ${password ? 'pr-10' : ''} ${className}`} type={password && visible ? 'text' : type} {...props} />
        {password ? (
          <button type="button" className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted hover:text-ink" aria-label={visible ? 'Hide password' : 'Show password'} onMouseDown={(event) => event.preventDefault()} onClick={() => setVisible((current) => !current)}>
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        ) : null}
      </span>
    </label>
  )
}

export function SelectField({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      <select className="control w-full px-3 py-2" {...props}>{children}</select>
    </label>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

export function StatusBadge({ value }: { value: string }) {
  const normalized = value.toLowerCase()
  const tone = ['active', 'yes'].includes(normalized) ? 'success' : ['pending', 'invited', 'suspended'].includes(normalized) ? 'warning' : ['disabled', 'removed', 'inactive', 'archived'].includes(normalized) ? 'danger' : normalized === 'system' ? 'info' : 'neutral'
  return <span className={`status status-${tone}`}>{value}</span>
}

export function DataTable<T>({ columns, rows, empty, rowKey }: {
  columns: { key: string; label: string; render: (row: T) => ReactNode }[]
  rows: T[]
  empty: string
  rowKey: (row: T) => string
}) {
  return (
    <div className="data-table">
      <table className="min-w-full text-left text-sm">
        <thead>
          <tr>{columns.map((column) => <th key={column.key} className="px-3 py-2 font-medium">{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <tr><td className="px-3 py-6 text-muted" colSpan={Math.max(columns.length, 1)}>{empty}</td></tr> : rows.map((row) => (
            <tr key={rowKey(row)} className="border-t border-line">
              {columns.map((column) => <td key={column.key} className="px-3 py-2 align-middle">{column.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Modal({ title, open, onClose, children, wide = false }: { title: string; open: boolean; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const element = dialog.current
    if (open && element && !element.open) element.showModal()
    return () => element?.close()
  }, [open])

  if (!open) return null
  return (
    <dialog ref={dialog} aria-labelledby={heading} className={`admin-modal panel ${wide ? 'max-w-2xl' : 'max-w-md'}`} onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => {
      if (event.target !== event.currentTarget) return
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
    }}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={heading} className="font-semibold">{title}</h2>
          <button className="rounded p-1 text-muted hover:bg-brand/10" type="button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-4">{children}</div>
    </dialog>
  )
}
