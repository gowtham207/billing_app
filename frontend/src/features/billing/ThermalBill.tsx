import type { TaxInvoiceView } from '@/features/billing/TaxInvoiceSheet'

export function ThermalBill({ invoice }: { invoice: TaxInvoiceView }) {
  return (
    <article className="thermal-bill">
      <header>
        {invoice.logo && <img className="thermal-logo" src={invoice.logo} alt="" />}
        <h1>{invoice.businessName}</h1>
        {invoice.seller.slice(1).map((line, index) => <p key={index}>{line}</p>)}
        <h2>{invoice.documentTitle}</h2>
        <p>{invoice.numberLabel} {invoice.invoiceNo}</p>
        <p>{invoice.dateLabel} {invoice.invoiceDate}</p>
        {invoice.dueDate !== '—' ? <p>{invoice.dueLabel} {invoice.dueDate}</p> : null}
      </header>
      <section className="thermal-rows">
        <h2>{invoice.separateShipping ? 'Bill to' : 'To'}</h2>
        {invoice.buyer.map((line, index) => <p key={index}>{line}</p>)}
        {invoice.placeOfSupply !== '—' ? <p>Place of supply: {invoice.placeOfSupply}</p> : null}
      </section>
      {invoice.separateShipping && <section className="thermal-rows">
        <h2>Ship to</h2>
        {invoice.shipTo.map((line, index) => <p key={index}>{line}</p>)}
      </section>}
      <section className="thermal-rows">
        <p className="thermal-pair"><strong>Item</strong><strong>Amount (INR)</strong></p>
        {invoice.lines.map((line) => (
          <div className="thermal-item" key={line.index}>
            <p>{line.name}</p>
            <p className="thermal-pair"><span>{line.quantity} × {line.rate}</span><span>{line.taxable}</span></p>
            {line.hsn !== '—' ? <p>HSN {line.hsn}</p> : null}
            {invoice.showDiscount && line.discount !== '0.00' ? <p>Discount {line.discount}</p> : null}
          </div>
        ))}
      </section>
      <section className="thermal-rows thermal-summary">
        {invoice.totals.map((row) => (
          <p className={`thermal-pair${row.emphasize ? ' thermal-total' : ''}`} key={row.label}>
            <span>{row.label}</span><span>{row.amount}</span>
          </p>
        ))}
      </section>
    </article>
  )
}
