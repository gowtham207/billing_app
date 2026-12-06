const settings = import.meta.env

function publicUrl(value?: string) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
  } catch {
    return undefined
  }
}

export const demoUrl = publicUrl(settings.VITE_PEAKSUITE_DEMO_URL)
export const appUrl = publicUrl(settings.VITE_PEAKSUITE_APP_URL)

export const productLinks = [
  { label: 'Support', url: publicUrl(settings.VITE_PEAKSUITE_SUPPORT) },
  { label: 'Social', url: publicUrl(settings.VITE_PEAKSUITE_SOCIAL) },
  { label: 'Privacy policy', url: publicUrl(settings.VITE_PEAKSUITE_PRIVACY) },
  { label: 'Terms', url: publicUrl(settings.VITE_PEAKSUITE_TERMS) },
].filter(({ url }) => Boolean(url))

// Add approved, attributable quotes here when they are supplied.
export const testimonials: { quote: string; attribution: string }[] = []

export const solutions = [
  { id: 'retail', title: 'Retailers & Wholesalers', detail: 'Bill customers, reorder stock, and follow outstanding balances from the same workspace.', feature: 'inventory', image: 'inventory-stock.webp' },
  { id: 'services', title: 'Service Businesses', detail: 'Prepare quotes, invoice completed work, and follow up on partial or overdue payments.', feature: 'crm', image: 'customer-directory.webp' },
  { id: 'multi-branch', title: 'Multi-Branch Businesses', detail: 'Manage separate organizations, assign team permissions, and review financial activity.', feature: 'administration', image: 'role-permissions.webp' },
]

