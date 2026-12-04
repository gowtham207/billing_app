import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, apiError, type Permission, type Role } from '@/api'
import { Button, Field, Modal, PageHeader, SelectField, useToast } from '@/ui'
import { usePendingAction } from '@/usePendingAction'

const emptyRole = { name: '', role_key: '', description: '' }

export function RolesPage() {
  const [organizationId, setOrganizationId] = useState('')
  const organizations = useQuery({ queryKey: ['admin-orgs'], queryFn: () => adminApi.organizations() })
  const currentId = organizationId || organizations.data?.items[0]?.id || ''

  return (
    <div className="space-y-4">
      <PageHeader title="Roles" subtitle="Create organization roles, choose their permissions, and assign them to workspace users.">
        <SelectField label="Organization" value={currentId} disabled={!organizations.data?.items.length} onChange={(event) => setOrganizationId(event.target.value)}>
          {!organizations.data?.items.length && <option value="">{organizations.isPending ? 'Loading organizations…' : 'No organizations'}</option>}
          {organizations.data?.items.map((organization) => <option key={organization.id} value={organization.id}>{organization.display_name}</option>)}
        </SelectField>
      </PageHeader>
      {organizations.isError && <p role="alert" className="text-danger">{apiError(organizations.error)}</p>}
      {currentId && <OrganizationRoles key={currentId} organizationId={currentId} />}
    </div>
  )
}

function OrganizationRoles({ organizationId }: { organizationId: string }) {
  const [roleId, setRoleId] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(emptyRole)
  const create = usePendingAction()
  const toast = useToast()
  const queryClient = useQueryClient()
  const roleKey = ['admin-roles', organizationId]
  const roles = useQuery({ queryKey: roleKey, queryFn: () => adminApi.roles(organizationId) })
  const role = roles.data?.items.find((item) => item.id === roleId)

  return (
    <>
      <div className="panel flex flex-wrap items-end gap-3 p-4">
        <SelectField label="Role" value={role?.id ?? ''} onChange={(event) => setRoleId(event.target.value)}>
          <option value="">{roles.isPending ? 'Loading roles…' : 'Select a role'}</option>
          {roles.data?.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </SelectField>
        <Button onClick={() => { setForm(emptyRole); setCreating(true) }}><Plus size={16} /> Add role</Button>
        {roles.isError && <p role="alert" className="text-sm text-danger">{apiError(roles.error)}</p>}
      </div>
      <Modal title="Add role" open={creating} onClose={() => { if (!create.pending) setCreating(false) }}>
        <form className="space-y-4" aria-busy={create.pending} onSubmit={(event) => {
          event.preventDefault()
          void create.run(async () => {
            try {
              const { data } = await adminApi.createRole(organizationId, form)
              queryClient.setQueryData<Awaited<ReturnType<typeof adminApi.roles>>>(roleKey, (previous) => previous
                ? { ...previous, total: previous.total + 1, items: [...previous.items, data] }
                : { items: [data], total: 1, page: 1, page_size: 100 })
              setRoleId(data.id)
              setCreating(false)
              toast('Role created')
            } catch (error) {
              toast(apiError(error), 'error')
            }
          })
        }}>
          <Field label="Role name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          <Field label="Role key" value={form.role_key} onChange={(event) => setForm({ ...form, role_key: event.target.value })} required />
          <Field label="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          <Button type="submit" pendingLabel={create.pending ? 'Creating role…' : undefined}>Create role</Button>
        </form>
      </Modal>
      {role && <div key={role.id} className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <RolePermissions organizationId={organizationId} role={role} />
        <RoleAssignments organizationId={organizationId} role={role} />
      </div>}
    </>
  )
}

function RolePermissions({ organizationId, role }: { organizationId: string; role: Role }) {
  const [draft, setDraft] = useState<string[] | null>(null)
  const save = usePendingAction()
  const toast = useToast()
  const queryClient = useQueryClient()
  const permissionKey = ['role-permissions', organizationId, role.id]
  const locked = role.role_key === 'owner'
  const catalog = useQuery({ queryKey: ['admin-permissions', ''], queryFn: () => adminApi.permissions() })
  const assigned = useQuery({
    queryKey: permissionKey,
    queryFn: () => adminApi.rolePermissions(organizationId, role.id),
    enabled: !locked,
  })
  const selected = draft ?? assigned.data?.permission_ids ?? []
  const selectedKeys = new Set(catalog.data?.filter((permission) => selected.includes(permission.id)).map((permission) => permission.permission_key))
  const missingBillingLookups = ['crm', 'inventory'].filter((module) => !selectedKeys.has(`${module}.read`) && !selectedKeys.has(`${module}.write`))
  const groups = new Map<string, Permission[]>()
  for (const permission of catalog.data ?? []) {
    const group = groups.get(permission.module_key)
    if (group) group.push(permission)
    else groups.set(permission.module_key, [permission])
  }

  return (
    <section className="panel space-y-3 p-4">
      <h2 className="font-semibold">Permissions</h2>
      {locked && <p className="text-sm text-muted">The owner has all permissions.</p>}
      {(catalog.isPending || (!locked && assigned.isPending)) && <p className="text-sm text-muted">Loading permissions…</p>}
      {(catalog.isError || assigned.isError) && <p role="alert" className="text-sm text-danger">{apiError(catalog.error ?? assigned.error)}</p>}
      {catalog.isSuccess && !catalog.data.length && <p className="text-sm text-muted">No permission keys have been created.</p>}
      {selectedKeys.has('billing.write') && missingBillingLookups.length > 0 && (
        <p className="text-sm text-muted">Billing editors use CRM and inventory lookups. Grant {missingBillingLookups.map((module) => `${module}.read`).join(' and ')} through this role or another assigned role.</p>
      )}
      {(locked || assigned.isSuccess) && [...groups].map(([module, permissions]) => (
        <fieldset key={module} disabled={locked || save.pending} className="space-y-2 rounded-lg border border-line px-3 pb-3">
          <legend className="px-1 text-sm font-medium">{module}</legend>
          {permissions.map((permission) => (
            <label key={permission.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand" checked={locked || selected.includes(permission.id)} onChange={(event) => {
                setDraft(event.target.checked ? [...selected, permission.id] : selected.filter((id) => id !== permission.id))
              }} />
              <span>{permission.permission_key}{permission.description && <span className="block text-xs text-muted">{permission.description}</span>}</span>
            </label>
          ))}
        </fieldset>
      ))}
      {!locked && <Button disabled={!draft || !catalog.isSuccess || !assigned.isSuccess} pendingLabel={save.pending ? 'Saving permissions…' : undefined} onClick={() => void save.run(async () => {
        try {
          await adminApi.setRolePermissions(organizationId, role.id, selected)
          queryClient.setQueryData(permissionKey, { permission_ids: selected })
          setDraft(null)
          toast('Permissions saved')
        } catch (error) {
          toast(apiError(error), 'error')
        }
      })}>Save permissions</Button>}
    </section>
  )
}

function RoleAssignments({ organizationId, role }: { organizationId: string; role: Role }) {
  const [memberId, setMemberId] = useState('')
  const assign = usePendingAction()
  const toast = useToast()
  const queryClient = useQueryClient()
  const memberships = useQuery({ queryKey: ['admin-memberships'], queryFn: adminApi.memberships })
  const members = (memberships.data ?? []).filter((member) => member.organization_id === organizationId && member.member_status !== 'removed')
  const assigned = members.filter((member) => member.role_ids.includes(role.id))
  const available = members.filter((member) => !member.role_ids.includes(role.id))
  const locked = role.role_key === 'owner'

  return (
    <section className="panel space-y-3 p-4">
      <h2 className="font-semibold">Assigned users</h2>
      {memberships.isError && <p role="alert" className="text-sm text-danger">{apiError(memberships.error)}</p>}
      {memberships.isPending && <p className="text-sm text-muted">Loading users…</p>}
      {memberships.isSuccess && (assigned.length ? (
        <ul className="divide-y divide-line">
          {assigned.map((member) => <li key={member.id} className="break-words py-2 text-sm">{member.full_name}<span className="block text-xs text-muted">{member.email}</span></li>)}
        </ul>
      ) : <p className="text-sm text-muted">No users have this role.</p>)}
      {!locked && memberships.isSuccess && <form className="space-y-3 border-t border-line pt-3" onSubmit={(event) => {
        event.preventDefault()
        if (!available.some((member) => member.id === memberId)) return
        void assign.run(async () => {
          try {
            await adminApi.addMembershipRole(organizationId, memberId, role.id)
            await queryClient.invalidateQueries({ queryKey: ['admin-memberships'] })
            setMemberId('')
            toast('Role assigned')
          } catch (error) {
            toast(apiError(error), 'error')
          }
        })
      }}>
        <SelectField label="Workspace user" value={memberId} disabled={!available.length || assign.pending} onChange={(event) => setMemberId(event.target.value)}>
          <option value="">{available.length ? 'Select a user' : 'No unassigned members'}</option>
          {available.map((member) => <option key={member.id} value={member.id}>{member.full_name} ({member.email})</option>)}
        </SelectField>
        <Button type="submit" disabled={!memberId} pendingLabel={assign.pending ? 'Assigning role…' : undefined}>Assign role</Button>
        <Link to="/users" className="block text-sm text-brand hover:underline">Manage organization membership in Workspace users</Link>
      </form>}
    </section>
  )
}
