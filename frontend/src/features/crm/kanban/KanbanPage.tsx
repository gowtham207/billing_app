import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { GripVertical, Trash2 } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, ConfirmDialog, DataTable, Field, Modal, PageHeader, SelectField, StatusBadge, TextArea, useToast } from '@/components/common/ui'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { crmService } from '@/services/crm.service'
import { customerService } from '@/services/customer.service'
import type { Lead, StatusDefinition } from '@/types/api'
import { LeadSelect } from '@/features/crm/leads/LeadSelect'
import { CustomerSelect } from '@/features/crm/customers/CustomerSelect'
import { formatInr, fromPaise, toPaise } from '@/utils/money'

type LeadForm = {
  contact_name: string
  company_name: string
  phone: string
  email: string
  estimated_value: string
  source_id: string
  status_id: string
  assigned_to: string
  follow_up: string
  due_on: string
  new_source: string
}

const emptyLead = (): LeadForm => ({
  contact_name: '',
  company_name: '',
  phone: '',
  email: '',
  estimated_value: '',
  source_id: '',
  status_id: '',
  assigned_to: '',
  follow_up: '',
  due_on: '',
  new_source: '',
})

export function KanbanPage() {
  const session = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [source, setSource] = useState('')
  const [assignee, setAssignee] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Lead | null>(null)
  const [stageOpen, setStageOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [form, setForm] = useState<LeadForm>(emptyLead)
  const [stage, setStage] = useState({ label: '', status_key: '' })
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null)
  const [stageToDelete, setStageToDelete] = useState<StatusDefinition | null>(null)
  const [moveTo, setMoveTo] = useState('')
  const [deleting, setDeleting] = useState(false)
  const leads = useQuery({ queryKey: ['leads', 'board', q], queryFn: () => crmService.boardLeads(q) })
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: crmService.statuses })
  const groups = useQuery({ queryKey: ['status-groups'], queryFn: crmService.groups })
  const sources = useQuery({ queryKey: ['lead-sources'], queryFn: crmService.sources })
  const assignees = useQuery({ queryKey: ['assignees'], queryFn: crmService.assignees })
  const leadGroup = groups.data?.items.find((group) => group.module_key === 'crm' && group.entity_key === 'lead')
  const columns = (statuses.data?.items ?? []).filter((item) => item.status_group_id === leadGroup?.id && item.is_active).sort((a, b) => a.sort_order - b.sort_order)
  const people = assignees.data ?? []
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const visible = useMemo(() => (leads.data ?? []).filter((lead) => {
    if (source && lead.source_id !== source) return false
    if (assignee === 'unassigned') return !lead.assigned_to
    if (assignee && lead.assigned_to !== assignee) return false
    return true
  }), [leads.data, source, assignee])
  const columnIds = useMemo(() => new Set(columns.map((column) => column.id)), [columns])
  const nameOf = (id: string | null) => people.find((person) => person.id === id)?.full_name ?? (id ? 'Former member' : 'Unassigned')

  const convert = useMutation({
    mutationFn: crmService.convertLead,
    onSuccess: () => {
      toast('Customer created from lead')
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
        queryClient.invalidateQueries({ queryKey: ['customers-search'] }),
        queryClient.invalidateQueries({ queryKey: ['recent-customers'] }),
        queryClient.invalidateQueries({ queryKey: ['customer-summary'] }),
      ])
    },
    onError: (error) => toast(apiError(error), 'error'),
  })
  const move = useMutation({
    mutationFn: async ({ lead, status }: { lead: Lead; status: StatusDefinition }) => {
      if (status.status_key === 'converted') return convert.mutateAsync(lead.id)
      return crmService.leadStatus(lead.id, status.status_key)
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['leads'] }),
      queryClient.invalidateQueries({ queryKey: ['activities'] }),
    ]),
    onError: (error, { status }) => { if (status.status_key !== 'converted') toast(apiError(error), 'error') },
  })

  const onDragStart = (event: DragStartEvent) => setDraggingId(String(event.active.id))

  const onDragEnd = (event: DragEndEvent) => {
    setDraggingId(null)
    const status = columns.find((column) => column.id === event.over?.id)
    const lead = visible.find((item) => item.id === event.active.id)
    if (!status || !lead || lead.converted_customer_id || lead.status_id === status.id || move.isPending || convert.isPending) return
    move.mutate({ lead, status })
  }

  const dragging = visible.find((lead) => lead.id === draggingId) ?? null

  const openLead = (lead: Lead | null) => {
    setEditing(lead)
    const initial = columns.find((column) => column.is_initial) ?? columns[0]
    setForm(lead ? {
      contact_name: lead.contact_name,
      company_name: lead.company_name ?? '',
      phone: lead.phone ?? '',
      email: lead.email ?? '',
      estimated_value: lead.estimated_value ?? '',
      source_id: lead.source_id ?? '',
      status_id: lead.status_id ?? '',
      assigned_to: lead.assigned_to ?? '',
      follow_up: '',
      due_on: '',
      new_source: '',
    } : { ...emptyLead(), status_id: initial?.id ?? '', assigned_to: people.some((person) => person.id === session.user?.id) ? session.user?.id ?? '' : '' })
    setOpen(true)
  }

  const askDeleteStage = (column: StatusDefinition) => {
    const fallback = columns.find((item) => item.id !== column.id && item.is_initial) ?? columns.find((item) => item.id !== column.id)
    setMoveTo(fallback?.id ?? '')
    setStageToDelete(column)
  }

  const confirmDeleteLead = async () => {
    if (!leadToDelete) return
    setDeleting(true)
    try {
      await crmService.deleteLead(leadToDelete.id)
      toast('Lead deleted')
      setLeadToDelete(null)
      queryClient.invalidateQueries({ queryKey: ['leads'] })
    } catch (error) {
      toast(apiError(error), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const confirmDeleteStage = async () => {
    if (!stageToDelete) return
    setDeleting(true)
    try {
      await crmService.deleteStage(stageToDelete.id, moveTo || undefined)
      toast('Stage deleted')
      setStageToDelete(null)
      queryClient.invalidateQueries({ queryKey: ['statuses'] })
      queryClient.invalidateQueries({ queryKey: ['leads'] })
    } catch (error) {
      toast(apiError(error), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const saveLead = async () => {
    if (!form.contact_name.trim()) return toast('Lead name is required', 'error')
    setSaving(true)
    try {
      let sourceId = form.source_id || null
      if (form.new_source.trim()) {
        const created = await crmService.createSource(form.new_source.trim())
        sourceId = created.id
        queryClient.invalidateQueries({ queryKey: ['lead-sources'] })
      }
      const initial = columns.find((column) => column.is_initial) ?? columns[0]
      const body: Record<string, unknown> = {
        contact_name: form.contact_name.trim(),
        company_name: form.company_name.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        estimated_value: form.estimated_value.trim() ? form.estimated_value.replace(/,/g, '') : null,
        source_id: sourceId,
        assigned_to: form.assigned_to || null,
        branch_id: session.branchId || null,
      }
      if (editing && !editing.converted_customer_id && form.status_id) body.status_id = form.status_id
      else if (!editing && initial) body.status_id = initial.id
      const saved = editing
        ? await crmService.updateLead(editing.id, body)
        : await crmService.createLead({ ...body, lead_code: `LD-${Date.now().toString().slice(-6)}` })
      setOpen(false)
      queryClient.invalidateQueries({ queryKey: ['leads'] })
      if (form.follow_up.trim()) {
        await crmService.createActivity({
          activity_type: form.due_on ? 'task' : 'note',
          subject: form.follow_up.trim(),
          lead_id: saved.id,
          assigned_to: form.assigned_to || null,
          due_at: form.due_on ? `${form.due_on}T09:00:00` : null,
        })
        queryClient.invalidateQueries({ queryKey: ['activities'] })
      }
      toast('Lead saved')
    } catch (error) {
      toast(apiError(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const canWrite = session.can('crm.write')
  const canManageStages = session.can('workflows.manage')
  const stageLeadCount = stageToDelete ? (leads.data ?? []).filter((lead) => lead.status_id === stageToDelete.id).length : 0

  return (
    <div className="min-w-0">
      <PageHeader title="CRM Kanban" subtitle="New leads land in the first stage. Assign someone to follow each one up.">
        {session.can('workflows.manage') ? <Button variant="secondary" onClick={() => setStageOpen(true)}>Add stage</Button> : null}
        {canWrite ? <Button onClick={() => openLead(null)}>Add lead</Button> : null}
      </PageHeader>
      <div className="mb-3 flex w-full flex-wrap gap-2">
        <input className="control min-w-[12rem] flex-1 px-3 py-2 text-sm" aria-label="Search leads" placeholder="Search leads" value={q} onChange={(event) => setQ(event.target.value)} />
        <select className="control px-3 py-2 text-sm" aria-label="Lead source" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">All sources</option>
          {(sources.data?.items ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select className="control px-3 py-2 text-sm" aria-label="Lead owner" value={assignee} onChange={(event) => setAssignee(event.target.value)}>
          <option value="">Everyone</option>
          <option value="unassigned">Unassigned</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
        </select>
      </div>
      {leads.isError ? <p className="mb-3 text-sm text-danger">{apiError(leads.error)}</p> : null}
      {columns.length === 0 ? <p className="mb-3 text-sm text-muted">{leads.isLoading ? 'Loading leads…' : `${visible.length} saved lead${visible.length === 1 ? '' : 's'} are waiting for a pipeline stage.`}</p> : null}
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragCancel={() => setDraggingId(null)} onDragEnd={onDragEnd}>
        <div className="flex min-h-80 w-full items-stretch gap-3 overflow-x-auto pb-2">
          {columns.map((column, index) => {
            const cards = visible.filter((lead) => lead.status_id === column.id || (index === 0 && !columnIds.has(lead.status_id ?? '')))
            const value = cards.reduce((sum, lead) => sum + toPaise(lead.estimated_value), 0)
            return (
              <Column
                key={column.id}
                column={column}
                count={cards.length}
                value={formatInr(fromPaise(value))}
                leads={cards}
                canWrite={canWrite}
                busy={convert.isPending || move.isPending}
                canDeleteStage={canManageStages && columns.length > 1}
                onEdit={openLead}
                onConvert={(lead) => convert.mutate(lead.id)}
                onDeleteLead={setLeadToDelete}
                onDeleteStage={askDeleteStage}
                assigneeName={nameOf}
              />
            )
          })}
        </div>
        <DragOverlay dropAnimation={null} zIndex={80}>
          {dragging ? (
            <div className="panel cursor-grabbing p-3 text-sm shadow-lg">
              <CardPreview lead={dragging} owner={nameOf(dragging.assigned_to)} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <Modal title={editing ? 'Edit lead' : 'Add lead'} open={open} onClose={() => setOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Lead name" value={form.contact_name} onChange={(event) => setForm({ ...form, contact_name: event.target.value })} />
          <Field label="Company" value={form.company_name} onChange={(event) => setForm({ ...form, company_name: event.target.value })} />
          <Field label="Mobile" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          <Field label="Email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          <Field label="Expected value" value={form.estimated_value} onChange={(event) => setForm({ ...form, estimated_value: event.target.value })} />
          {editing && !editing.converted_customer_id ? <SelectField label="Stage" value={form.status_id} onChange={(event) => setForm({ ...form, status_id: event.target.value })}>
            <option value="">Current stage</option>
            {columns.filter((column) => column.status_key !== 'converted').map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
          </SelectField> : null}
          <SelectField label="Assign to" value={form.assigned_to} onChange={(event) => setForm({ ...form, assigned_to: event.target.value })}>
            <option value="">Unassigned</option>
            {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </SelectField>
          <SelectField label="Source" value={form.source_id} onChange={(event) => setForm({ ...form, source_id: event.target.value })}>
            <option value="">None</option>
            {(sources.data?.items ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
          <Field label="Or add a source" value={form.new_source} onChange={(event) => setForm({ ...form, new_source: event.target.value })} placeholder="Website, referral…" />
          <div className="sm:col-span-2">
            <TextArea label="Follow-up note" value={form.follow_up} onChange={(event) => setForm({ ...form, follow_up: event.target.value })} placeholder="What should the assignee do next?" />
          </div>
          <Field label="Follow-up date" type="date" value={form.due_on} onChange={(event) => setForm({ ...form, due_on: event.target.value })} />
          <div className="flex items-end">
            <Button onClick={saveLead} disabled={saving}>{saving ? 'Saving…' : 'Save lead'}</Button>
            {editing && !editing.converted_customer_id ? <Button variant="secondary" className="ml-2" disabled={saving || convert.isPending} onClick={() => convert.mutate(editing.id, { onSuccess: () => setOpen(false) })}>Convert to customer</Button> : null}
          </div>
        </div>
      </Modal>
      <Modal title="Add pipeline stage" open={stageOpen} onClose={() => setStageOpen(false)}>
        <div className="grid gap-3">
          <Field label="Label" value={stage.label} onChange={(event) => setStage({ ...stage, label: event.target.value })} />
          <Field label="Status key" value={stage.status_key} onChange={(event) => setStage({ ...stage, status_key: event.target.value })} />
          <Button onClick={async () => {
            if (!leadGroup) return toast('Lead status group was not found', 'error')
            try {
              await crmService.createStatus({ status_group_id: leadGroup.id, status_key: stage.status_key, label: stage.label, sort_order: columns.length + 1 })
              toast('Stage added')
              setStageOpen(false)
              queryClient.invalidateQueries({ queryKey: ['statuses'] })
            } catch (error) {
              toast(apiError(error), 'error')
            }
          }}>Save stage</Button>
        </div>
      </Modal>
      <ConfirmDialog
        open={Boolean(leadToDelete)}
        title="Delete lead"
        message={leadToDelete ? `Delete ${leadToDelete.contact_name}? This removes the lead from the board.` : ''}
        confirmLabel={deleting ? 'Deleting…' : 'Delete lead'}
        onClose={() => { if (!deleting) setLeadToDelete(null) }}
        onConfirm={() => { if (!deleting) void confirmDeleteLead() }}
      />
      <Modal title="Delete stage" open={Boolean(stageToDelete)} onClose={() => { if (!deleting) setStageToDelete(null) }}>
        <p className="text-sm text-muted">
          {stageLeadCount
            ? `${stageLeadCount} lead${stageLeadCount === 1 ? '' : 's'} in ${stageToDelete?.label} will move to the stage you choose. The column is then removed.`
            : `Delete the ${stageToDelete?.label ?? ''} stage?`}
        </p>
        {stageLeadCount ? (
          <div className="mt-3">
            <SelectField label="Move leads to" value={moveTo} onChange={(event) => setMoveTo(event.target.value)}>
              {columns.filter((column) => column.id !== stageToDelete?.id).map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
            </SelectField>
          </div>
        ) : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={() => setStageToDelete(null)} disabled={deleting}>Cancel</Button>
          <Button variant="danger" type="button" onClick={() => void confirmDeleteStage()} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete stage'}</Button>
        </div>
      </Modal>
    </div>
  )
}

function Column({ column, leads, count, value, canWrite, busy, canDeleteStage, onEdit, onConvert, onDeleteLead, onDeleteStage, assigneeName }: {
  column: StatusDefinition
  leads: Lead[]
  count: number
  value: string
  canWrite: boolean
  busy: boolean
  canDeleteStage: boolean
  onEdit: (lead: Lead) => void
  onConvert: (lead: Lead) => void
  onDeleteLead: (lead: Lead) => void
  onDeleteStage: (column: StatusDefinition) => void
  assigneeName: (id: string | null) => string
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  return (
    <section ref={setNodeRef} aria-label={column.label} className={`min-w-48 flex-1 basis-0 rounded-xl border p-2 ${isOver ? 'border-brand bg-brand/10' : 'border-line bg-(--surface-low)'}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <StatusBadge value={column.label} />
        <span className="mr-auto whitespace-nowrap text-xs font-semibold">{value}</span>
        <div className="flex items-center gap-2">
          <span className="status status-neutral">{count}</span>
          {canDeleteStage ? <button className="icon-button p-1 text-danger" type="button" aria-label={`Delete ${column.label} stage`} onClick={() => onDeleteStage(column)}><Trash2 size={12} /></button> : null}
        </div>
      </div>
      <div className="space-y-2">{leads.map((lead) => <Card key={lead.id} lead={lead} canWrite={canWrite} busy={busy} onEdit={onEdit} onConvert={onConvert} onDelete={onDeleteLead} assigneeName={assigneeName} />)}</div>
    </section>
  )
}

function Card({ lead, canWrite, busy, onEdit, onConvert, onDelete, assigneeName }: {
  lead: Lead
  canWrite: boolean
  busy: boolean
  onEdit: (lead: Lead) => void
  onConvert: (lead: Lead) => void
  onDelete: (lead: Lead) => void
  assigneeName: (id: string | null) => string
}) {
  const canDrag = canWrite && !lead.converted_customer_id && !busy
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: !canDrag })
  return (
    <article ref={setNodeRef} className={`panel rounded-lg p-2.5 text-sm ${isDragging ? 'opacity-40' : ''}`}>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          {canWrite ? <button type="button" className="block w-full text-left hover:text-brand" onClick={() => onEdit(lead)}><CardPreview lead={lead} owner={assigneeName(lead.assigned_to)} /></button>
            : <CardPreview lead={lead} owner={assigneeName(lead.assigned_to)} />}
        </div>
        {canDrag ? <button type="button" className="icon-button touch-none cursor-grab p-1 text-muted" {...listeners} {...attributes} aria-label={`Drag ${lead.contact_name}`}><GripVertical size={14} /></button> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs font-semibold">
        {lead.converted_customer_id ? <Link className="text-brand hover:underline" to={`/crm/customers?customer=${lead.converted_customer_id}`}>Open customer</Link> : null}
        {canWrite && !lead.converted_customer_id ? <Link className="text-brand hover:underline" to={`/crm/activities?lead=${lead.id}`}>Log activity</Link> : null}
        {canWrite && !lead.converted_customer_id ? <button className="text-brand hover:underline" type="button" disabled={busy} onClick={() => onConvert(lead)}>Convert</button> : null}
        {canWrite && !lead.converted_customer_id ? <button className="ml-auto text-danger" type="button" aria-label={`Delete ${lead.contact_name}`} onClick={() => onDelete(lead)}><Trash2 size={13} /></button> : null}
      </div>
    </article>
  )
}

function CardPreview({ lead, owner }: { lead: Lead; owner: string }) {
  return (
    <>
      <span className="block truncate font-semibold">{lead.company_name || lead.contact_name}</span>
      <span className="block font-display font-semibold text-brand">{formatInr(lead.estimated_value)}</span>
      {lead.company_name ? <span className="block truncate text-xs text-muted">{lead.contact_name}</span> : null}
      <span className="block truncate text-xs text-muted">Owner: {owner}</span>
    </>
  )
}

export function LeadsPage() {
  return <KanbanPage />
}

const emptyOpportunity = () => ({
  title: '',
  party: 'lead' as 'lead' | 'customer',
  party_id: '',
  expected_value: '',
  probability: '',
  expected_close_date: '',
  stage_id: '',
  owner_user_id: '',
})

export function OpportunitiesPage() {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const customerId = params.get('customer') ?? ''
  const canWrite = session.can('crm.write')
  const query = useQuery({ queryKey: ['opportunities', 'pipeline'], queryFn: crmService.pipeline })
  const leads = useQuery({ queryKey: ['leads', 'opportunity-picker'], queryFn: () => crmService.leads({ page_size: 100 }) })
  const customers = useQuery({ queryKey: ['customers', 'opportunity-picker'], queryFn: () => customerService.list({ page_size: 100 }) })
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: crmService.statuses })
  const groups = useQuery({ queryKey: ['status-groups'], queryFn: crmService.groups })
  const assignees = useQuery({ queryKey: ['assignees'], queryFn: crmService.assignees })
  const toast = useToast()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(() => ({ ...emptyOpportunity(), ...(customerId ? { party: 'customer' as const, party_id: customerId } : {}) }))
  const stageGroup = groups.data?.items.find((group) => group.module_key === 'crm' && group.entity_key === 'opportunity')
  const stages = (statuses.data?.items ?? []).filter((item) => item.status_group_id === stageGroup?.id && item.is_active).sort((a, b) => a.sort_order - b.sort_order)
  const people = assignees.data ?? []
  const leadName = (id: string | null) => {
    const lead = leads.data?.items.find((item) => item.id === id)
    return lead ? lead.company_name || lead.contact_name : null
  }
  const customerName = (id: string | null) => customers.data?.items.find((item) => item.id === id)?.display_name ?? null
  const stageName = (id: string | null) => stages.find((item) => item.id === id)?.label ?? '—'
  const ownerName = (id: string | null) => people.find((person) => person.id === id)?.full_name ?? '—'
  const rows = query.data ?? []
  const openDeals = rows.filter((item) => {
    const status = statuses.data?.items.find((entry) => entry.id === item.stage_id)
    return !status?.is_final && !['won', 'lost', 'cancelled', 'closed'].includes(status?.status_key ?? '')
  })
  const openValue = openDeals.reduce((sum, item) => sum + toPaise(item.expected_value), 0)
  const weightedValue = openDeals.reduce((sum, item) => sum + toPaise(item.expected_value) * Number(item.probability ?? 0) / 100, 0)
  const scored = openDeals.filter((item) => item.probability != null)
  const average = scored.length ? scored.reduce((sum, item) => sum + Number(item.probability), 0) / scored.length : null

  const closeCreate = () => {
    setOpen(false)
    if (customerId) setParams({}, { replace: true })
  }

  const openCreate = () => {
    const initial = stages.find((stage) => stage.is_initial) ?? stages[0]
    const owner = people.some((person) => person.id === session.user?.id) ? session.user?.id ?? '' : ''
    setForm({ ...emptyOpportunity(), stage_id: initial?.id ?? '', owner_user_id: owner })
    setOpen(true)
  }

  const save = async () => {
    if (!form.title.trim()) return toast('Deal title is required', 'error')
    if (!form.party_id) return toast(form.party === 'lead' ? 'Choose a lead' : 'Choose a customer', 'error')
    const probability = form.probability.trim() ? Number(form.probability) : null
    if (probability != null && (!Number.isFinite(probability) || probability < 0 || probability > 100)) {
      return toast('Enter a probability between 0 and 100', 'error')
    }
    setSaving(true)
    try {
      await crmService.createOpportunity({
        opportunity_code: `OP-${Date.now().toString().slice(-6)}`,
        title: form.title.trim(),
        lead_id: form.party === 'lead' ? form.party_id : null,
        customer_id: form.party === 'customer' ? form.party_id : null,
        expected_value: form.expected_value.trim() ? form.expected_value.replace(/,/g, '') : 0,
        probability,
        expected_close_date: form.expected_close_date || null,
        stage_id: form.stage_id || null,
        owner_user_id: form.owner_user_id || null,
      })
      toast('Opportunity saved')
      closeCreate()
      queryClient.invalidateQueries({ queryKey: ['opportunities'] })
    } catch (error) {
      toast(apiError(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader title="Opportunities" subtitle="A deal linked to a lead or an existing customer.">
        {canWrite ? <Button onClick={openCreate}>Add opportunity</Button> : null}
      </PageHeader>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <ForecastMetric label="Open pipeline" value={query.data && statuses.data ? formatInr(fromPaise(openValue)) : '—'} />
        <ForecastMetric label="Weighted forecast" value={query.data && statuses.data ? formatInr(fromPaise(weightedValue)) : '—'} />
        <ForecastMetric label="Average win probability" value={statuses.data && average != null ? `${Math.round(average)}%` : '—'} />
      </div>
      <DataTable
        rows={rows}
        empty={query.isLoading ? 'Loading opportunities…' : query.isError ? apiError(query.error) : 'No opportunities yet.'}
        rowKey={(item) => item.id}
        columns={[
          { key: 'opportunity_code', label: 'Code', render: (item) => <span className="font-mono text-brand">{item.opportunity_code}</span> },
          { key: 'title', label: 'Title', render: (item) => item.title },
          { key: 'party', label: 'For', render: (item) => item.customer_id ? <CustomerName id={item.customer_id} name={customerName(item.customer_id)} /> : item.lead_id ? <LeadName id={item.lead_id} name={leadName(item.lead_id)} /> : '—' },
          { key: 'stage_id', label: 'Stage', render: (item) => <StatusBadge value={stageName(item.stage_id)} /> },
          { key: 'expected_value', label: 'Expected value', render: (item) => formatInr(item.expected_value) },
          { key: 'probability', label: 'Probability', render: (item) => item.probability ? `${item.probability}%` : '—' },
          { key: 'expected_close_date', label: 'Close date', render: (item) => item.expected_close_date || '—' },
          { key: 'owner_user_id', label: 'Owner', render: (item) => ownerName(item.owner_user_id) },
        ]}
      />
      <Modal title="Add opportunity" open={canWrite && (open || Boolean(customerId))} onClose={closeCreate}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Deal title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          <SelectField label="Linked to" value={form.party} onChange={(event) => setForm({ ...form, party: event.target.value as 'lead' | 'customer', party_id: '' })}>
            <option value="lead">Lead</option>
            <option value="customer">Customer</option>
          </SelectField>
          {form.party === 'lead' ? (
            <LeadSelect label="Lead" value={form.party_id} onChange={(id) => setForm({ ...form, party_id: id })} />
          ) : (
            <CustomerSelect label="Customer" value={form.party_id} onChange={(id) => setForm({ ...form, party_id: id })} />
          )}
          <Field label="Expected value" value={form.expected_value} onChange={(event) => setForm({ ...form, expected_value: event.target.value })} />
          <Field label="Probability %" type="number" min={0} max={100} step="0.01" value={form.probability} onChange={(event) => setForm({ ...form, probability: event.target.value })} />
          <Field label="Expected close date" type="date" value={form.expected_close_date} onChange={(event) => setForm({ ...form, expected_close_date: event.target.value })} />
          <SelectField label="Stage" value={form.stage_id} onChange={(event) => setForm({ ...form, stage_id: event.target.value })}>
            <option value="">Prospecting</option>
            {stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
          </SelectField>
          <SelectField label="Owner" value={form.owner_user_id} onChange={(event) => setForm({ ...form, owner_user_id: event.target.value })}>
            <option value="">Unassigned</option>
            {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </SelectField>
          <div className="flex items-end">
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save opportunity'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function ForecastMetric({ label, value }: { label: string; value: string }) {
  return <div className="panel p-4"><p className="text-xs font-semibold text-muted">{label}</p><p className="mt-1 font-display text-xl font-bold text-brand">{value}</p></div>
}

function CustomerName({ id, name }: { id: string; name?: string | null }) {
  const customer = useQuery({ queryKey: ['customer', id], queryFn: () => customerService.get(id), enabled: !name })
  return <Link className="text-brand hover:underline" to={`/crm/customers/${id}`}>{name || customer.data?.display_name || 'Customer'}</Link>
}

function LeadName({ id, name }: { id: string; name?: string | null }) {
  const lead = useQuery({ queryKey: ['lead', id], queryFn: () => crmService.getLead(id), enabled: !name })
  return <span>{name || lead.data?.contact_name || 'Lead'}</span>
}

export function ActivitiesPage() {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: ['activities', page], queryFn: () => crmService.activities({ page }) })
  const people = useQuery({ queryKey: ['assignees'], queryFn: crmService.assignees })
  const leads = useQuery({ queryKey: ['leads', 'activity-names'], queryFn: () => crmService.leads({ page_size: 100 }) })
  const toast = useToast()
  const queryClient = useQueryClient()
  const [party, setParty] = useState(params.has('customer') ? 'customer' : 'lead')
  const [leadId, setLeadId] = useState(params.get('lead') ?? '')
  const [customerId, setCustomerId] = useState(params.get('customer') ?? '')
  const [action, setAction] = useState('')
  const [saving, setSaving] = useState(false)
  const canWrite = session.can('crm.write')
  const userName = (id: string | null) => {
    if (!id) return '—'
    if (id === session.user?.id) return session.user.full_name
    return people.data?.find((person) => person.id === id)?.full_name ?? '—'
  }
  const leadName = (id: string | null) => {
    if (!id) return ''
    const lead = leads.data?.items.find((item) => item.id === id)
    return lead ? (lead.company_name ? `${lead.contact_name} · ${lead.company_name}` : lead.contact_name) : ''
  }
  return (
    <div>
      <PageHeader title="Activities" subtitle="Each entry records who did it, the action, and when." />
      {canWrite ? (
        <form className="panel mb-4 grid gap-3 p-4 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)_auto]" onSubmit={async (event) => {
          event.preventDefault()
          if (!(party === 'lead' ? leadId : customerId)) return toast(`Choose a ${party}`, 'error')
          if (!action.trim()) return toast('Write the action', 'error')
          setSaving(true)
          try {
            await crmService.createActivity({ activity_type: 'note', subject: action.trim(), ...(party === 'lead' ? { lead_id: leadId } : { customer_id: customerId }) })
            setAction('')
            setLeadId('')
            setCustomerId('')
            setPage(1)
            if (params.size) setParams({}, { replace: true })
            toast('Activity added')
            queryClient.invalidateQueries({ queryKey: ['activities'] })
          } catch (error) {
            toast(apiError(error), 'error')
          } finally {
            setSaving(false)
          }
        }}>
          <SelectField label="Related to" value={party} onChange={(event) => setParty(event.target.value)}>
            <option value="lead">Lead</option>
            <option value="customer">Customer</option>
          </SelectField>
          {party === 'lead' ? <LeadSelect label="Lead" value={leadId} onChange={setLeadId} required />
            : <CustomerSelect label="Customer" value={customerId} onChange={setCustomerId} required />}
          <Field label="Action" value={action} onChange={(event) => setAction(event.target.value)} placeholder="Called, sent a quote, booked a visit…" required />
          <div className="flex items-end"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Log activity'}</Button></div>
        </form>
      ) : null}
      <DataTable
        rows={query.data?.items ?? []}
        empty={query.isLoading ? 'Loading activities…' : query.isError ? apiError(query.error) : 'No activities yet.'}
        rowKey={(item) => item.id}
        columns={[
          { key: 'user', label: 'User', render: (item) => userName(item.created_by) },
          { key: 'lead', label: 'Lead or customer', render: (item) => item.customer_id ? <CustomerName id={item.customer_id} /> : item.lead_id ? <LeadName id={item.lead_id} name={leadName(item.lead_id)} /> : '—' },
          { key: 'action', label: 'Action', render: (item) => item.subject },
          { key: 'created_at', label: 'Date and time', render: (item) => item.created_at ? new Date(item.created_at).toLocaleString() : '—' },
        ]}
      />
      {query.data && query.data.total > query.data.page_size ? <div className="mt-3 flex items-center justify-between gap-2 text-sm">
        <span>Page {page} of {Math.ceil(query.data.total / query.data.page_size)}</span>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button variant="secondary" disabled={page * query.data.page_size >= query.data.total} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </div> : null}
    </div>
  )
}
