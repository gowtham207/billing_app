import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, DataTable, Field, PageHeader, SelectField, useToast } from '@/components/common/ui'
import { billingLogo, readExtras, writeExtras, type BillingExtras } from '@/features/billing/extras'
import { buildNumberFormat, defaultNumberFormat, financialYearStart, invoiceNumberPattern, invoiceNumberSeparators, parseNumberFormat, previewInvoiceNumber, type NumberFormatFields } from '@/features/billing/invoiceNumberFormat'
import { billPrintFormats, readBillPrintFormat, saveBillPrintFormat, type BillPrintFormat } from '@/features/billing/printPreferences'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { billingService, invoiceTemplate, invoiceTemplateOptions, type InvoiceTemplate } from '@/services/billing.service'
import { organizationService } from '@/services/organization.service'
import type { BillingSettings } from '@/types/api'

const STANDARD_RATES = [0, 5, 12, 18, 28]
const NUMBER_FORMAT_PRESETS = ['INV-{number:3}-{year}', 'TP/{financial_year}/{number:3}', 'INV-{number:4}', 'Sales_{number:3}({financial_year})']
const SETTINGS_SECTIONS = [
  ['invoice-numbering', 'Invoice numbering'],
  ['company-details', 'Company & billing address'],
  ['gst-configuration', 'GST configuration'],
  ['upi-payments', 'UPI payments'],
] as const
type GeneralBillingFields = Pick<BillingSettings, 'tax_inclusive_pricing' | 'default_due_days' | 'default_payment_terms_days' | 'rounding_method'>

export function BillingSettingsPage() {
  const session = useSession()
  const [params] = useSearchParams()
  const [formVersion, setFormVersion] = useState(0)
  const canEditBilling = session.can('billing.write')
  const printing = !canEditBilling || params.get('tab') === 'printing'
  if (!printing) {
    return <GeneralBillingSettings key={`${session.organizationId}-${formVersion}`} onDiscard={() => setFormVersion((version) => version + 1)} />
  }
  return <div className="space-y-4">
    <BillingSettingsHeader printing showTabs={canEditBilling} />
    {session.organizationId && <BillPrintingSettings key={session.organizationId} organizationId={session.organizationId} />}
  </div>
}

function BillingSettingsHeader({ printing = false, showTabs = true, children }: { printing?: boolean; showTabs?: boolean; children?: ReactNode }) {
  const tabs = [['/billing/settings', 'General'], ['/billing/settings?tab=printing', 'Bill printing']] as const
  return <div className="space-y-3">
    <PageHeader title="Billing settings" subtitle="Manage invoice numbering, company details, GST and payment preferences.">{children}</PageHeader>
    {showTabs && <nav className="flex flex-wrap gap-1 border-y border-line py-2" aria-label="Billing settings tabs">
      {tabs.map(([to, label], index) => {
        const active = printing === (index === 1)
        return <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${active ? 'bg-brand text-(--on-brand)' : 'text-muted hover:bg-(--brand-soft) hover:text-ink'}`}>{label}</Link>
      })}
    </nav>}
  </div>
}

function BillPrintingSettings({ organizationId }: { organizationId: string }) {
  const toast = useToast()
  const session = useSession()
  const queryClient = useQueryClient()
  const canEditTemplate = session.can('billing.write') && session.can('settings.write')
  const [format, setFormat] = useState(() => readBillPrintFormat(organizationId))
  const [draft, setDraft] = useState<InvoiceTemplate>()
  const settings = useQuery({ queryKey: ['billing-settings'], queryFn: billingService.settings, enabled: canEditTemplate })
  const template = draft ?? invoiceTemplate(settings.data?.configuration)
  const selectedTemplate = invoiceTemplateOptions.find(({ layout }) => layout === template.layout)
  const previewDirectory = `${import.meta.env.BASE_URL}invoice-templates/`
  const previewUrl = `${previewDirectory}${template.layout}.webp`
  const saveTemplate = useMutation({
    mutationFn: (next: InvoiceTemplate) => billingService.updateSettings({ invoice_template: next }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['billing-settings'], updated)
      setDraft(undefined)
      toast('Invoice template saved')
    },
    onError: (error) => toast(apiError(error), 'error'),
  })

  return <div className="grid max-w-5xl gap-4">
    {canEditTemplate && <form className="panel grid items-start gap-5 p-4 md:grid-cols-[minmax(0,1fr)_minmax(240px,360px)]" onSubmit={(event) => {
      event.preventDefault()
      if (draft && settings.isSuccess && !saveTemplate.isPending) saveTemplate.mutate(draft)
    }}>
      <div className="space-y-4">
        <h2 className="font-semibold">Invoice template</h2>
        <SelectField label="A4 layout" value={template.layout} disabled={!settings.isSuccess || saveTemplate.isPending} onChange={(event) => setDraft({ ...template, layout: event.target.value as InvoiceTemplate['layout'] })}>
          {invoiceTemplateOptions.map(({ layout, label }) => <option key={layout} value={layout}>{label}</option>)}
        </SelectField>
        <p className="text-sm text-muted">{selectedTemplate?.description}</p>
        {template.layout !== 'standard' && <Field label="Company subtitle (optional)" value={template.subtitle} maxLength={100} onChange={(event) => setDraft({ ...template, subtitle: event.target.value })} />}
        <p className="text-sm text-muted">Applies to invoice previews, PDFs, and A4 prints for this organization.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!draft || !settings.isSuccess} pendingLabel={saveTemplate.isPending ? 'Saving template…' : undefined}>Save invoice template</Button>
          <a href={`${previewDirectory}client-reference.png`} download="invoice-template-reference.png" className="rounded-sm text-sm font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">Download client reference</a>
        </div>
      </div>
      <figure className="rounded-lg border border-line bg-(--surface-low) p-3">
        <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs">
          <span className="font-semibold text-ink">{selectedTemplate?.label}</span>
          <span className="text-muted">{template.layout === 'teal_banner_bulk' ? 'Sample invoice · Page 1' : 'Sample invoice'}</span>
        </figcaption>
        <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={`Open full-size ${selectedTemplate?.label ?? 'invoice'} preview`}>
          <img src={previewUrl} width={685} height={969} className="block h-auto w-full border border-line bg-white" alt={`${selectedTemplate?.label ?? 'Selected layout'} with fictional invoice data`} />
        </a>
      </figure>
    </form>}
    <form className="panel max-w-xl space-y-4 p-4" onSubmit={(event) => {
      event.preventDefault()
      try {
        saveBillPrintFormat(organizationId, format)
        toast('Bill printing preference saved')
      } catch {
        toast('Unable to save the print preference in this browser', 'error')
      }
    }}>
      <SelectField label="Paper format" required value={format} onChange={(event) => setFormat(event.target.value as BillPrintFormat)}>
        {billPrintFormats.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <p className="text-sm text-muted">This preference applies to bills printed for this organization from this browser. Select the matching printer and paper size in the print dialog.</p>
      <Button type="submit">Save print settings</Button>
    </form>
  </div>
}

function SettingSwitch({ label, checked, onChange, className = '' }: { label: string; checked: boolean; onChange: (checked: boolean) => void; className?: string }) {
  return <label className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm font-medium ${className}`}>
    {label}
    <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
    <span aria-hidden="true" className="relative h-5 w-9 shrink-0 rounded-full bg-slate-500 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white peer-checked:bg-brand peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand" />
  </label>
}

function GeneralBillingSettings({ onDiscard }: { onDiscard: () => void }) {
  const session = useSession()
  const toast = useToast()
  const queryClient = useQueryClient()
  const settings = useQuery({ queryKey: ['billing-settings'], queryFn: billingService.settings })
  const rates = useQuery({ queryKey: ['tax-rates'], queryFn: billingService.taxRates })
  const organization = useQuery({ queryKey: ['organization', session.organizationId], enabled: Boolean(session.organizationId), queryFn: () => organizationService.get(session.organizationId!) })
  const addresses = useQuery({ queryKey: ['org-addresses', session.organizationId], enabled: Boolean(session.organizationId), queryFn: () => organizationService.addresses(session.organizationId!) })
  const [company, setCompany] = useState({ legal_name: '', display_name: '', email: '', phone: '', website: '', tax_registration_no: '', line1: '', line2: '', city: '', state_region: '', postal_code: '', country_code: 'IN' })
  const [billing, setBilling] = useState<GeneralBillingFields>({ tax_inclusive_pricing: false, default_due_days: 0, default_payment_terms_days: 0, rounding_method: 'half_up' })
  const [formatDraft, setFormatDraft] = useState<string | null>()
  const [fieldsDraft, setFieldsDraft] = useState<NumberFormatFields>()
  const [nextNumberDraft, setNextNumberDraft] = useState<string>()
  const [resetDraft, setResetDraft] = useState<BillingSettings['invoice_sequence']['reset']>()
  const sequence = settings.data?.invoice_sequence
  const configuredFormat = formatDraft === undefined ? settings.data?.invoice_number_format : formatDraft
  const invoiceNumberFormat = configuredFormat || sequence?.default_pattern || ''
  const fields = fieldsDraft ?? parseNumberFormat(invoiceNumberFormat) ?? defaultNumberFormat
  const canReset = invoiceNumberFormat.includes('{financial_year}')
  const reset = canReset ? resetDraft ?? sequence?.reset ?? 'never' : 'never'
  const validInvoiceNumberFormat = !configuredFormat || (configuredFormat.length <= 38 && invoiceNumberPattern.test(configuredFormat))
  const validNextNumber = nextNumberDraft === undefined || /^[1-9][0-9]{0,17}$/.test(nextNumberDraft)
  const updateFields = (patch: Partial<NumberFormatFields>) => {
    const next = { ...fields, ...patch }
    setFieldsDraft(next)
    setFormatDraft(buildNumberFormat(next))
  }
  const choosePattern = (pattern: string | null) => {
    setFieldsDraft(undefined)
    setFormatDraft(pattern)
  }
  const [extras, setExtras] = useState<BillingExtras | null>(null)
  const [logoDraft, setLogoDraft] = useState<string>()
  const [readingLogo, setReadingLogo] = useState(false)
  const logo = logoDraft ?? billingLogo(settings.data?.configuration, extras?.logoDataUrl)
  const address = addresses.data?.find((item) => item.address_type === 'billing') ?? addresses.data?.[0]

  useEffect(() => {
    if (!organization.data) return
    setCompany({
      legal_name: organization.data.legal_name,
      display_name: organization.data.display_name,
      email: organization.data.email ?? '',
      phone: organization.data.phone ?? '',
      website: organization.data.website ?? '',
      tax_registration_no: organization.data.tax_registration_no ?? '',
      line1: address?.line1 ?? '',
      line2: address?.line2 ?? '',
      city: address?.city ?? '',
      state_region: address?.state_region ?? '',
      postal_code: address?.postal_code ?? '',
      country_code: address?.country_code ?? 'IN',
    })
  }, [organization.data, address])
  useEffect(() => {
    if (!settings.data) return
    setBilling({
      tax_inclusive_pricing: settings.data.tax_inclusive_pricing,
      default_due_days: settings.data.default_due_days,
      default_payment_terms_days: settings.data.default_payment_terms_days,
      rounding_method: settings.data.rounding_method,
    })
  }, [settings.data])
  useEffect(() => {
    if (session.organizationId) setExtras(readExtras(session.organizationId))
  }, [session.organizationId])

  const removeLogo = useMutation({
    mutationFn: billingService.removeLogo,
    onSuccess: (updated) => {
      queryClient.setQueryData(['billing-settings'], updated)
      setLogoDraft(undefined)
      toast('Company logo removed')
    },
    onError: (error) => toast(apiError(error), 'error'),
  })

  const save = useMutation({
    mutationFn: async () => {
      if (!session.organizationId || !extras) return
      await organizationService.update(session.organizationId, {
        legal_name: company.legal_name,
        display_name: company.display_name,
        email: company.email || null,
        phone: company.phone || null,
        website: company.website || null,
        tax_registration_no: company.tax_registration_no || null,
      })
      const addressBody = { address_type: 'billing' as const, line1: company.line1 || 'Address', line2: company.line2 || null, city: company.city || null, state_region: company.state_region || null, postal_code: company.postal_code || null, country_code: company.country_code || 'IN', is_default: true }
      if (address) await organizationService.updateAddress(address.id, addressBody)
      else await organizationService.createAddress(session.organizationId, addressBody)
      const legacyLogo = settings.data?.configuration?.logo_data_url === undefined ? billingLogo(undefined, extras.logoDataUrl) : ''
      let formatToSave = formatDraft
      if (formatToSave === undefined && nextNumberDraft !== undefined && !configuredFormat) {
        formatToSave = invoiceNumberPattern.test(invoiceNumberFormat) && invoiceNumberFormat.length <= 38
          ? invoiceNumberFormat
          : buildNumberFormat(defaultNumberFormat)
      }
      const updated = await billingService.updateSettings({
        ...billing,
        invoice_number_format: formatToSave,
        invoice_next_number: nextNumberDraft,
        invoice_sequence_reset: resetDraft === undefined ? undefined : reset,
        logo_data_url: logoDraft ?? (legacyLogo || undefined),
      })
      writeExtras(session.organizationId, { ...extras, logoDataUrl: '' })
      return updated
    },
    onSuccess: (updated) => {
      if (updated) queryClient.setQueryData(['billing-settings'], updated)
      setLogoDraft(undefined)
      setFormatDraft(undefined)
      setFieldsDraft(undefined)
      setNextNumberDraft(undefined)
      setResetDraft(undefined)
      toast('Billing settings saved')
      queryClient.invalidateQueries({ queryKey: ['organization'] })
      queryClient.invalidateQueries({ queryKey: ['billing-settings'] })
    },
    onError: (error) => toast(apiError(error), 'error'),
  })

  if (!extras) return <BillingSettingsHeader />
  const canSave = session.can('settings.write') && settings.isSuccess && organization.isSuccess && addresses.isSuccess && validInvoiceNumberFormat && validNextNumber && !save.isPending && !readingLogo && !removeLogo.isPending
  const previewDate = new Date()
  const rollover = reset === 'financial_year' && sequence?.financial_year_start != null && financialYearStart(previewDate) > sequence.financial_year_start
  const nextNumber = nextNumberDraft ?? (rollover ? '1' : sequence?.next_number ?? '1')
  const previewPattern = invoiceNumberFormat || buildNumberFormat(fields)
  const invoicePreview = validInvoiceNumberFormat && validNextNumber ? previewInvoiceNumber(previewPattern, previewDate, nextNumber, sequence?.padding) : null
  const followingPreview = invoicePreview ? previewInvoiceNumber(previewPattern, previewDate, String(BigInt(nextNumber) + 1n), sequence?.padding) : null
  return (
    <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault()
        if (canSave) save.mutate()
      }}>
      <BillingSettingsHeader>
        <Button type="button" variant="secondary" disabled={save.isPending || removeLogo.isPending} onClick={onDiscard}>Discard</Button>
        <Button type="submit" disabled={!canSave}>{save.isPending ? 'Saving…' : 'Save settings'}</Button>
      </BillingSettingsHeader>
      {(settings.isError || organization.isError || addresses.isError) && <p role="alert" className="text-sm text-danger">Could not load billing settings. Refresh the page to try again.</p>}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
        <div className="grid min-w-0 gap-4">
          <section id="invoice-numbering" className="panel grid scroll-mt-24 gap-4 p-5">
            <div>
              <h2 className="font-semibold">Invoice numbering</h2>
              <p className="mt-1 text-sm text-muted">Choose the format and sequence for new sales invoices.</p>
            </div>
            <div className="flex flex-wrap gap-2" aria-label="Invoice number presets" role="group">
              {NUMBER_FORMAT_PRESETS.map((format) => <Button
                key={format}
                type="button"
                variant={invoiceNumberFormat === format ? 'primary' : 'secondary'}
                aria-pressed={invoiceNumberFormat === format}
                disabled={!settings.isSuccess}
                onClick={() => choosePattern(format)}
              >{previewInvoiceNumber(format, previewDate)}</Button>)}
            </div>
            <fieldset className="grid min-w-0 gap-4 border-t border-line pt-4 sm:grid-cols-2" disabled={!settings.isSuccess || save.isPending}>
              <Field label="Prefix" value={fields.prefix} maxLength={30} onChange={(event) => updateFields({ prefix: event.target.value })} />
              <Field label="Next number" value={nextNumber} inputMode="numeric" maxLength={18} aria-invalid={!validNextNumber} onChange={(event) => setNextNumberDraft(event.target.value)} />
              <SelectField label="Digits (padding)" value={fields.padding} onChange={(event) => updateFields({ padding: Number(event.target.value) })}>
                <option value={0}>Sequence default ({sequence?.padding ?? 5} digits)</option>
                {Array.from({ length: 9 }, (_, index) => index + 1).map((digits) => <option key={digits} value={digits}>{digits} {digits === 1 ? 'digit' : 'digits'} ({'1'.padStart(digits, '0')})</option>)}
              </SelectField>
              <SelectField label="Year format" value={fields.year} onChange={(event) => updateFields({ year: event.target.value as NumberFormatFields['year'] })}>
                <option value="">No year</option>
                <option value="year">Calendar year ({previewDate.getFullYear()})</option>
                <option value="financial_year">Financial year ({previewInvoiceNumber('{financial_year}', previewDate)})</option>
                <option value="financial_parentheses">Financial year in parentheses</option>
              </SelectField>
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <SelectField label="Year position" value={fields.position} disabled={!fields.year || fields.year === 'financial_parentheses'} onChange={(event) => updateFields({ position: event.target.value as NumberFormatFields['position'] })}>
                  <option value="after">After number</option>
                  <option value="before">Before number</option>
                </SelectField>
                <fieldset className="min-w-0">
                  <legend className="mb-1 text-sm text-muted">Separator</legend>
                  <div className="flex flex-wrap gap-1 rounded-lg border border-line bg-(--surface-low) p-1">
                    {invoiceNumberSeparators.map((separator) => <Button key={separator} type="button" variant={fields.separator === separator ? 'secondary' : 'ghost'} className="min-w-8 px-2 py-1" aria-pressed={fields.separator === separator} onClick={() => updateFields({ separator })}>{separator || 'None'}</Button>)}
                  </div>
                </fieldset>
                <SelectField label="Reset sequence" value={reset} onChange={(event) => setResetDraft(event.target.value as BillingSettings['invoice_sequence']['reset'])}>
                  <option value="never">Never</option>
                  <option value="financial_year" disabled={!canReset}>Every financial year</option>
                </SelectField>
              </div>
            </fieldset>
            {!validNextNumber && <p role="alert" className="text-sm text-danger">Enter a positive next number with up to 18 digits.</p>}
            {!validInvoiceNumberFormat && <p role="alert" className="text-sm text-danger">Use a valid pattern with one number token and up to 38 characters.</p>}
            <div className="flex flex-wrap justify-between gap-3 rounded-lg border border-line bg-(--brand-soft) px-4 py-3" aria-live="polite">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">Next generated invoice</p>
                <p className="mt-1 wrap-break-word font-mono text-lg font-semibold text-ink">{invoicePreview ?? '—'}</p>
              </div>
              <div className="min-w-0 wrap-break-word font-mono text-xs text-muted sm:text-right">
                <p>Following {followingPreview ?? '—'}</p>
                <p className="mt-1">Pattern {previewPattern}</p>
              </div>
            </div>
            <details className="text-sm" open={Boolean(configuredFormat && !parseNumberFormat(configuredFormat))}>
              <summary className="cursor-pointer font-medium text-brand">Custom pattern</summary>
              <div className="mt-2 space-y-2">
                <Field label="Invoice number pattern" value={configuredFormat ?? ''} placeholder={sequence?.default_pattern ?? 'INV-{number:3}-{year}'} maxLength={38} disabled={!settings.isSuccess || save.isPending} onChange={(event) => choosePattern(event.target.value || null)} />
                <p className="text-xs text-muted">Use {'{number}'} or {'{number:3}'}, {'{year}'}, and {'{financial_year}'}. Clear the pattern to use the default sequence format.</p>
              </div>
            </details>
          </section>
          <section id="company-details" className="panel grid scroll-mt-24 gap-3 p-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <h2 className="font-semibold">Company & billing address</h2>
              <p className="mt-1 text-sm text-muted">These details appear on customer invoices.</p>
            </div>
            <div className="flex min-w-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-(--brand-soft) p-3 text-center text-sm md:row-span-2">
              {logo && <img src={logo} alt="Company logo" className="h-12 max-w-full object-contain" />}
              <label className="w-full space-y-1 font-medium">
                <span>Company logo</span>
                <input className="block w-full text-xs text-muted" type="file" accept="image/png,image/jpeg" disabled={!session.can('settings.write') || readingLogo || save.isPending || removeLogo.isPending} onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1024 * 1024) {
                    toast('Choose a PNG or JPEG logo up to 1 MB.', 'error')
                    return
                  }
                  const reader = new FileReader()
                  setReadingLogo(true)
                  reader.onload = () => setLogoDraft(String(reader.result))
                  reader.onerror = () => toast('Could not read the logo file.', 'error')
                  reader.onloadend = () => setReadingLogo(false)
                  reader.readAsDataURL(file)
                }} />
              </label>
              <p className="text-xs text-muted">PNG or JPEG up to 1 MB and 2048 px per side</p>
              {logo && <Button
                type="button"
                variant="ghost"
                disabled={!session.can('settings.write') || !settings.isSuccess || readingLogo || save.isPending}
                pendingLabel={removeLogo.isPending ? 'Removing logo…' : undefined}
                onClick={() => removeLogo.mutate()}
              >Remove logo</Button>}
            </div>
            <Field label="Company name" value={company.display_name} onChange={(event) => setCompany({ ...company, display_name: event.target.value })} />
            <Field label="Legal name" value={company.legal_name} onChange={(event) => setCompany({ ...company, legal_name: event.target.value })} />
            <h3 className="border-t border-line pt-3 text-sm font-semibold md:col-span-2">Billing address</h3>
            <Field label="Address line 1" value={company.line1} onChange={(event) => setCompany({ ...company, line1: event.target.value })} />
            <Field label="Address line 2" value={company.line2} onChange={(event) => setCompany({ ...company, line2: event.target.value })} />
            <Field label="City" value={company.city} onChange={(event) => setCompany({ ...company, city: event.target.value })} />
            <Field label="State" value={company.state_region} onChange={(event) => setCompany({ ...company, state_region: event.target.value })} />
            <Field label="Country" value={company.country_code} onChange={(event) => setCompany({ ...company, country_code: event.target.value })} />
            <Field label="Pincode" value={company.postal_code} onChange={(event) => setCompany({ ...company, postal_code: event.target.value })} />
            <h3 className="border-t border-line pt-3 text-sm font-semibold md:col-span-2">Tax and contact details</h3>
            <Field label="GSTIN" value={company.tax_registration_no} onChange={(event) => setCompany({ ...company, tax_registration_no: event.target.value })} />
            <Field label="PAN" value={extras.pan} onChange={(event) => setExtras({ ...extras, pan: event.target.value })} />
            <Field label="Email" value={company.email} onChange={(event) => setCompany({ ...company, email: event.target.value })} />
            <Field label="Phone" value={company.phone} onChange={(event) => setCompany({ ...company, phone: event.target.value })} />
            <Field label="Website" value={company.website} onChange={(event) => setCompany({ ...company, website: event.target.value })} />
          </section>
          <section id="gst-configuration" className="panel grid scroll-mt-24 gap-3 p-5 md:grid-cols-2">
            <h2 className="font-semibold md:col-span-2">GST configuration</h2>
            <SettingSwitch label="GST enabled" checked={extras.gstEnabled} onChange={(gstEnabled) => setExtras({ ...extras, gstEnabled })} />
            <SettingSwitch label="GST inclusive pricing" checked={billing.tax_inclusive_pricing} onChange={(tax_inclusive_pricing) => setBilling({ ...billing, tax_inclusive_pricing })} />
            <SelectField label="Default GST rate" value={extras.defaultRate} onChange={(event) => setExtras({ ...extras, defaultRate: event.target.value })}>
              {STANDARD_RATES.map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
            </SelectField>
            <Field label="Default place of supply" value={extras.placeOfSupply} onChange={(event) => setExtras({ ...extras, placeOfSupply: event.target.value })} />
            <Field label="Payment terms days" type="number" value={billing.default_payment_terms_days} onChange={(event) => setBilling({ ...billing, default_payment_terms_days: Number(event.target.value) })} />
            <Field label="Default due days" type="number" value={billing.default_due_days} onChange={(event) => setBilling({ ...billing, default_due_days: Number(event.target.value) })} />
            <div className="grid gap-3 rounded-lg border border-line bg-(--brand-soft) p-3 md:col-span-2 md:grid-cols-2">
              <SettingSwitch label="Invoice discount" checked={extras.discountEnabled} onChange={(discountEnabled) => setExtras({ ...extras, discountEnabled })} />
              <Field label="Default discount (%)" type="number" min="0" max="100" step="0.01" value={extras.defaultDiscount} disabled={!extras.discountEnabled} onChange={(event) => setExtras({ ...extras, defaultDiscount: event.target.value })} />
              <p className="text-xs text-muted md:col-span-2">Show discounts on invoices and quotations. The default percentage applies when you select a product.</p>
            </div>
            <div className="md:col-span-2">
              <p className="mb-2 text-sm text-muted">Intra-state invoices split the rate into CGST and SGST. Inter-state invoices use IGST only. Existing rates:</p>
              <DataTable
                rows={rates.data?.items ?? []}
                empty="No tax rates yet."
                rowKey={(rate) => rate.id}
                columns={[
                  { key: 'tax_code', label: 'Code', render: (rate) => rate.tax_code },
                  { key: 'name', label: 'Name', render: (rate) => rate.name },
                  { key: 'rate', label: 'Rate', render: (rate) => `${rate.rate}%` },
                ]}
              />
              <div className="flex flex-wrap gap-2">
                {STANDARD_RATES.map((rate) => <Button key={rate} type="button" variant="secondary" onClick={() => billingService.createTaxRate({ tax_code: `GST${rate}`, name: `GST ${rate}%`, rate }).then(() => queryClient.invalidateQueries({ queryKey: ['tax-rates'] })).catch((error) => toast(apiError(error), 'error'))}>Add {rate}%</Button>)}
              </div>
            </div>
          </section>
          <section id="upi-payments" className="panel grid scroll-mt-24 gap-3 p-5 md:grid-cols-2">
            <h2 className="font-semibold md:col-span-2">UPI payments</h2>
            <SettingSwitch className="md:col-span-2" label="UPI payment enabled" checked={extras.upiEnabled} onChange={(upiEnabled) => setExtras({ ...extras, upiEnabled })} />
            <Field label="UPI ID" value={extras.upiId} onChange={(event) => setExtras({ ...extras, upiId: event.target.value })} />
            <Field label="Merchant name" value={extras.merchantName} onChange={(event) => setExtras({ ...extras, merchantName: event.target.value })} />
          </section>
        </div>
        <aside className="grid min-w-0 gap-4 xl:sticky xl:top-4">
          <section className="panel space-y-3 p-4" aria-labelledby="invoice-header-preview">
            <h2 id="invoice-header-preview" className="text-sm font-semibold">Live invoice header</h2>
            <div className="space-y-2 rounded-lg border border-line bg-(--brand-soft) p-3 text-sm">
              {logo && <img src={logo} alt="" className="h-9 max-w-full object-contain" />}
              <div>
                <p className="wrap-break-word font-semibold">{company.display_name || company.legal_name || 'Company name'}</p>
                {company.legal_name && company.legal_name !== company.display_name && <p className="text-xs text-muted">{company.legal_name}</p>}
              </div>
              <p className="wrap-break-word font-mono text-xs font-semibold">{invoicePreview ?? 'Invoice number'}</p>
              {[company.line1, company.email, company.phone].filter(Boolean).map((detail, index) => <p key={index} className="wrap-break-word text-xs text-muted">{detail}</p>)}
            </div>
          </section>
          <nav className="panel hidden space-y-2 p-4 xl:block" aria-label="On this page">
            <h2 className="text-sm font-semibold">On this page</h2>
            <ul className="space-y-2 text-sm">
              {SETTINGS_SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`} className="text-muted hover:text-ink hover:underline">{label}</a></li>)}
            </ul>
          </nav>
        </aside>
      </div>
    </form>
  )
}
