import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { adminApi, apiError } from '@/api'
import { Button, DataTable, PageHeader } from '@/ui'

export function UserAuditPage() {
  const { userId } = useParams()
  return <AuditLog key={userId ?? 'all'} userId={userId} />
}

function AuditLog({ userId }: { userId?: string }) {
  const [page, setPage] = useState(1)
  const audit = useQuery({
    queryKey: ['admin-user-audit', userId, page],
    queryFn: () => adminApi.auditLogs(page, userId),
  })
  const user = audit.data?.user
  const pageCount = Math.max(1, Math.ceil((audit.data?.total ?? 0) / (audit.data?.page_size ?? 25)))

  return (
    <div className="space-y-4">
      <PageHeader title={user ? `Audit log for ${user.full_name}` : 'User audit log'} subtitle={user?.email}>
        {userId && <Link to="/user-audit" className="text-sm font-medium text-brand hover:underline">All audit entries</Link>}
      </PageHeader>
      <DataTable
        rows={audit.data?.items ?? []}
        rowKey={(entry) => entry.id}
        empty={audit.isError ? apiError(audit.error) : audit.isPending ? 'Loading audit entries…' : 'No audit entries found.'}
        columns={[
          { key: 'date', label: 'Date and time', render: (entry) => new Date(entry.created_at).toLocaleString() },
          { key: 'actor', label: 'User', render: (entry) => entry.actor_user_id && !userId
            ? <Link to={`/users/${entry.actor_user_id}/audit`} className="text-brand hover:underline">{entry.actor_email ?? entry.actor_user_id}</Link>
            : entry.actor_email ?? '—' },
          { key: 'organization', label: 'Organization', render: (entry) => entry.organization_name ?? '—' },
          { key: 'action', label: 'Action', render: (entry) => entry.action },
          { key: 'entity', label: 'Record type', render: (entry) => entry.entity_type.replaceAll('_', ' ') },
          { key: 'entity_id', label: 'Record ID', render: (entry) => entry.entity_id ?? '—' },
        ]}
      />
      {(page > 1 || pageCount > 1) && <div className="flex items-center justify-end gap-3 text-sm">
        <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page} of {Math.max(page, pageCount)}</span>
        <Button variant="secondary" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</Button>
      </div>}
    </div>
  )
}
