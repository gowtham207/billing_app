import type { TaxInvoiceView } from './TaxInvoiceSheet'
import './EngineeringInvoiceSheet.css'

export function EngineeringInvoiceSheet({ invoice }: { invoice: TaxInvoiceView }) {
  const shipping = invoice.totals.find((row) => row.label === 'Additional charges')
  const grandTotal = invoice.totals.at(-1)?.amount
  const totals = [
    { label: 'Total amount before tax', amount: invoice.taxableAmount },
    ...invoice.taxLines,
    { label: 'Total tax', amount: invoice.totalGst },
    ...(shipping ? [shipping] : []),
  ]

  return (
    <article className={`engineering-invoice invoice-layout-${invoice.layout}`}>
      <header className="engineering-heading">
        <div>
          {invoice.logo && <img className="engineering-logo" src={invoice.logo} alt="" />}
          <h1>{invoice.businessName}</h1>
          {invoice.subtitle && <p>{invoice.subtitle}</p>}
        </div>
        <div>
          <h2>Tax invoice</h2>
          {invoice.layout === 'letterhead' && <p>{invoice.invoiceNo} · {invoice.invoiceDate}</p>}
        </div>
      </header>
      <div className="engineering-details">
        <address><strong>From</strong>{invoice.seller.slice(1).map((line, index) => <p key={index}>{line}</p>)}</address>
        <table aria-label="Invoice details">
          <tbody>
            {invoice.layout !== 'letterhead' && <>
              <tr><th>Invoice #</th><th>Date</th></tr>
              <tr><td>{invoice.invoiceNo}</td><td>{invoice.invoiceDate}</td></tr>
            </>}
            <tr><th>PO #</th><th>Terms</th></tr>
            <tr><td>{invoice.purchaseOrder || '—'}</td><td>{invoice.paymentTerms || '—'}</td></tr>
          </tbody>
        </table>
      </div>
      <section className="engineering-buyer" aria-label={invoice.separateShipping ? 'Bill to' : 'To'}>
        <h3>{invoice.separateShipping ? 'Bill to' : 'To'}</h3>
        <address>{invoice.buyer.map((line, index) => index === 0 ? <strong key={index}>{line}</strong> : <p key={index}>{line}</p>)}</address>
      </section>
      {invoice.separateShipping && <section className="engineering-buyer" aria-label="Ship to">
        <h3>Ship to</h3>
        <address>{invoice.shipTo.map((line, index) => <p key={index}>{line}</p>)}</address>
      </section>}
      <table className="engineering-items" aria-label="Invoice items and totals">
        <colgroup><col className="engineering-description" /><col className="engineering-qty" /><col className="engineering-price" /><col /></colgroup>
        <thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead>
        <tbody>
          {invoice.lines.map((line) => <tr key={line.index}>
            <td>{line.name}{line.hsn !== '—' && <small>HSN/SAC {line.hsn}</small>}</td>
            <td>{line.quantity}</td><td>{line.rate}</td><td>{line.taxable}</td>
          </tr>)}
          {invoice.layout === 'engineering' && invoice.lines.length < 8 && <tr className="engineering-space" aria-hidden="true"><td /><td /><td /><td /></tr>}
        </tbody>
        <tbody className="engineering-totals">
          {totals.map(({ label, amount }, index) => <tr key={label}>
            {index === 0 && <td rowSpan={totals.length + 1} className="engineering-words">{invoice.words}</td>}
            <th scope="row" colSpan={2}>{label}</th><td>₹ {amount}</td>
          </tr>)}
          <tr className="engineering-total"><th scope="row" colSpan={2}>Total</th><td>₹ {grandTotal}</td></tr>
          <tr className="engineering-signatures"><td>Signature of buyer</td><td colSpan={3}>For {invoice.businessName}</td></tr>
        </tbody>
      </table>
    </article>
  )
}
