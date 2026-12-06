import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { adminApi, apiError, type Branch, type Member, type Permission, type Role, type WorkspaceSettings } from '@/api'
import { Button, DataTable, Field, PageHeader, SelectField, StatusBadge, useToast } from '@/ui'
import { usePendingAction } from '@/usePendingAction'

export function OrganizationPage() {
  const createBranch = usePendingAction()
  const inviteMember = usePendingAction()
  const createRole = usePendingAction()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const organizations = useQuery({ queryKey: ['admin-orgs'], queryFn: () => adminApi.organizations() })
  const organization = organizations.data?.items.find((item) => item.id === id)
  const branches = useQuery({ queryKey: ['admin-branches', id], queryFn: () => adminApi.branches(id) })
  const members = useQuery({ queryKey: ['admin-members', id], queryFn: () => adminApi.members(id) })
  const roles = useQuery({ queryKey: ['admin-roles', id], queryFn: () => adminApi.roles(id) })
  const [profile, setProfile] = useState<{ display_name: string; legal_name: string; email: string; phone: string } | null>(null)
  const [branch, setBranch] = useState({ code: '', name: '', phone: '' })
  const [member, setMember] = useState({ email: '', full_name: '', password: '' })
  const [role, setRole] = useState({ role_key: '', name: '' })
  const [selectedRole, setSelectedRole] = useState('')
  const permissions = useQuery({ queryKey: ['admin-permissions'], queryFn: () => adminApi.permissions() })
  const assigned = useQuery({ queryKey: ['role-permissions', id, selectedRole], enabled: Boolean(selectedRole), queryFn: () => adminApi.rolePermissions(id, selectedRole) })
  const [notice, setNotice] = useState('')
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-branches', id] })
    queryClient.invalidateQueries({ queryKey: ['admin-members', id] })
    queryClient.invalidateQueries({ queryKey: ['admin-roles', id] })
    queryClient.invalidateQueries({ queryKey: ['admin-orgs'] })
  }
  if (!organization && organizations.isLoading) return <p className="text-sm text-muted">Loading organization…</p>
  if (!organization) return <p className="text-sm">Organization not found. <Link className="text-brand" to="/organizations">Back to organizations</Link></p>
  const current = profile ?? { display_name: organization.display_name, legal_name: organization.legal_name, email: organization.email ?? '', phone: organization.phone ?? '' }
  return (
    <div className="space-y-4">
      <PageHeader title={organization.display_name} subtitle={organization.code}>
        <StatusBadge value={organization.status} />
        <Button variant="secondary" onClick={() => adminApi.activateOrganization(id).then(refresh).catch((error) => toast(apiError(error), 'error'))}>Activate</Button>
        <Button variant="secondary" onClick={() => adminApi.deactivateOrganization(id).then(refresh).catch((error) => toast(apiError(error), 'error'))}>Suspend</Button>
        <Button variant="danger" onClick={() => { if (window.confirm('Delete this organization?')) adminApi.deleteOrganization(id).then(() => navigate('/organizations')).catch((error) => toast(apiError(error), 'error')) }}>Delete</Button>
      </PageHeader>
      <Link className="text-sm text-brand" to="/organizations">All organizations</Link>
      {notice ? <p className="notice">{notice}</p> : null}
      <form className="panel grid gap-3 p-4 md:grid-cols-2" onSubmit={async (event) => {
        event.preventDefault()
        try {
          await adminApi.updateOrganization(id, current)
          toast('Organization saved')
          refresh()
        } catch (error) {
          toast(apiError(error), 'error')
        }
      }}>
        <Field label="Display name" value={current.display_name} onChange={(event) => setProfile({ ...current, display_name: event.target.value })} />
        <Field label="Legal name" value={current.legal_name} onChange={(event) => setProfile({ ...current, legal_name: event.target.value })} />
        <Field label="Email" value={current.email} onChange={(event) => setProfile({ ...current, email: event.target.value })} />
        <Field label="Phone" value={current.phone} onChange={(event) => setProfile({ ...current, phone: event.target.value })} />
        <Button className="w-fit" type="submit">Save profile</Button>
      </form>
      <WorkspaceSettingsPanel id={id} />
      <section className="space-y-3">
        <h2 className="font-semibold">Branches</h2>
        <form className="flex flex-wrap gap-2" aria-busy={createBranch.pending} onSubmit={(event) => {
          event.preventDefault()
          void createBranch.run(async () => {
            try {
              await adminApi.createBranch(id, branch)
              setBranch({ code: '', name: '', phone: '' })
              toast('Branch created')
              refresh()
            } catch (error) {
              toast(apiError(error), 'error')
            }
          })
        }}>
          <Field label="Code" value={branch.code} onChange={(event) => setBranch({ ...branch, code: event.target.value })} required />
          <Field label="Name" value={branch.name} onChange={(event) => setBranch({ ...branch, name: event.target.value })} required />
          <Field label="Phone" value={branch.phone} onChange={(event) => setBranch({ ...branch, phone: event.target.value })} />
          <Button className="self-end" type="submit" pendingLabel={createBranch.pending ? 'Adding branch…' : undefined}>Add branch</Button>
        </form>
        <DataTable
          rows={branches.data ?? []}
          empty="No branches yet."
          rowKey={(item: Branch) => item.id}
          columns={[
            { key: 'code', label: 'Code', render: (item) => item.code },
            { key: 'name', label: 'Name', render: (item) => item.name },
            { key: 'phone', label: 'Phone', render: (item) => item.phone || '—' },
            { key: 'office', label: 'Head office', render: (item) => item.is_head_office ? 'Yes' : 'No' },
            { key: 'status', label: 'Status', render: (item) => <StatusBadge value={item.is_active ? 'Active' : 'Inactive'} /> },
            { key: 'action', label: '', render: (item) => item.is_active ? <Button variant="ghost" onClick={() => adminApi.deactivateBranch(id, item.id).then(refresh).catch((error) => toast(apiError(error), 'error'))}>Deactivate</Button> : null },
          ]}
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Users</h2>
        <form className="flex flex-wrap gap-2" aria-busy={inviteMember.pending} onSubmit={(event) => {
          event.preventDefault()
          void inviteMember.run(async () => {
            try {
              const created = await adminApi.inviteMember(id, { ...member, password: member.password || undefined })
              setMember({ email: '', full_name: '', password: '' })
              setNotice(created.temporary_password ? `Temporary password for ${member.email}: ${created.temporary_password}` : 'User invited.')
              toast('User invited')
              refresh()
            } catch (error) {
              toast(apiError(error), 'error')
            }
          })
        }}>
          <Field label="Name" value={member.full_name} onChange={(event) => setMember({ ...member, full_name: event.target.value })} />
          <Field label="Email" type="email" value={member.email} onChange={(event) => setMember({ ...member, email: event.target.value })} required />
          <Field label="Password" type="password" value={member.password} onChange={(event) => setMember({ ...member, password: event.target.value })} />
          <Button className="self-end" type="submit" pendingLabel={inviteMember.pending ? 'Adding user…' : undefined}>Add user</Button>
        </form>
        <DataTable
          rows={members.data ?? []}
          empty="No users in this organization."
          rowKey={(item: Member) => item.id}
          columns={[
            { key: 'full_name', label: 'Name', render: (item) => item.full_name },
            { key: 'email', label: 'Email', render: (item) => item.email },
            { key: 'joined_at', label: 'Joined', render: (item) => item.joined_at ? item.joined_at.slice(0, 10) : '—' },
            { key: 'status', label: 'Status', render: (item) => <StatusBadge value={item.member_status} /> },
            { key: 'action', label: '', render: (item) => <Button variant="ghost" onClick={() => adminApi.setMemberStatus(id, item.id, item.member_status === 'active' ? 'disabled' : 'active').then(refresh).catch((error) => toast(apiError(error), 'error'))}>{item.member_status === 'active' ? 'Disable' : 'Activate'}</Button> },
          ]}
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Roles</h2>
        <form className="flex flex-wrap gap-2" aria-busy={createRole.pending} onSubmit={(event) => {
          event.preventDefault()
          void createRole.run(async () => {
            try {
              await adminApi.createRole(id, role)
              setRole({ role_key: '', name: '' })
              toast('Role created')
              refresh()
            } catch (error) {
              toast(apiError(error), 'error')
            }
          })
        }}>
          <Field label="Role name" value={role.name} onChange={(event) => setRole({ ...role, name: event.target.value })} required />
          <Field label="Role key" value={role.role_key} onChange={(event) => setRole({ ...role, role_key: event.target.value })} required />
          <Button className="self-end" type="submit" pendingLabel={createRole.pending ? 'Adding role…' : undefined}>Add role</Button>
        </form>
        <DataTable
          rows={roles.data?.items ?? []}
          empty="No roles yet."
          rowKey={(item: Role) => item.id}
          columns={[
            { key: 'name', label: 'Role', render: (item) => <button className="font-medium text-brand" onClick={() => setSelectedRole(item.id)}>{item.name}</button> },
            { key: 'role_key', label: 'Key', render: (item) => item.role_key },
            { key: 'description', label: 'Description', render: (item) => item.description || '—' },
            { key: 'type', label: 'Type', render: (item) => <StatusBadge value={item.is_system ? 'System' : 'Custom'} /> },
            { key: 'action', label: '', render: (item) => item.is_system ? null : <Button variant="ghost" onClick={() => adminApi.deleteRole(id, item.id).then(refresh).catch((error) => toast(apiError(error), 'error'))}>Delete</Button> },
          ]}
        />
        <ModuleAccess
          role={roles.data?.items.find((item) => item.id === selectedRole)}
          permissions={permissions.data ?? []}
          assigned={assigned.data?.permission_ids ?? []}
          onChange={async (ids) => {
            try {
              await adminApi.setRolePermissions(id, selectedRole, ids)
              queryClient.invalidateQueries({ queryKey: ['role-permissions', id, selectedRole] })
            } catch (error) {
              toast(apiError(error), 'error')
            }
          }}
        />
      </section>
    </div>
  )
}

function WorkspaceSettingsPanel({ id }: { id: string }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const workspace = useQuery({ queryKey: ['admin-workspace', id], queryFn: () => adminApi.workspace(id) })
  const [draft, setDraft] = useState<WorkspaceSettings | null>(null)
  const source = workspace.data
  const current = draft ?? (source ? { ...source, website: source.website ?? '', tax_registration_no: source.tax_registration_no ?? '' } : null)
  if (!current) return <p className="text-sm text-muted">Loading workspace settings…</p>
  const update = (patch: Partial<WorkspaceSettings>) => setDraft({ ...current, website: current.website ?? '', tax_registration_no: current.tax_registration_no ?? '', ...patch })
  return (
    <form
      className="panel space-y-4 p-4"
      onSubmit={async (event) => {
        event.preventDefault()
        try {
          await adminApi.updateWorkspace(id, {
            theme: current.theme,
            brand_color: current.brand_color,
            website: current.website ?? '',
            tax_registration_no: current.tax_registration_no ?? '',
            default_currency: current.default_currency,
            timezone: current.timezone,
            tax_inclusive_pricing: current.tax_inclusive_pricing,
            allow_partial_payment: current.allow_partial_payment,
            default_payment_terms_days: Number(current.default_payment_terms_days),
            default_due_days: Number(current.default_due_days),
            features: Object.fromEntries(current.features
              .filter((feature) => source?.features.find((saved) => saved.key === feature.key)?.enabled !== feature.enabled)
              .map((feature) => [feature.key, feature.enabled])),
          })
          setDraft(null)
          await queryClient.invalidateQueries({ queryKey: ['admin-workspace', id] })
          toast('Workspace settings saved')
        } catch (error) {
          toast(apiError(error), 'error')
        }
      }}
    >
      <div>
        <h2 className="font-semibold">Theme and workspace</h2>
        <p className="text-sm text-muted">These settings apply to the billing app for this organization.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <SelectField label="Theme" value={current.theme} onChange={(event) => update({ theme: event.target.value as 'light' | 'dark' })}>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </SelectField>
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Brand color</span>
          <input className="h-10 w-full cursor-pointer rounded-lg border border-line bg-card px-2" type="color" value={current.brand_color || '#2563EB'} onChange={(event) => update({ brand_color: event.target.value })} />
        </label>
        <Field label="Website" value={current.website ?? ''} onChange={(event) => update({ website: event.target.value })} />
        <Field label="GSTIN" value={current.tax_registration_no ?? ''} onChange={(event) => update({ tax_registration_no: event.target.value })} />
        <Field label="Currency" maxLength={3} value={current.default_currency} onChange={(event) => update({ default_currency: event.target.value.toUpperCase() })} />
        <Field label="Timezone" value={current.timezone} onChange={(event) => update({ timezone: event.target.value })} />
        <Field label="Payment terms (days)" type="number" min={0} value={current.default_payment_terms_days} onChange={(event) => update({ default_payment_terms_days: Number(event.target.value) })} />
        <Field label="Due days" type="number" min={0} value={current.default_due_days} onChange={(event) => update({ default_due_days: Number(event.target.value) })} />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-brand" checked={current.tax_inclusive_pricing} onChange={(event) => update({ tax_inclusive_pricing: event.target.checked })} />
          Prices include tax
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-brand" checked={current.allow_partial_payment} onChange={(event) => update({ allow_partial_payment: event.target.checked })} />
          Allow partial payments
        </label>
      </div>
      <div>
        <h2 className="font-semibold">Features</h2>
        <p className="mb-3 text-sm text-muted">Turn a feature off to hide it for everyone in this organization, including the owner.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {current.features.map((feature) => (
            <label key={feature.key} className="flex items-center gap-3 rounded-lg border border-line p-3 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-brand"
                checked={feature.enabled}
                onChange={(event) => update({ features: current.features.map((item) => item.key === feature.key ? { ...item, enabled: event.target.checked } : item) })}
              />
              <span>
                <span className="block font-medium">{feature.name}</span>
                {feature.key === 'quick_billing' && <span className="block text-xs text-muted">Allow staff with billing access to post walk-in bills.</span>}
              </span>
            </label>
          ))}
        </div>
      </div>
      <Button className="w-fit" type="submit">Save workspace</Button>
    </form>
  )
}

const MODULES = [
  { label: 'CRM', detail: 'Customers, leads, opportunities, and activities', permissions: ['crm.read', 'crm.write'] },
  { label: 'Inventory', detail: 'Products, warehouses, and stock', permissions: ['inventory.read', 'inventory.write'] },
  { label: 'Billing', detail: 'Quotations, orders, invoices, and payments', permissions: ['billing.read', 'billing.write'] },
  { label: 'Purchasing', detail: 'Suppliers and purchase documents', permissions: ['purchasing.read', 'purchasing.write'] },
  { label: 'Expenses', detail: 'Expense records', permissions: ['expenses.read', 'expenses.write'] },
  { label: 'Reports', detail: 'Sales, stock, and finance reports', permissions: ['reports.read'] },
]

function ModuleAccess({ role, permissions, assigned, onChange }: { role?: Role; permissions: Permission[]; assigned: string[]; onChange: (ids: string[]) => void }) {
  if (!role) return <p className="text-sm text-muted">Select a role to choose the modules it can open.</p>
  const locked = role.role_key === 'owner'
  const ids = new Set(assigned)
  const idFor = (key: string) => permissions.find((item) => item.permission_key === key)?.id
  const enabled = (keys: string[]) => keys.every((key) => {
    const permissionId = idFor(key)
    return Boolean(permissionId && ids.has(permissionId))
  })
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold">Module access</h3>
      <p className="mb-3 text-sm text-muted">{locked ? 'The owner can open every module.' : 'Turn on the modules this role can open, such as CRM only or CRM, billing, and inventory.'}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {MODULES.map((item) => (
          <label key={item.label} className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-brand"
              checked={locked || enabled(item.permissions)}
              disabled={locked}
              onChange={(event) => {
                const managed = new Set(MODULES.flatMap((module) => module.permissions))
                const next = new Set(assigned.filter((permissionId) => {
                  const key = permissions.find((permission) => permission.id === permissionId)?.permission_key
                  return key ? !managed.has(key) : true
                }))
                for (const module of MODULES) {
                  const turnOn = module.label === item.label ? event.target.checked : enabled(module.permissions)
                  if (!turnOn) continue
                  for (const key of module.permissions) {
                    const permissionId = idFor(key)
                    if (permissionId) next.add(permissionId)
                  }
                }
                onChange([...next])
              }}
            />
            <span>
              <span className="block font-medium">{item.label}</span>
              <span className="block text-xs text-muted">{item.detail}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
