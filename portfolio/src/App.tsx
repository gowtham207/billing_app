import { useEffect, useRef, useState } from 'react'
import screenshotFiles from './screenshots.json'
import productPages from './product-pages.json'
import { WorkflowVisual } from './WorkflowVisual'

type Screenshot = { file: string; title: string; description: string; portrait?: boolean; feature?: string }

const entries: Screenshot[] = screenshotFiles
const screenshots = entries.map((image) => ({
  ...image,
  src: `${import.meta.env.BASE_URL}screenshots/${image.file}`,
}))

const moduleIcons: Record<string, string> = {
  billing: 'receipt_long', crm: 'group', inventory: 'inventory_2', purchasing: 'local_shipping',
  expenses: 'payments', reporting: 'monitoring', administration: 'admin_panel_settings',
}

const featuredModules = ['billing', 'inventory', 'crm'].flatMap((slug) => {
  const feature = productPages.find((item) => item.slug === slug)
  const image = screenshots.find((item) => item.feature === slug)
  return feature && image ? [{ feature, image }] : []
})

const modulePreviews: Record<string, { title: string; rows: [string, string][] }> = {
  purchasing: { title: 'Purchase order pipeline', rows: [['Supplier', 'Apex Packaging Co.'], ['Goods receipt', 'GRN-114 · Received'], ['Supplier bill', 'SB-441 · ₹42,800.00']] },
  expenses: { title: 'Expense register', rows: [['Freight and dispatch', '₹6,450.00'], ['Warehouse utilities', '₹4,120.00'], ['Packaging supplies', '₹2,900.00']] },
  administration: { title: 'Organization access and audit', rows: [['Operations role', 'Billing, stock, and receipts'], ['Finance reviewer', 'Reports and ledgers'], ['Audit log', 'Bill BILL-1042 posted']] },
}

const audiences = [
  { title: 'Retailers and wholesalers', detail: 'For stores and distributors that bill customers regularly and need to see stock and outstanding balances in the same place.' },
  { title: 'Service businesses', detail: 'For teams that send quotations, turn accepted work into bills, and follow up on partial or overdue payments.' },
  { title: 'Multi-branch operators', detail: 'For owners overseeing multiple branches or organizations who need clear access rules and a record of financial changes.' },
]

const workflow = [
  { title: 'Start with a quote', detail: 'Capture what the customer needs and prepare a quotation or sales order.' },
  { title: 'Issue the bill', detail: 'Create the bill, confirm what was billed, and share it with the customer.' },
  { title: 'Collect and reconcile', detail: 'Record the receipt, apply it to the bill, and see the remaining balance and payment history.' },
]

const questions = [
  { title: 'Can I manage more than one organization?', detail: 'Yes. Each organization has its own customers, stock, documents, and team access. An administrator can manage organizations and their available modules from a separate console.' },
  { title: 'Can I control who sees billing and stock information?', detail: 'Yes. Assign roles within each organization. A role can give a team member read-only access or let them make changes, depending on the permissions you select.' },
  { title: 'Can I use PeakSuite on a phone?', detail: 'The workspace adapts to smaller screens. The Bills page shows a card for each bill with its balance, status, tax details, and sharing action.' },
]

function ProductPreview() {
  const image = screenshots[0]
  const phone = screenshots.find((shot) => shot.portrait)
  return (
    <div className="preview-stage">
      <div className="project-preview">
        <div className="preview-caption"><span className="browser-dots" aria-hidden="true"><i /><i /><i /></span><span>PeakSuite · Billing Dashboard</span></div>
        {image ? <img src={image.src} alt={image.description} width="1440" height="960" fetchPriority="high" />
          : <div className="preview-empty"><span>PS</span><p>PeakSuite</p><small>Billing and workspace administration</small></div>}
      </div>
      {image && phone && <div className="phone-preview"><img src={phone.src} alt={phone.description} width="390" height="844" loading="lazy" /></div>}
    </div>
  )
}

function ScreenshotGallery() {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const current = selected === null ? undefined : screenshots[selected]
  const pageSize = 3
  const pageCount = Math.ceil(screenshots.length / pageSize)
  const start = (page - 1) * pageSize
  const visibleScreenshots = screenshots.slice(start, start + pageSize)

  return (
    <section id="screenshots" className="section-wrap section-rule" aria-labelledby="screenshots-title">
      <div className="section-heading"><div data-reveal><p className="eyebrow">Product screenshots</p><h2 id="screenshots-title">Inside PeakSuite</h2><p className="gallery-note">Actual PeakSuite screens populated with demo data.</p></div>
      {pageCount > 1 && (
        <nav className="gallery-pagination" aria-label="Screenshot pages">
          <button className="outline-button" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span role="status">Page {page} of {pageCount}</span>
          <button className="outline-button" type="button" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
      </div>
      <div className="gallery-grid">
        {visibleScreenshots.map((image, index) => (
          <button data-reveal key={image.src} type="button" className="gallery-card" onClick={() => { setSelected(start + index); dialog.current?.showModal() }}>
            <img src={image.src} alt={image.description} width={image.portrait ? 390 : 1440} height={image.portrait ? 844 : 960} loading="lazy" className={image.portrait ? 'portrait' : undefined} />
            <span className="gallery-card-label">{image.title}<span aria-hidden="true">↗</span></span>
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="lightbox" onClose={() => setSelected(null)} aria-label="Screenshot preview">
        {current && <div>
          <div className="lightbox-header"><h3>{current.title}</h3><button type="button" className="outline-button" onClick={() => dialog.current?.close()}>Close</button></div>
          <img src={current.src} alt={current.description} />
          {screenshots.length > 1 && <div className="lightbox-controls">
            <button className="outline-button" type="button" disabled={selected === 0} onClick={() => setSelected((index) => (index ?? 0) - 1)}>Previous</button>
            <span>{(selected ?? 0) + 1} of {screenshots.length}</span>
            <button className="outline-button" type="button" disabled={selected === screenshots.length - 1} onClick={() => setSelected((index) => (index ?? 0) + 1)}>Next</button>
          </div>}
        </div>}
      </dialog>
    </section>
  )
}

function FeaturePage({ page }: { page: (typeof productPages)[number] }) {
  const featureScreenshot = screenshots.find((image) => image.feature === page.slug)
  const preview = modulePreviews[page.slug]
  const currentIndex = productPages.indexOf(page)
  const previous = productPages[currentIndex - 1]
  const next = productPages[currentIndex + 1]
  return (
    <>
      <div className="detail-band"><section id="top" className="section-wrap detail-hero" aria-labelledby="feature-title">
        <div>
        <a className="detail-back" href="../#features"><span aria-hidden="true">←</span> All features</a>
        <p className="eyebrow">{page.title}</p>
        <h1 id="feature-title">{page.headline}</h1>
        <p className="project-intro">{page.description}</p>
        </div>
        {featureScreenshot ? (
          <a className="detail-preview" href="../#screenshots" aria-label={`See product screenshots, including ${featureScreenshot.title}`}>
            <img src={`../screenshots/${featureScreenshot.file}`} width="1440" height="960" alt={featureScreenshot.description} />
          </a>
        ) : preview && (
          <div className="module-preview">
            <div className="module-preview-heading"><h2>{preview.title}</h2><span>Example</span></div>
            <dl>{preview.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          </div>
        )}
      </section></div>
      <div className="section-wrap feature-content">
          <section data-reveal aria-labelledby="example-title">
            <h2 id="example-title">Typical workflow</h2>
            <ol className="workflow detail-workflow">
              {page.steps.map((step, index) => <li key={step}><span className="step-number">Step {index + 1}</span><p>{step}</p></li>)}
            </ol>
          </section>
          <section aria-labelledby="capabilities-title">
            <h2 id="capabilities-title">What you can do</h2>
            <div className="features detail-features">
              {page.items.map((item) => <article data-reveal key={item.title}><h3>{item.title}</h3><p>{item.detail}</p></article>)}
            </div>
          </section>
      </div>
      <div className="section-wrap"><section data-reveal className="related-panel" aria-labelledby="related-title">
        <h2 id="related-title">Related features</h2>
        <div className="features related-features">
          {page.related.map((slug) => {
            const related = productPages.find((feature) => feature.slug === slug)
            return related && <a className="feature-link" key={slug} href={`../${slug}/`}><h3>{related.title}</h3><p>{related.description}</p></a>
          })}
        </div>
      </section></div>
      <nav className="section-wrap feature-pagination" aria-label="Feature page navigation">
        {previous && <a href={`../${previous.slug}/`} rel="prev"><span>Previous feature</span>{previous.title}</a>}
        <p>Feature {currentIndex + 1} of {productPages.length}</p>
        {next && <a href={`../${next.slug}/`} rel="next"><span>Next feature</span>{next.title}</a>}
      </nav>
    </>
  )
}

export default function App({ pageSlug = '' }: { pageSlug?: string }) {
  const page = productPages.find((feature) => feature.slug === pageSlug)
  const home = page ? '../' : './'
  const [workflowStep, setWorkflowStep] = useState(0)
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!main.current || !('IntersectionObserver' in window)) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (preference.matches) return
    const elements = [...main.current.querySelectorAll<HTMLElement>('[data-reveal]')]
      .filter((element) => element.getBoundingClientRect().top > window.innerHeight)
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return
        target.classList.add('reveal-visible')
        observer.unobserve(target)
      })
    }, { threshold: 0.1 })
    elements.forEach((element) => {
      element.classList.add('reveal-on-scroll')
      observer.observe(element)
    })
    return () => {
      observer.disconnect()
      elements.forEach((element) => element.classList.remove('reveal-on-scroll', 'reveal-visible'))
    }
  }, [])
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="scroll-progress" aria-hidden="true" />
        <div className="site-header-inner">
          <a className="wordmark" href={home} aria-label="PeakSuite home"><img src={`${home}peaksuite.svg`} alt="" width="28" height="28" />PeakSuite</a>
          <nav aria-label="Main navigation"><a href={`${home}#features`}>Features</a><a href={`${home}#customers`}>Who it’s for</a><a href={`${home}#faq`}>FAQ</a></nav>
          <a className="nav-tour" href={`${home}#product-tour`}>Product tour</a>
        </div>
      </header>
      <main id="main" ref={main}>{page ? <FeaturePage page={page} /> : <>
        <div className="hero-band"><section id="top" className="hero section-wrap" aria-labelledby="intro-title">
          <div className="hero-copy">
            <h1 id="intro-title">From first quote to <span>final payment.</span></h1>
            <p className="hero-description">Follow every sale from the first quote to the final payment, see what is in stock across warehouses, and know what still needs attention.</p>
            <div className="hero-actions"><a className="solid-button" href="#product-tour">See the product tour <span aria-hidden="true">↓</span></a><a className="outline-button" href="#features">Explore features</a></div>
          </div>
          <ProductPreview />
        </section></div>
        <section id="features" className="section-wrap section-rule catalog-layout" aria-labelledby="features-title">
          <div className="section-heading"><div><p className="eyebrow">Feature directory</p><h2 id="features-title">Seven connected modules for daily operations</h2></div>
            <p className="project-intro">Select a module to see what it does and how it fits into your daily work.</p>
          </div>
          <div className="featured-modules">{featuredModules.map(({ feature, image }) => (
              <a className="feature-link featured-module" key={feature.slug} href={`./${feature.slug}/`}>
                <div className="featured-module-image"><img src={image.src} alt="" width="1440" height="960" loading="lazy" /></div>
                <div className="featured-module-copy"><h3>{feature.title}</h3><span aria-hidden="true">↗</span><p>{feature.description}</p></div>
              </a>
          ))}</div>
          <div className="feature-directory">{productPages.filter((feature) => !featuredModules.some((item) => item.feature === feature)).map((feature) => (
            <a className="feature-link" key={feature.slug} href={`./${feature.slug}/`}>
              <span className="module-icon material-symbols-outlined" aria-hidden="true">{moduleIcons[feature.slug]}</span>
              <div><h3>{feature.title}</h3><p>{feature.description}</p></div>
              <span className="module-link-label" aria-hidden="true">↗</span>
            </a>
          ))}</div>
        </section>
        <div className="workflow-band"><section id="product-tour" className="section-wrap workflow-showcase" aria-labelledby="workflow-title">
          <div data-reveal><p className="eyebrow">Connected workflow</p><h2 id="workflow-title">From quotation to payment</h2>
          <ol className="workflow">
            {workflow.map((step, index) => <li key={step.title}>
              <button type="button" aria-pressed={workflowStep === index} onClick={() => setWorkflowStep(index)}>
                <span className="workflow-step-label">Step {index + 1}</span><strong>{step.title}</strong><span>{step.detail}</span>
              </button>
            </li>)}
          </ol>
          </div>
          <WorkflowVisual step={workflowStep} />
        </section></div>
        <ScreenshotGallery />
        <div className="audience-band"><section id="customers" className="section-wrap section-rule" aria-labelledby="customers-title">
          <div className="about purpose">
            <div><p className="eyebrow">Who it’s for</p><h2 id="customers-title">For teams that sell, bill, and collect</h2></div>
            <p>PeakSuite brings the steps of a sale into one workspace. See what was quoted, what was billed, which payments came in, and what still needs attention.</p>
          </div>
          <div className="features audience-grid">{audiences.map((audience, index) => <article data-reveal key={audience.title}><span className="material-symbols-outlined" aria-hidden="true">{['storefront', 'receipt_long', 'domain'][index]}</span><h3>{audience.title}</h3><p>{audience.detail}</p></article>)}</div>
        </section></div>
        <section data-reveal id="faq" className="section-wrap section-rule about" aria-labelledby="faq-title">
          <h2 id="faq-title">Common questions</h2>
          <div className="questions">{questions.map((question) => <details key={question.title}><summary>{question.title}</summary><p>{question.detail}</p></details>)}</div>
        </section>
      </>}</main>
      <footer className="footer-band"><div className="section-wrap footer">
        <div><a className="wordmark" href={home}><img src={`${home}peaksuite.svg`} alt="" width="24" height="24" />PeakSuite</a><p>Business operations for retailers, wholesalers, service teams, and multi-branch organizations.</p></div>
        <nav aria-label="Footer features">
          {[
            { title: 'Sales and CRM', pages: productPages.slice(0, 2) },
            { title: 'Operations', pages: productPages.slice(2, 4) },
            { title: 'Finance', pages: productPages.slice(4, 6) },
            { title: 'Control', pages: productPages.slice(6) },
          ].map((group) => <div key={group.title}><h2>{group.title}</h2>{group.pages.map((feature) => <a key={feature.slug} href={`${home}${feature.slug}/`}>{feature.title}</a>)}</div>)}
        </nav>
      </div></footer>
    </>
  )
}
