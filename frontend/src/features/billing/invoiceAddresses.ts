import type { PartyAddress } from '@/types/api'

const fields: (keyof PartyAddress)[] = ['name', 'line1', 'line2', 'city', 'district', 'state', 'postal_code', 'country', 'gstin', 'phone', 'email']
const normalize = (value?: string) => value?.trim().replace(/\s+/g, ' ').toLowerCase() ?? ''

export function hasInvoiceAddress(party?: Partial<PartyAddress>) {
  return fields.some((field) => field !== 'country' && Boolean(normalize(party?.[field])))
}

export function hasSeparateShipping(billing?: Partial<PartyAddress>, shipping?: Partial<PartyAddress>) {
  if (!hasInvoiceAddress(billing) || !hasInvoiceAddress(shipping)) return false
  return fields.some((field) => {
    const billingValue = normalize(billing?.[field])
    const shippingValue = normalize(shipping?.[field])
    if (field === 'country') return (billingValue || 'in') !== (shippingValue || 'in')
    return billingValue !== shippingValue
  })
}
