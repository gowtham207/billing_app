import type { TaxInvoiceView } from './TaxInvoiceSheet'
import './StitchInvoiceSheet.css'

function InvoiceParty({ label, lines }: { label: string; lines: string[] }) {
  return <section className="stitch-party">
    <h3>{label}</h3>
    <address>{lines.map((line, index) => index === 0 ? <strong key={index}>{line}</strong> : <p key={index}>{line}</p>)}</address>
  </section>
}

export function StitchInvoiceSheet({ invoice }: { invoice: TaxInvoiceView }) {
  const sidebar = invoice.layout === 'two_column_sidebar'
  const bulk = invoice.layout === 'teal_banner_bulk'
  const metadata = [
    ['Invoice #', invoice.invoiceNo], ['Date', invoice.invoiceDate], ['Due date', invoice.dueDate],
    ['PO #', invoice.purchaseOrder], ['Terms', invoice.paymentTerms],
  ].filter(([, value]) => value && value !== '—')
  const brand = <div className="stitch-brand">
    {invoice.logo && <img className="stitch-logo" src={invoice.logo} alt="" />}
    <div><h1>{invoice.businessName}</h1>{invoice.subtitle && <p>{invoice.subtitle}</p>}</div>
  </div>
  const invoiceMeta = <div className="stitch-meta">
    <h2>Tax Invoice</h2>
    <dl>{metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </div>
  const columns = bulk
    ? ['#', 'Description', 'HSN', 'Unit', 'Qty', 'Rate', 'Taxable', 'Tax', 'CGST', 'SGST', 'IGST']
    : sidebar
      ? ['#', 'Item', 'Qty', 'Rate', 'Taxable']
      : ['#', 'Description', 'HSN/SAC', 'Qty', 'Rate', ...(invoice.showDiscount ? ['Discount'] : []), 'Taxable']

  return <article className={`stitch-invoice stitch-${invoice.layout}`}>
    {sidebar && <aside className="stitch-rail">{brand}<InvoiceParty label="From" lines={invoice.seller} />{invoiceMeta}</aside>}
    <div className="stitch-content">
      {!sidebar && <header className="stitch-header">{brand}{invoiceMeta}</header>}
      <div className={`stitch-parties${invoice.separateShipping ? '' : ' stitch-parties-shared'}`}>
        {!sidebar && <InvoiceParty label="From" lines={invoice.seller} />}
        <InvoiceParty label={invoice.separateShipping ? 'Bill to' : 'To'} lines={invoice.separateShipping ? invoice.buyer : [...invoice.buyer, `Place of supply: ${invoice.placeOfSupply}`]} />
        {invoice.separateShipping && <InvoiceParty label="Ship to" lines={[...invoice.shipTo, `Place of supply: ${invoice.placeOfSupply}`]} />}
      </div>
      <table className="stitch-items" aria-label="Invoice items">
        <thead><tr>{columns.map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{invoice.lines.map((line) => {
          const amounts = bulk
            ? [line.hsn, line.unit, line.quantity, line.rate, line.taxable, line.tax, line.cgst, line.sgst, line.igst]
            : sidebar
              ? [line.quantity, line.rate, line.taxable]
              : [line.hsn, line.quantity, line.rate, ...(invoice.showDiscount ? [line.discount] : []), line.taxable]
          return <tr key={line.index}><td>{line.index}</td><td>{line.name}</td>
            {amounts.map((amount, index) => <td key={index}>{amount}</td>)}
          </tr>
        })}</tbody>
      </table>
      <section className="stitch-summary" aria-label="Invoice totals">
        <div><h3>Amount in words</h3><p>{invoice.words}</p><h3>Terms and notes</h3><p className="stitch-notes">{invoice.terms}</p></div>
        <dl>{invoice.totals.map(({ label, amount, emphasize }) => <div key={label} className={emphasize ? 'stitch-total' : undefined}><dt>{label}</dt><dd>₹ {amount}</dd></div>)}</dl>
      </section>
      <footer className="stitch-signatures"><p>Signature of buyer</p><p>For {invoice.businessName}</p></footer>
    </div>
  </article>
}
