import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CalendarCheck2,
  ChevronDown,
  ChevronsLeft,
  ClipboardList,
  Contact,
  CreditCard,
  FileMinus,
  FileText,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeft,
  Plus,
  Receipt,
  Ruler,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  Tags,
  Target,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '@/hooks/session'
import { accessService, dashboardService } from '@/services/dashboard.service'
import './AppShell.css'

type NavItem = { label: string; to: string; icon: LucideIcon; end?: boolean; access?: string }
type NavGroup = { label: string; icon: LucideIcon; to?: string; end?: boolean; access?: string; children?: NavItem[] }

const sections: { label: string; items: NavGroup[] }[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Workspace',
    items: [
      {
        label: 'CRM',
        icon: Users,
        access: 'crm.read',
        children: [
          { label: 'Customers', to: '/crm/customers', icon: UserRound },
          { label: 'Leads', to: '/crm/leads', icon: Contact },
          { label: 'Opportunities', to: '/crm/opportunities', icon: Target },
          { label: 'Activities', to: '/crm/activities', icon: CalendarCheck2 },
        ],
      },
      {
        label: 'Inventory',
        icon: Package,
        access: 'inventory.read',
        children: [
          { label: 'Products', to: '/inventory/products', icon: Package },
          { label: 'Categories', to: '/inventory/categories', icon: Tags },
          { label: 'Brands', to: '/inventory/brands', icon: Tags },
          { label: 'Units', to: '/inventory/units', icon: Ruler },
          { label: 'Warehouses', to: '/inventory/warehouses', icon: Warehouse },
          { label: 'Stock Management', to: '/inventory/stock', icon: Boxes },
          { label: 'Stock Movements', to: '/inventory/movements', icon: ArrowLeftRight },
        ],
      },
      {
        label: 'Billing',
        icon: Receipt,
        access: 'billing.read',
        children: [
          { label: 'Billing Dashboard', to: '/billing', icon: LayoutDashboard, end: true },
          { label: 'Quotations', to: '/billing/quotations', icon: FileText },
          { label: 'Sales Orders', to: '/billing/orders', icon: ClipboardList },
          { label: 'Bills', to: '/billing/invoices', icon: Receipt },
          { label: 'Quick billing', to: '/billing/invoices/quick', icon: Zap, access: 'invoices.quick' },
          { label: 'Payments', to: '/billing/payments', icon: CreditCard },
          { label: 'Credit Notes', to: '/billing/credit-notes', icon: FileMinus },
          { label: 'Billing Settings', to: '/billing/settings', icon: Settings, access: 'settings.write' },
        ],
      },
    ],
  },
  {
    label: 'Finance',
    items: [
      { label: 'Purchasing', to: '/purchasing', icon: ShoppingCart, access: 'purchasing.read' },
      { label: 'Expenses', to: '/expenses', icon: Wallet, access: 'expenses.read' },
      { label: 'Reports', to: '/reports', icon: BarChart3, access: 'reports.read' },
    ],
  },
  {
    label: 'Directory',
    items: [
      { label: 'Organizations', to: '/settings/organization', icon: Building2, access: 'settings.write' },
      { label: 'Users', to: '/settings/users', icon: Users, access: 'access.manage' },
      { label: 'Roles', to: '/settings/roles', icon: Settings, access: 'access.manage' },
    ],
  },
]

function useMinWidth(px: number) {
  const query = `(min-width: ${px}px)`
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

function initials(name?: string | null) {
  const parts = (name || 'Account').trim().split(/\s+/).slice(0, 2)
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || 'A'
}

function linkClass(active: boolean, child = false) {
  return `nav-link ${child ? 'nav-child' : ''} ${active ? 'active' : ''}`
}

export function AppShell() {
  const session = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const isDesktop = useMinWidth(1024)
  const [preferExpanded, setPreferExpanded] = useState<boolean | null>(() => {
    const stored = localStorage.getItem('billing.sidebar')
    return stored == null ? null : stored === 'expanded'
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [flyout, setFlyout] = useState<{ label: string; top: number } | null>(null)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const expanded = preferExpanded ?? isDesktop
  const compact = isDesktop && !expanded
  const crumbs = location.pathname.split('/').filter(Boolean)
  const organization = session.organizations.find((item) => item.id === session.organizationId)
  const canViewDashboard = Boolean(session.organizationId) && ['billing.read', 'crm.read', 'inventory.read'].some(session.can)

  useEffect(() => {
    setMobileOpen(false)
    setFlyout(null)
    setSearchOpen(false)
    setNotesOpen(false)
  }, [location.pathname])

  const notifications = useQuery({
    queryKey: ['notifications', session.organizationId],
    enabled: Boolean(session.organizationId),
    queryFn: () => accessService.notifications(),
  })
  const unread = notifications.data?.items.some((item) => !item.is_read)
  const search = useQuery({
    queryKey: ['search', session.organizationId, query, session.can('crm.read'), session.can('inventory.read')],
    enabled: query.trim().length > 1 && (session.can('crm.read') || session.can('inventory.read')),
    queryFn: async () => ({
      customers: session.can('crm.read') ? await dashboardService.searchCustomers(query) : [],
      products: session.can('inventory.read') ? await dashboardService.searchProducts(query) : [],
    }),
  })

  const toggleSidebar = () => {
    if (!isDesktop) {
      setMobileOpen(true)
      return
    }
    const next = !expanded
    setPreferExpanded(next)
    localStorage.setItem('billing.sidebar', next ? 'expanded' : 'compact')
    setFlyout(null)
  }

  const groupOpen = (group: NavGroup) => {
    if (group.label in openGroups) return openGroups[group.label]
    return (location.pathname === '/' && group.label === 'CRM')
      || Boolean(group.children?.some((child) => location.pathname === child.to || location.pathname.startsWith(`${child.to}/`)))
  }

  const menu = sections
    .map((section) => ({
      ...section,
      items: section.items.flatMap((group) => {
        if (group.to === '/' && !canViewDashboard) return []
        if (group.access && !session.can(group.access)) return []
        if (!group.children) return [group]
        const children = group.children.filter((child) => !child.access || session.can(child.access))
        return children.length ? [{ ...group, children }] : []
      }),
    }))
    .filter((section) => section.items.length > 0)

  const sidebar = (forceExpanded = false) => {
    const collapsed = forceExpanded ? false : compact
    return (
      <aside className={`workspace-sidebar sidebar flex h-full w-full flex-col ${collapsed ? 'compact' : ''}`}>
        <div className="border-b border-white/15 px-4 pt-4 pb-3">
          <div className="flex items-center gap-2">
            <span className="workspace-mark" aria-hidden="true">P</span>
            {!collapsed ? <div className="min-w-0 leading-tight">
              <p className="font-display text-base font-bold">PeakSuite</p>
              <p className="truncate text-xs text-muted">{organization?.display_name ?? 'Technology Peak'}</p>
            </div> : null}
          {forceExpanded ? (
            <button className="icon-button ml-auto" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          ) : null}
          </div>
        </div>
        <nav className="sidebar-scroll mt-2 flex-1 space-y-2 overflow-y-auto px-3 pb-3" aria-label="Main navigation">
          {menu.map((section) => (
            <div key={section.label}>
              <p className="nav-section hide-compact">{section.label}</p>
              {section.items.map((group) => {
                const Icon = group.icon
                if (!group.children) {
                  return (
                    <NavLink key={group.label} to={group.to!} end={group.end} title={group.label} className={({ isActive }) => linkClass(isActive)} onClick={() => setMobileOpen(false)}>
                      <Icon size={16} /> <span className="hide-compact truncate">{group.label}</span>
                    </NavLink>
                  )
                }
                if (collapsed) {
                  const active = group.children.some((child) => location.pathname === child.to || (!child.end && location.pathname.startsWith(`${child.to}/`)))
                  return (
                    <button
                      key={group.label}
                      type="button"
                      title={group.label}
                      className={linkClass(active || flyout?.label === group.label)}
                      onClick={(event) => {
                        const top = event.currentTarget.getBoundingClientRect().top
                        setFlyout((current) => (current?.label === group.label ? null : { label: group.label, top }))
                      }}
                    >
                      <Icon size={16} />
                    </button>
                  )
                }
                const opened = groupOpen(group)
                return (
                  <div key={group.label}>
                    <button type="button" className="nav-link nav-group" aria-expanded={opened} onClick={() => setOpenGroups((current) => ({ ...current, [group.label]: !opened }))}>
                      <span className="flex min-w-0 flex-1 items-center gap-[inherit]"><Icon size={16} /> <span className="truncate">{group.label}</span></span>
                      <ChevronDown size={14} className={opened ? '' : '-rotate-90'} />
                    </button>
                    {opened ? group.children.map((child) => (
                      <NavLink key={child.to} to={child.to} end={child.end} className={({ isActive }) => linkClass(isActive, true)} onClick={() => setMobileOpen(false)}>
                        <span className="truncate">{child.label}</span>
                      </NavLink>
                    )) : null}
                  </div>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/15 p-3">
          <div className={`mb-1 flex items-center gap-2 rounded-lg px-2 py-2 ${collapsed ? 'justify-center' : ''}`}>
            <span className="workspace-avatar">{initials(session.user?.full_name)}</span>
            {collapsed ? null : (
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{session.user?.full_name ?? 'Account'}</p>
                <p className="truncate text-xs text-muted">{session.user?.email}</p>
              </div>
            )}
          </div>
          <div className={`flex items-center gap-1 ${collapsed ? 'flex-col' : ''}`}>
            <button className="nav-link" title="Logout" onClick={() => session.logout().then(() => navigate('/login'))}>
              <LogOut size={16} /> <span className="hide-compact">Logout</span>
            </button>
            <button className="workspace-sidebar-button" onClick={() => session.setTheme(session.theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme" title="Toggle theme">
              {session.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            {!forceExpanded ? <button className="workspace-sidebar-button" onClick={toggleSidebar} aria-label="Toggle sidebar" title="Toggle sidebar">
              {expanded ? <ChevronsLeft size={15} /> : <PanelLeft size={15} />}
            </button> : null}
          </div>
        </div>
      </aside>
    )
  }

  const flyoutGroup = menu.flatMap((section) => section.items).find((group) => group.label === flyout?.label)
  const canSearchCustomers = session.can('crm.read')
  const canSearchProducts = session.can('inventory.read')
  const firstGroup = menu[0]?.items[0]
  const landingPath = firstGroup?.children?.[0]?.to ?? firstGroup?.to

  if (location.pathname === '/' && !canViewDashboard && landingPath) {
    return <Navigate to={landingPath} replace />
  }

  return (
    <div className="workspace-shell min-h-screen bg-canvas text-ink">
      <div className="flex min-h-screen">
        <div className={`sticky top-0 hidden h-dvh shrink-0 lg:block ${compact ? 'w-[4.5rem]' : 'w-60'}`}>{sidebar()}</div>
        {mobileOpen ? (
          <div className="fixed inset-0 z-40 bg-navy/50 lg:hidden" onClick={() => setMobileOpen(false)} onKeyDown={(event) => { if (event.key === 'Escape') setMobileOpen(false) }}>
            <div className="workspace-drawer h-full w-72 max-w-[86vw]" role="dialog" aria-label="Navigation menu" onClick={(event) => event.stopPropagation()}>{sidebar(true)}</div>
          </div>
        ) : null}
        {flyout && flyoutGroup?.children ? (
          <>
            <button className="fixed inset-0 z-40" aria-label="Close navigation" onClick={() => setFlyout(null)} />
            <div className="menu-panel fixed z-50 w-56 p-2" style={{ top: Math.max(8, Math.min(flyout.top, window.innerHeight - 280)), left: 84 }}>
              <p className="px-2 py-1 text-xs font-semibold tracking-wide text-muted uppercase">{flyoutGroup.label}</p>
              {flyoutGroup.children.map((child) => (
                <NavLink key={child.to} to={child.to} end={child.end} className={({ isActive }) => linkClass(isActive)} onClick={() => setFlyout(null)}>
                  <child.icon size={15} /> {child.label}
                </NavLink>
              ))}
            </div>
          </>
        ) : null}
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-line bg-surface">
            <div className="workspace-toolbar">
              <button className="icon-button lg:hidden" onClick={toggleSidebar} aria-label="Open menu" aria-expanded={mobileOpen}>
                <Menu size={18} />
              </button>
              {canSearchCustomers || canSearchProducts ? <div className="workspace-search relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={15} />
                <input className="control w-full py-2 pr-8 pl-8 text-sm" aria-label="Search workspace" placeholder={canSearchCustomers && canSearchProducts ? 'Search customers and products…' : canSearchCustomers ? 'Search customers…' : 'Search products…'} value={query} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true) }} onFocus={() => setSearchOpen(true)} onKeyDown={(event) => { if (event.key === 'Escape') setSearchOpen(false) }} />
                {query ? <button className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button> : null}
                {searchOpen && query.trim().length > 1 ? (
                  <div className="menu-panel absolute z-30 mt-1 max-h-72 w-full overflow-y-auto p-2 text-sm">
                    {(search.data?.customers ?? []).map((customer) => <button key={customer.id} className="menu-item" onClick={() => { setSearchOpen(false); navigate(`/crm/customers/${customer.id}`) }}>{customer.display_name}</button>)}
                    {(search.data?.products ?? []).map((product) => <button key={product.id} className="menu-item" onClick={() => { setSearchOpen(false); navigate(`/inventory/products/${product.id}`) }}>{product.name}</button>)}
                    {!search.data?.customers.length && !search.data?.products.length ? <p className="px-2 py-1 text-muted">No matches</p> : null}
                  </div>
                ) : null}
              </div> : <div className="flex-1" />}
              <div className="relative ml-auto">
                <button className="icon-button relative grid place-items-center" onClick={() => setNotesOpen((value) => !value)} aria-label="Notifications" aria-expanded={notesOpen}>
                  <Bell size={18} />
                  {unread ? <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-danger" /> : null}
                </button>
                {notesOpen ? (
                  <div className="menu-panel workspace-notifications z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] p-2 text-sm">
                    {(notifications.data?.items ?? []).length === 0 ? <p className="px-2 py-2 text-muted">No notifications</p> : notifications.data?.items.map((item) => (
                      <button key={item.id} className="menu-item" onClick={() => accessService.markRead(item.id).then(() => notifications.refetch())}>
                        {item.title || item.message || item.body || 'Notification'}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {session.can('invoices.create') ? <NavLink to="/billing/invoices/new" className="workspace-new-invoice"><Plus size={16} /> Create Bill</NavLink> : null}
            </div>
          </header>
          <main className="workspace-main">
            <nav aria-label="Breadcrumb" className="mb-1.5 flex flex-wrap items-center gap-1 text-xs font-medium text-muted">
              <House size={13} /> <NavLink to="/">Home</NavLink>
              {organization ? <span>/ {organization.display_name}</span> : null}
              {crumbs.map((crumb, index) => <span key={`${crumb}-${index}`}>/ <button onClick={() => navigate(`/${crumbs.slice(0, index + 1).join('/')}`)} className="capitalize">{crumb.replaceAll('-', ' ')}</button></span>)}
            </nav>
            {location.pathname === '/' && !canViewDashboard ? (
              <p className="panel p-4 text-sm text-muted">Your account has no accessible workspace pages. Ask your administrator to check your organization and role.</p>
            ) : <Outlet />}
          </main>
          {canViewDashboard && <nav className="workspace-bottom-bar lg:hidden" aria-label="Quick navigation">
            <NavLink to="/" end><LayoutDashboard size={18} /> Dashboard</NavLink>
            {session.can('billing.read') ? <NavLink to="/billing/invoices"><Receipt size={18} /> Bills</NavLink> : null}
            {session.can('crm.read') ? <NavLink to="/crm/customers"><Users size={18} /> Customers</NavLink> : null}
            {session.can('inventory.read') ? <NavLink to="/inventory/products"><Package size={18} /> Products</NavLink> : null}
          </nav>}
        </div>
      </div>
    </div>
  )
}
