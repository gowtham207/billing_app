import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, apiError, type Permission } from '@/api'
import { Button, DataTable, Field, PageHeader, useToast } from '@/ui'
import { usePendingAction } from '@/usePendingAction'

export function PermissionsPage() {
  const createPermission = usePendingAction()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [form, setForm] = useState({ permission_key: '', module_key: '', description: '' })
  const query = useQuery({ queryKey: ['admin-permissions', q], queryFn: () => adminApi.permissions(q) })
  return (
    <div className="space-y-4">
      <PageHeader title="Permissions" subtitle="Keys that roles can grant inside an organization.">
        <Link to="/roles" className="text-sm font-medium text-brand hover:underline">Manage roles</Link>
      </PageHeader>
      <form className="panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[1fr_0.9fr_1.35fr_auto]" aria-busy={createPermission.pending} onSubmit={(event) => {
        event.preventDefault()
        void createPermission.run(async () => {
          try {
            await adminApi.createPermission(form)
            setForm({ permission_key: '', module_key: '', description: '' })
            toast('Permission created')
            queryClient.invalidateQueries({ queryKey: ['admin-permissions'] })
          } catch (error) {
            toast(apiError(error), 'error')
          }
        })
      }}>
        <Field label="Permission key" value={form.permission_key} onChange={(event) => setForm({ ...form, permission_key: event.target.value })} required />
        <Field label="Module" value={form.module_key} onChange={(event) => setForm({ ...form, module_key: event.target.value })} required />
        <Field label="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <Button className="self-end" type="submit" pendingLabel={createPermission.pending ? 'Adding permission…' : undefined}>Add permission</Button>
      </form>
      <input aria-label="Search permissions" className="control w-full max-w-xs px-3 py-2 text-sm" placeholder="Search key or description" value={q} onChange={(event) => setQ(event.target.value)} />
      <DataTable
        rows={query.data ?? []}
        empty={query.isError ? apiError(query.error) : query.isLoading ? 'Loading permissions…' : q ? 'No permissions match your search.' : 'No permissions yet.'}
        rowKey={(item: Permission) => item.id}
        columns={[
          { key: 'module_key', label: 'Module', render: (item) => <span className="status status-info">{item.module_key}</span> },
          { key: 'permission_key', label: 'Permission', render: (item) => item.permission_key },
          { key: 'description', label: 'Description', render: (item) => item.description || '—' },
          { key: 'action', label: '', render: (item) => item.is_builtin ? <span className="text-xs text-muted">Built-in</span> : <Button variant="ghost" className="text-danger" onClick={() => adminApi.deletePermission(item.id).then(() => queryClient.invalidateQueries({ queryKey: ['admin-permissions'] })).catch((error) => toast(apiError(error), 'error'))}>Delete</Button> },
        ]}
      />
    </div>
  )
}
