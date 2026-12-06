export const devices = [
  { id: 'laptop', label: 'Laptop', context: 'Desktop browser', file: 'billing-dashboard.png', width: 1440, height: 960, description: 'Review billed, collected, outstanding, and overdue amounts alongside your billing trend and recent bills.' },
  { id: 'tablet', label: 'Tablet', context: 'Tablet browser', file: 'tablet-billing.webp', width: 900, height: 720, description: 'See how billing totals and the daily trend reflow in the same web app at a tablet-sized viewport.' },
  { id: 'phone', label: 'Phone', context: 'Mobile browser', file: 'mobile-bills.png', width: 390, height: 844, description: 'Check individual bill balances, expand tax details, and find the WhatsApp sharing action on a narrow screen.' },
] as const

export type Device = (typeof devices)[number]['id']
