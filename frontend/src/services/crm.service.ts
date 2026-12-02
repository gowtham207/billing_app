import { api } from '@/services/api'
import type { Activity, Customer, Lead, Opportunity, Page, StatusDefinition, StatusGroup } from '@/types/api'

async function collectPages<T>(fetchPage: (page: number) => Promise<Page<T>>) {
  const items: T[] = []
  for (let page = 1; ; page++) {
    const result = await fetchPage(page)
    items.push(...result.items)
    if (page * result.page_size >= result.total || result.items.length === 0) return items
  }
}

export const crmService = {
  leads: (params: { page?: number; page_size?: number; q?: string }) => api.get<Page<Lead>>('/crm/leads', { params }).then((response) => response.data),
  boardLeads: (q: string) => collectPages((page) => crmService.leads({ page, page_size: 100, q: q.trim() })),
  getLead: (id: string) => api.get<Lead>(`/crm/leads/${id}`).then((response) => response.data),
  createLead: (body: Record<string, unknown>) => api.post<Lead>('/crm/leads', body).then((response) => response.data),
  updateLead: (id: string, body: Record<string, unknown>) => api.put<Lead>(`/crm/leads/${id}`, body).then((response) => response.data),
  leadStatus: (id: string, status: string) => api.patch<Lead>(`/crm/leads/${id}/status`, { status }).then((response) => response.data),
  convertLead: (id: string) => api.post<Customer>(`/crm/leads/${id}/convert`).then((response) => response.data),
  deleteLead: (id: string) => api.delete(`/crm/leads/${id}`),
  deleteStage: (id: string, moveTo?: string) => api.delete(`/crm/lead-stages/${id}`, { params: moveTo ? { move_to: moveTo } : undefined }),
  assignees: () => api.get<{ id: string; full_name: string; email: string }[]>('/crm/assignees').then((response) => response.data),
  sources: () => api.get<Page<{ id: string; name: string }>>('/crm/lead-sources', { params: { page_size: 100 } }).then((response) => response.data),
  createSource: (name: string) => api.post<{ id: string; name: string }>('/crm/lead-sources', { name }).then((response) => response.data),
  opportunities: (params: { page?: number; q?: string }) =>
    api.get<Page<Opportunity>>('/crm/opportunities', { params: { page_size: 100, ...params } }).then((response) => response.data),
  pipeline: () => collectPages((page) => crmService.opportunities({ page })),
  createOpportunity: (body: Record<string, unknown>) => api.post<Opportunity>('/crm/opportunities', body).then((response) => response.data),
  stage: (id: string, status: string) => api.patch<Opportunity>(`/crm/opportunities/${id}/stage`, { status }).then((response) => response.data),
  activities: (params: { page?: number; q?: string }) =>
    api.get<Page<Activity>>('/crm/activities', { params: { page_size: 50, ...params } }).then((response) => response.data),
  createActivity: (body: Record<string, unknown>) => api.post<Activity>('/crm/activities', body).then((response) => response.data),
  completeActivity: (id: string) => api.patch(`/crm/activities/${id}/complete`),
  myTasks: () => api.get<Activity[]>('/crm/activities/my-tasks').then((response) => response.data),
  statuses: () => api.get<Page<StatusDefinition>>('/workflows/statuses', { params: { page_size: 100 } }).then((response) => response.data),
  groups: () => api.get<Page<StatusGroup>>('/workflows/status-groups', { params: { page_size: 100 } }).then((response) => response.data),
  createStatus: (body: Record<string, unknown>) => api.post<StatusDefinition>('/workflows/statuses', body).then((response) => response.data),
}
