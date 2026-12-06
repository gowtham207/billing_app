const paths = {
  language: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z',
  space_dashboard: 'M3 3h18v18H3zM3 9h18M10 9v12',
  sync_alt: 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  chat: 'M3 4h18v13H9l-6 4V4ZM7 9h10m-10 4h6',
  person: 'M16 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  dark_mode: 'M20.9 13.5A9 9 0 0 1 10.5 3.1 9 9 0 1 0 20.9 13.5Z',
  light_mode: 'M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M18 6 6 18',
  format_quote: 'M4 13h6v6H4v-6l3-7m7 7h6v6h-6v-6l3-7',
  apartment: 'M3 21h18M5 21V7h5V3h9v18m-5-14h1m-1 4h1m-1 4h1m-7-4h1m-1 4h1',
  receipt_long: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3Zm4 6h6m-6 4h6m-6 4h4',
  group: 'M16 7a3 3 0 1 0-6 0 3 3 0 0 0 6 0ZM6 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M6 4a3 3 0 0 0 0 6m-3 9v-1a4 4 0 0 1 3-4',
  inventory_2: 'M3 3h18v5H3zM5 8v13h14V8m-9 4h4',
  local_shipping: 'M3 5h12v12H3zM15 10h4l3 4v3h-7m-5 1a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  payments: 'M3 5h18v14H3zM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  monitoring: 'M3 3v18h18M6 15l5-5 3 3 6-7',
  admin_panel_settings: 'm12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6l8-3Zm-3 9 2 2 4-4',
  storefront: 'M4 9l2-5h12l2 5v3H4V9Zm2 3v8h12v-8m-8 8v-5h4v5',
}

export function Icon({ name, className }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
