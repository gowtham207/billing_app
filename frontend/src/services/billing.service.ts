import axios from 'axios'
import { api } from '@/services/api'
import type { BillingSettings, Invoice, InvoiceItem, Page, Payment, Product, TaxRate, Warehouse } from '@/types/api'

export type InvoiceProduct = Pick<Product, 'id' | 'name' | 'sku' | 'barcode' | 'description' | 'selling_price'>
export const invoiceTemplateOptions = [
  { layout: 'standard', label: 'Standard tax invoice', description: 'The original GST layout with seller, buyer, and delivery details.' },
  { layout: 'engineering', label: 'Engineering tax invoice', description: 'A monochrome invoice with PO details and signature boxes.' },
  { layout: 'letterhead', label: 'Business letterhead', description: 'A teal-accented company header with a billing and payment summary.' },
  { layout: 'compact', label: 'Compact tax invoice', description: 'A dense, black-and-white layout for invoices with many line items.' },
  { layout: 'classic_executive', label: 'Classic Executive', description: 'A navy item table and framed party details.' },
  { layout: 'modern_minimalist', label: 'Modern Minimalist', description: 'An open layout with fine rules and an understated total.' },
  { layout: 'teal_banner', label: 'Teal Banner', description: 'A full-width teal header and highlighted invoice total.' },
  { layout: 'teal_banner_bulk', label: 'Teal Banner · Bulk Items', description: 'A dense table with per-line CGST, SGST, and IGST for long invoices.' },
  { layout: 'compact_ledger', label: 'Compact Ledger', description: 'A ruled ledger that fits more line items on each page.' },
  { layout: 'two_column_sidebar', label: 'Two-Column Sidebar', description: 'A dark seller and invoice-details rail beside the items and totals.' },
  { layout: 'warm_editorial', label: 'Warm Editorial', description: 'Serif headings, a warm accent rule, and an open item table.' },
] as const
export type InvoiceTemplateLayout = typeof invoiceTemplateOptions[number]['layout']
export type InvoiceTemplate = { layout: InvoiceTemplateLayout; subtitle: string }

export function isStitchInvoiceLayout(layout: InvoiceTemplateLayout | undefined): boolean {
  return Boolean(layout && !['standard', 'engineering', 'letterhead', 'compact'].includes(layout))
}

export function invoiceTemplate(configuration?: Record<string, unknown>): InvoiceTemplate {
  const value = configuration?.invoice_template
  const layout = value && typeof value === 'object' && 'layout' in value
    ? invoiceTemplateOptions.find((option) => option.layout === value.layout)?.layout
    : undefined
  const subtitle = value && typeof value === 'object' && 'subtitle' in value && typeof value.subtitle === 'string' ? value.subtitle : ''
  return { layout: layout ?? 'standard', subtitle: layout ? subtitle : '' }
}

type BillingSettingsUpdate = Partial<BillingSettings> & {
  logo_data_url?: string | null
  invoice_template?: InvoiceTemplate
  invoice_next_number?: string
  invoice_sequence_reset?: BillingSettings['invoice_sequence']['reset']
}

async function updateSettings(body: BillingSettingsUpdate): Promise<BillingSettings> {
  try {
    return (await api.put<BillingSettings>('/billing/settings', body)).data
  } catch (error) {
    const detail = axios.isAxiosError(error) && error.response?.status === 422 ? error.response.data?.detail : null
    const rejectsOnlyLogo = Array.isArray(detail) && detail.length === 1
      && detail[0]?.type === 'extra_forbidden'
      && detail[0]?.loc?.join('.') === 'body.logo_data_url'
    if (body.logo_data_url === undefined || !rejectsOnlyLogo) {
      if (Array.isArray(detail) && detail.some((item) => item.type === 'extra_forbidden'
        && ['invoice_number_format', 'invoice_next_number', 'invoice_sequence_reset'].includes(item.loc?.[1]))) {
        throw new Error('The billing backend needs to be updated before changing invoice numbering.')
      }
      throw error
    }

    // Earlier billing APIs accept the logo through the configuration object.
    const { logo_data_url, ...settings } = body
    const { data: current } = await api.get<BillingSettings>('/billing/settings')
    if (!current.configuration) throw new Error('The billing backend needs to be updated before changing the company logo.')
    return (await api.put<BillingSettings>('/billing/settings', {
      ...settings,
      configuration: { ...current.configuration, ...settings.configuration, logo_data_url },
    })).data
  }
}

export const billingService = {
  settings: () => api.get<BillingSettings>('/billing/settings').then((response) => response.data),
  updateSettings,
  async removeLogo() {
    try {
      return (await api.delete<BillingSettings>('/billing/settings/logo')).data
    } catch (error) {
      if (!axios.isAxiosError(error) || ![404, 405].includes(error.response?.status ?? 0)) throw error
      return updateSettings({ logo_data_url: null })
    }
  },
  taxRates: () => api.get<Page<TaxRate>>('/billing/tax-rates', { params: { page_size: 100 } }).then((response) => response.data),
  createTaxRate: (body: { tax_code: string; name: string; rate: number }) => api.post<TaxRate>('/billing/tax-rates', body).then((response) => response.data),
  paymentMethods: () => api.get<Page<{ id: string; display_name?: string; name?: string }>>('/billing/payment-methods', { params: { page_size: 50 } }).then((response) => response.data),
}

export const invoiceService = {
  list: (page = 1, pageSize = 20) => api.get<Page<Invoice>>('/billing/invoices', { params: { page, page_size: pageSize } }).then((response) => response.data),
  payments: (id: string) => api.get<{ payment_id: string; payment_no: string; payment_date: string | null; amount_applied: string; payment_status: string; reference_no: string | null }[]>(`/billing/invoices/${id}/payments`).then((response) => response.data),
  get: (id: string) => api.get<Invoice>(`/billing/invoices/${id}`).then((response) => response.data),
  items: (id: string) => api.get<InvoiceItem[]>(`/billing/invoices/${id}/items`).then((response) => response.data),
  create: (body: Record<string, unknown>) => api.post<Invoice>('/billing/invoices', body).then((response) => response.data),
  createQuick: (body: Record<string, unknown>) => api.post<Invoice>('/billing/invoices/quick', body).then((response) => response.data),
  quickWarehouses: (branchId: string | null) => api.get<Warehouse[]>('/billing/invoices/quick/warehouses', { params: { branch_id: branchId ?? undefined } }).then((response) => response.data),
  quickProducts: (q = '', limit = 15) => api.get<InvoiceProduct[]>('/billing/invoices/quick/products', { params: { q, limit } }).then((response) => response.data),
  update: (id: string, body: Record<string, unknown>) => api.put<Invoice>(`/billing/invoices/${id}`, body).then((response) => response.data),
  approve: (id: string) => api.post<Invoice>(`/billing/invoices/${id}/approve`).then((response) => response.data),
  post: (id: string) => api.post<Invoice>(`/billing/invoices/${id}/post`).then((response) => response.data),
  cancel: (id: string) => api.post<Invoice>(`/billing/invoices/${id}/cancel`).then((response) => response.data),
  pdfBlob: async (id: string) => {
    const response = await api.get(`/billing/invoices/${id}/pdf`, { responseType: 'blob' })
    return response.data as Blob
  },
}

export const paymentService = {
  list: (page = 1, customerId?: string) => api.get<Page<Payment>>('/billing/payments', { params: { page, page_size: 20, customer_id: customerId || undefined } }).then((response) => response.data),
  create: (body: Record<string, unknown>) => api.post<Payment>('/billing/payments', body).then((response) => response.data),
  delete: (id: string) => api.delete(`/billing/payments/${id}`),
  allocate: (id: string, invoiceId: string, amount: string) =>
    api.post(`/billing/payments/${id}/allocate`, { allocations: [{ invoice_id: invoiceId, amount }] }).then((response) => response.data),
}

export type QuotationRecord = {
  id: string
  customer_id: string
  branch_id: string | null
  quotation_no: string
  quotation_date: string
  valid_until: string | null
  status_id: string | null
  subtotal: string
  discount_total: string
  tax_total: string
  grand_total: string
  notes: string | null
}

export type QuotationItemRecord = {
  id: string
  product_id: string | null
  description: string
  quantity: string
  unit_price: string
  discount_amount: string
  tax_rate: string
  line_total: string
}

export const quotationService = {
  list: (page = 1) => api.get<Page<QuotationRecord>>('/billing/quotations', { params: { page, page_size: 50 } }).then((response) => response.data),
  get: (id: string) => api.get<QuotationRecord>(`/billing/quotations/${id}`).then((response) => response.data),
  items: (id: string) => api.get<QuotationItemRecord[]>(`/billing/quotations/${id}/items`).then((response) => response.data),
  create: (body: Record<string, unknown>) => api.post<QuotationRecord>('/billing/quotations', body).then((response) => response.data),
  update: (id: string, body: Record<string, unknown>) => api.put<QuotationRecord>(`/billing/quotations/${id}`, body).then((response) => response.data),
  send: (id: string) => api.post<QuotationRecord>(`/billing/quotations/${id}/send`).then((response) => response.data),
  accept: (id: string) => api.post<QuotationRecord>(`/billing/quotations/${id}/accept`).then((response) => response.data),
  reject: (id: string) => api.post<QuotationRecord>(`/billing/quotations/${id}/reject`).then((response) => response.data),
  convert: (id: string) => api.post<{ id: string; order_no: string }>(`/billing/quotations/${id}/convert-to-order`).then((response) => response.data),
  remove: (id: string) => api.delete(`/billing/quotations/${id}`),
}

export type SalesOrderRecord = {
  id: string
  customer_id: string
  branch_id: string | null
  quotation_id: string | null
  order_no: string
  order_date: string
  status_id: string | null
  subtotal: string
  discount_total: string
  tax_total: string
  grand_total: string
  notes: string | null
}

export const orderService = {
  list: (page = 1) => api.get<Page<SalesOrderRecord>>('/billing/orders', { params: { page, page_size: 50 } }).then((response) => response.data),
  get: (id: string) => api.get<SalesOrderRecord>(`/billing/orders/${id}`).then((response) => response.data),
  items: (id: string) => api.get<QuotationItemRecord[]>(`/billing/orders/${id}/items`).then((response) => response.data),
  create: (body: Record<string, unknown>) => api.post<SalesOrderRecord>('/billing/orders', body).then((response) => response.data),
  update: (id: string, body: Record<string, unknown>) => api.put<SalesOrderRecord>(`/billing/orders/${id}`, body).then((response) => response.data),
  confirm: (id: string) => api.post<SalesOrderRecord>(`/billing/orders/${id}/confirm`).then((response) => response.data),
  cancel: (id: string) => api.post<SalesOrderRecord>(`/billing/orders/${id}/cancel`).then((response) => response.data),
  convert: (id: string) => api.post<Invoice>(`/billing/orders/${id}/convert-to-invoice`).then((response) => response.data),
  remove: (id: string) => api.delete(`/billing/orders/${id}`),
}

export const documentService = {
  list: (path: string, page = 1, pageSize = 20) => api.get<Page<Record<string, unknown>>>(path, { params: { page, page_size: pageSize } }).then((response) => response.data),
  create: (path: string, body: Record<string, unknown>) => api.post(path, body).then((response) => response.data),
  action: (path: string) => api.post(path).then((response) => response.data),
}
