export const ACCESS_MODULES = [
  { key: 'crm', label: 'CRM', detail: 'Customers, leads, opportunities, and activities', permissions: ['crm.read', 'crm.write'] },
  { key: 'inventory', label: 'Inventory', detail: 'Products, warehouses, and stock', permissions: ['inventory.read', 'inventory.write'] },
  { key: 'billing', label: 'Billing', detail: 'Quotations, sales orders, invoices, and payments', permissions: ['billing.read', 'billing.write'] },
  { key: 'purchasing', label: 'Purchasing', detail: 'Suppliers and purchase documents', permissions: ['purchasing.read', 'purchasing.write'] },
  { key: 'expenses', label: 'Expenses', detail: 'Expense records', permissions: ['expenses.read', 'expenses.write'] },
  { key: 'reports', label: 'Reports', detail: 'Sales, stock, and finance reports', permissions: ['reports.read'] },
] as const

const WRITE_ALIASES: Record<string, string> = {
  'customers.create': 'crm.write',
  'customers.update': 'crm.write',
  'customers.delete': 'crm.write',
  'products.create': 'inventory.write',
  'products.update': 'inventory.write',
  'products.delete': 'inventory.write',
  'invoices.create': 'billing.write',
  'invoices.quick': 'billing.write',
  'quotations.create': 'billing.write',
  'orders.create': 'billing.write',
  'invoices.post': 'billing.write',
  'invoices.cancel': 'billing.write',
  'payments.create': 'billing.write',
  'reports.view': 'reports.read',
  'settings.write': 'settings.write',
  'access.manage': 'access.manage',
  'workflows.manage': 'workflows.manage',
}

const FEATURE_OF: Record<string, string> = {
  'crm.read': 'crm',
  'crm.write': 'crm',
  'inventory.read': 'inventory',
  'inventory.write': 'inventory',
  'purchasing.read': 'purchasing',
  'purchasing.write': 'purchasing',
  'billing.read': 'billing',
  'billing.write': 'billing',
  'expenses.read': 'expenses',
  'expenses.write': 'expenses',
  'reports.read': 'analytics',
  'reports.write': 'analytics',
  'settings.write': 'settings',
  'access.manage': 'settings',
  'workflows.manage': 'crm',
}

export function allows(input: { permissions: string[]; roles: string[]; platformAdmin: boolean; modules?: string[] | null }, permission: string): boolean {
  if (permission === 'invoices.quick' && !input.modules?.includes('quick_billing')) return false
  const key = WRITE_ALIASES[permission] ?? permission
  const feature = FEATURE_OF[key]
  if (input.modules && feature && !input.modules.includes(feature)) return false
  if (input.platformAdmin || input.roles.includes('owner')) return true
  if (input.permissions.includes(key)) return true
  if (key.endsWith('.read')) return input.permissions.includes(`${key.slice(0, -5)}.write`)
  return false
}
