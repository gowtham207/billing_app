export const invoiceNumberPattern = /^(?:[A-Za-z0-9_/()-]|\{year\}|\{financial_year\})*\{number(?::[1-9])?\}(?:[A-Za-z0-9_/()-]|\{year\}|\{financial_year\})*$/
export const invoiceNumberSeparators = ['-', '/', '', '_'] as const

export type NumberFormatFields = {
  prefix: string
  padding: number
  year: '' | 'year' | 'financial_year' | 'financial_parentheses'
  position: 'before' | 'after'
  separator: typeof invoiceNumberSeparators[number]
}

export const defaultNumberFormat: NumberFormatFields = {
  prefix: 'INV', padding: 3, year: 'year', position: 'after', separator: '-',
}

export function buildNumberFormat({ prefix, padding, year, position, separator }: NumberFormatFields) {
  const number = padding ? `{number:${padding}}` : '{number}'
  if (year === 'financial_parentheses') {
    return [prefix, `${number}({financial_year})`].filter(Boolean).join(separator)
  }
  const yearToken = year ? `{${year}}` : ''
  return [prefix, ...(position === 'before' ? [yearToken, number] : [number, yearToken])].filter(Boolean).join(separator)
}

export function parseNumberFormat(pattern: string): NumberFormatFields | undefined {
  const number = /\{number(?::([1-9]))?\}/.exec(pattern)
  if (!number) return
  const padding = Number(number[1] ?? 0)
  const leading = pattern.split('{', 1)[0]
  for (const separator of invoiceNumberSeparators) {
    const prefix = separator && leading.endsWith(separator) ? leading.slice(0, -1) : leading
    if (!/^[A-Za-z0-9_-]*$/.test(prefix)) continue
    for (const year of ['year', 'financial_year', 'financial_parentheses', ''] as const) {
      for (const position of ['after', 'before'] as const) {
        const fields = { prefix, padding, year, position, separator }
        if (buildNumberFormat(fields) === pattern) return fields
      }
    }
  }
}

export function financialYearStart(date: Date) {
  return date.getFullYear() - (date.getMonth() < 3 ? 1 : 0)
}

export function previewInvoiceNumber(pattern: string, date: Date, value = '1', padding = 5) {
  const financialYear = financialYearStart(date)
  return pattern
    .replace(/\{number(?::([1-9]))?\}/, (_, width) => value.padStart(Number(width ?? padding), '0'))
    .replaceAll('{year}', String(date.getFullYear()))
    .replaceAll('{financial_year}', `${financialYear}-${String((financialYear + 1) % 100).padStart(2, '0')}`)
}
