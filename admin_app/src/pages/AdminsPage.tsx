import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { adminApi, apiError, type AdminAccount } from '@/api'
import { useSession } from '@/session'
import { Button, DataTable, Field, Modal, PageHeader, StatusBadge, useToast } from '@/ui'
import { usePendingAction } from '@/usePendingAction'

const emptyForm = { full_name: '', email: '', password: '' }

export function AdminsPage() {
  const createAdmin = usePendingAction()
  const session = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const query = useQuery({ queryKey: ['admin-accounts', q], queryFn: () => adminApi.admins(q) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-accounts'] })
  return (
    <div className="space-y-4">
      <PageHeader title="Administrators" subtitle="Manage the accounts that can sign in to this console.">
        <Button onClick={() => setCreating(true)}><Plus size={16} /> Add administrator</Button>
      </PageHeader>
      <Modal title="Add administrator" open={creating} onClose={() => {
        if (createAdmin.pending) return
        setCreating(false)
        setForm(emptyForm)
      }}>
        <form className="space-y-4" aria-busy={createAdmin.pending} onSubmit={(event) => {
          event.preventDefault()
          void createAdmin.run(async () => {
            try {
              await adminApi.createAdmin(form)
              setForm(emptyForm)
              setCreating(false)
              toast('Administrator created')
              refresh()
            } catch (error) {
              toast(apiError(error), 'error')
            }
          })
        }}>
          <Field label="Name" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required />
          <Field label="Email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          <Field label="Password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={8} />
          <div className="flex justify-end">
            <Button type="submit" pendingLabel={createAdmin.pending ? 'Adding administrator…' : undefined}>Add administrator</Button>
          </div>
        </form>
      </Modal>
      <input aria-label="Search administrators" className="control w-full max-w-xs px-3 py-2 text-sm" placeholder="Search administrators" value={q} onChange={(event) => setQ(event.target.value)} />
      <DataTable
        rows={query.data ?? []}
        empty={query.isError ? apiError(query.error) : query.isLoading ? 'Loading administrators…' : q ? 'No administrators match your search.' : 'No administrators yet.'}
        rowKey={(admin) => admin.id}
        columns={[
          { key: 'full_name', label: 'Name', render: (admin: AdminAccount) => admin.full_name },
          { key: 'email', label: 'Email', render: (admin) => admin.email },
          { key: 'status', label: 'Status', render: (admin) => <StatusBadge value={admin.is_active ? 'Active' : 'Inactive'} /> },
          { key: 'last_login_at', label: 'Last login', render: (admin) => admin.last_login_at ? admin.last_login_at.slice(0, 16).replace('T', ' ') : '—' },
          { key: 'action', label: '', render: (admin) => admin.id === session.user?.id ? <span className="text-xs text-muted">You</span> : <Button variant="ghost" onClick={() => adminApi.updateAdmin(admin.id, { is_active: !admin.is_active }).then(refresh).catch((error) => toast(apiError(error), 'error'))}>{admin.is_active ? 'Disable' : 'Activate'}</Button> },
        ]}
      />
    </div>
  )
}
