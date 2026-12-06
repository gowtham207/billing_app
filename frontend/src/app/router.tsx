import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { useSession } from '@/hooks/session'
import { LoginPage, needsWorkspaceChoice, SelectOrganizationPage } from '@/features/auth/AuthPages'
import { BillingSettingsPage } from '@/features/billing/BillingSettingsPage'
import { BillingDashboardPage } from '@/features/billing/BillingDashboardPage'
import { InvoiceDetailPage, InvoiceEditorPage, InvoicesPage } from '@/features/billing/InvoicePages'
import { QuotationDetailPage, QuotationEditorPage, QuotationsPage } from '@/features/billing/QuotationPages'
import { SalesOrderDetailPage, SalesOrderEditorPage, SalesOrdersPage } from '@/features/billing/SalesOrderPages'
import { ActivitiesPage, KanbanPage, OpportunitiesPage } from '@/features/crm/kanban/KanbanPage'
import { CustomerDetailPage, CustomersPage } from '@/features/crm/customers/CustomersPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { CategoriesPage, MovementsPage, ProductDetailPage, ProductsPage, SimpleCatalogPage, StockPage } from '@/features/inventory/InventoryPages'
import { DocumentPage, ExpensesPage, OrganizationSettingsPage, PaymentsPage, PurchasingPage, ReportsPage, RolesPage, UsersPage } from '@/features/operations/OperationsPages'

function Guard({ children }: { children: ReactNode }) {
  const session = useSession()
  if (!session.ready) return <p className="grid min-h-screen place-items-center bg-canvas text-sm text-muted">Loading session…</p>
  if (!session.accessToken) return <Navigate to="/login" replace />
  if (needsWorkspaceChoice(session)) return <Navigate to="/select-organization" replace />
  return children
}

function Allow({ permission, children }: { permission: string | string[]; children: ReactNode }) {
  const session = useSession()
  const required = Array.isArray(permission) ? permission : [permission]
  if (!required.every(session.can)) return <Navigate to="/" replace />
  return children
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      <Route path="/select-organization" element={<SelectOrganizationPage />} />
      <Route element={<Guard><AppShell /></Guard>}>
        <Route index element={<DashboardPage />} />
        <Route path="crm/customers" element={<Allow permission="crm.read"><CustomersPage /></Allow>} />
        <Route path="crm/customers/:id" element={<Allow permission="crm.read"><CustomerDetailPage /></Allow>} />
        <Route path="crm/leads" element={<Allow permission="crm.read"><KanbanPage /></Allow>} />
        <Route path="crm/opportunities" element={<Allow permission="crm.read"><OpportunitiesPage /></Allow>} />
        <Route path="crm/activities" element={<Allow permission="crm.read"><ActivitiesPage /></Allow>} />
        <Route path="crm/kanban" element={<Allow permission="crm.read"><KanbanPage /></Allow>} />
        <Route path="inventory/products" element={<Allow permission="inventory.read"><ProductsPage /></Allow>} />
        <Route path="inventory/products/:id" element={<Allow permission="inventory.read"><ProductDetailPage /></Allow>} />
        <Route path="inventory/categories" element={<Allow permission="inventory.read"><CategoriesPage /></Allow>} />
        <Route path="inventory/brands" element={<Allow permission="inventory.read"><SimpleCatalogPage title="Brands" kind="brands" /></Allow>} />
        <Route path="inventory/units" element={<Allow permission="inventory.read"><SimpleCatalogPage title="Units" kind="units" /></Allow>} />
        <Route path="inventory/warehouses" element={<Allow permission="inventory.read"><SimpleCatalogPage title="Warehouses" kind="warehouses" /></Allow>} />
        <Route path="inventory/stock" element={<Allow permission="inventory.read"><StockPage /></Allow>} />
        <Route path="inventory/movements" element={<Allow permission="inventory.read"><MovementsPage /></Allow>} />
        <Route path="billing" element={<Allow permission="billing.read"><BillingDashboardPage /></Allow>} />
        <Route path="billing/quotations" element={<Allow permission="billing.read"><QuotationsPage /></Allow>} />
        <Route path="billing/quotations/new" element={<Allow permission="billing.write"><QuotationEditorPage /></Allow>} />
        <Route path="billing/quotations/:id/edit" element={<Allow permission="billing.write"><QuotationEditorPage /></Allow>} />
        <Route path="billing/quotations/:id" element={<Allow permission="billing.read"><QuotationDetailPage /></Allow>} />
        <Route path="billing/orders" element={<Allow permission="billing.read"><SalesOrdersPage /></Allow>} />
        <Route path="billing/orders/new" element={<Allow permission="billing.write"><SalesOrderEditorPage /></Allow>} />
        <Route path="billing/orders/:id/edit" element={<Allow permission="billing.write"><SalesOrderEditorPage /></Allow>} />
        <Route path="billing/orders/:id" element={<Allow permission="billing.read"><SalesOrderDetailPage /></Allow>} />
        <Route path="billing/invoices" element={<Allow permission="billing.read"><InvoicesPage /></Allow>} />
        <Route path="billing/invoices/new" element={<Allow permission="billing.write"><InvoiceEditorPage /></Allow>} />
        <Route path="billing/invoices/quick" element={<Allow permission="invoices.quick"><InvoiceEditorPage key="quick" quick /></Allow>} />
        <Route path="billing/invoices/:id/edit" element={<Allow permission="billing.write"><InvoiceEditorPage /></Allow>} />
        <Route path="billing/invoices/:id" element={<Allow permission="billing.read"><InvoiceDetailPage /></Allow>} />
        <Route path="billing/payments" element={<Allow permission="billing.read"><PaymentsPage /></Allow>} />
        <Route path="billing/credit-notes" element={<Allow permission="billing.read"><DocumentPage title="Credit notes" path="/billing/credit-notes" searchCustomers /></Allow>} />
        <Route path="billing/settings" element={<Allow permission={['billing.read', 'settings.write']}><BillingSettingsPage /></Allow>} />
        <Route path="purchasing" element={<Allow permission="purchasing.read"><PurchasingPage /></Allow>} />
        <Route path="expenses" element={<Allow permission="expenses.read"><ExpensesPage /></Allow>} />
        <Route path="reports" element={<Allow permission="reports.read"><ReportsPage /></Allow>} />
        <Route path="settings/organization" element={<Allow permission="settings.write"><OrganizationSettingsPage /></Allow>} />
        <Route path="settings/users" element={<Allow permission="access.manage"><UsersPage /></Allow>} />
        <Route path="settings/roles" element={<Allow permission="access.manage"><RolesPage /></Allow>} />
      </Route>
    </Routes>
  )
}
