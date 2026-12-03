export const billPrintFormats = [
  { value: 'a4', label: 'A4 (210 × 297 mm)' },
  { value: 'thermal-80', label: 'Thermal roll (80 mm)' },
  { value: 'thermal-58', label: 'Thermal roll (58 mm)' },
] as const

export type BillPrintFormat = typeof billPrintFormats[number]['value']

export function readBillPrintFormat(organizationId: string): BillPrintFormat {
  try {
    const saved = localStorage.getItem(`billing.print-format.${organizationId}`)
    return billPrintFormats.find(({ value }) => value === saved)?.value ?? 'a4'
  } catch {
    return 'a4'
  }
}

export function saveBillPrintFormat(organizationId: string, format: BillPrintFormat) {
  localStorage.setItem(`billing.print-format.${organizationId}`, format)
}
