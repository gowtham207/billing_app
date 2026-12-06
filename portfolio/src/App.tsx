import { useEffect, useRef, useState } from 'react'
import screenshotFiles from './screenshots.json'
import productPages from './product-pages.json'
import { WorkflowVisual } from './WorkflowVisual'
import { Icon } from './Icon'
import { DeviceHero, DeviceShowcase } from './DeviceShowcase'
import { appUrl, demoUrl, productLinks, solutions, testimonials } from './product-links'

import { SiteNavigation } from './SiteNavigation'
import { useScrollMotion } from './useScrollMotion'

type Screenshot = { file: string; title: string; description: string; portrait?: boolean; feature?: string; width?: number; height?: number }

const entries: Screenshot[] = screenshotFiles
const screenshots = entries.map((image) => ({
  ...image,
  src: `screenshots/${image.file}`,
}))

const moduleIcons: Record<string, Parameters<typeof Icon>[0]['name']> = {
  billing: 'receipt_long', crm: 'group', inventory: 'inventory_2', purchasing: 'local_shipping',
  expenses: 'payments', reporting: 'monitoring', administration: 'admin_panel_settings',
}

const benefits = [
  ['billing', 'See what customers owe', 'Review outstanding balances and payment history from the bill.'],
  ['inventory', 'Know what is in stock', 'Check warehouse balances and spot items that need reordering.'],
  ['crm', 'Keep customer records together', 'Find account details and track transactions from one record.'],
  ['reporting', 'Review sales and receipts', 'Use reports to check performance and export supported views.'],
  ['purchasing', 'Follow incoming stock', 'Track purchase orders, goods receipts, and supplier bills.'],
  ['administration', 'Manage each organization separately', 'Give team members access to the tools and records they need.'],
]
const workflow = [
  { title: 'Start with a quote', detail: 'Capture what the customer needs and prepare a quotation or sales order.' },
  { title: 'Issue the bill', detail: 'Create the bill, confirm what was billed, and share it with the customer.' },
  { title: 'Collect and reconcile', detail: 'Record the receipt, apply it to the bill, and see the remaining balance and payment history.' },
]

const questions = [
  { title: 'Can I manage more than one organization?', detail: 'Yes. Each organization has its own customers, stock, documents, and team access. An administrator can manage organizations and their available modules from a separate console.' },
  { title: 'Can I control who sees billing and stock information?', detail: 'Yes. Assign roles within each organization. A role can give a team member read-only access or let them make changes, depending on the permissions you select.' },
  { title: 'Do I need an account to use PeakSuite?', detail: 'Yes. Sign in with an account that has access to your organization. Your assigned role controls which parts of the workspace you can use.' },
  { title: 'Can I use PeakSuite from a tablet or phone?', detail: 'The web app adapts to narrower browser windows. On mobile, the Bills page uses cards to show balances, status, tax details, and the sharing action.' },
  { title: 'Can I record a partial payment?', detail: 'Yes. Apply a receipt to a bill and check the remaining balance and payment history from that bill.' },
]

function ScreenshotGallery({ home, images = screenshots, id = 'screenshots', title = 'See your business in action.' }: {
  home: string
  images?: typeof screenshots
  id?: string
  title?: string
}) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const current = selected === null ? undefined : images[selected]
  const isPreviewOpen = selected !== null
  useEffect(() => {
    if (isPreviewOpen) dialog.current?.showModal()
  }, [isPreviewOpen])
  const pageSize = 3
  const pageCount = Math.ceil(images.length / pageSize)
  const start = (page - 1) * pageSize
  const visibleScreenshots = images.slice(start, start + pageSize)

  return (
    <section id={id} className="section-wrap section-rule" aria-labelledby={id + '-title'}>
      <div className="section-heading"><div data-reveal><h2 id={id + '-title'}>{title}</h2><p className="gallery-note">Select a screen for a closer look. All screenshots use demo data.</p></div>
      {pageCount > 1 && (
        <nav className="gallery-pagination" aria-label="Screenshot pages">
          <button className="outline-button" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span role="status">Page {page} of {pageCount}</span>
          <button className="outline-button" type="button" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
      </div>
      <div className="gallery-grid" key={page}>
        {visibleScreenshots.map((image, index) => (
          <button data-reveal key={image.src} type="button" className="gallery-card" onClick={() => setSelected(start + index)}>
            <img src={home + image.src} alt="" width={image.width ?? (image.portrait ? 390 : 1440)} height={image.height ?? (image.portrait ? 844 : 960)} loading="lazy" className={image.portrait ? 'portrait' : undefined} />
            <span className="gallery-card-label">{image.title}<span aria-hidden="true">↗</span></span><span className="gallery-card-description">{image.description}</span>
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="lightbox" onClose={() => setSelected(null)} aria-label="Screenshot preview">
        {current && <div>
          <div className="lightbox-header"><h3>{current.title}</h3><button type="button" className="outline-button" onClick={() => dialog.current?.close()}>Close</button></div>
          <img src={home + current.src} alt={current.title + ' in PeakSuite'} /><p className="lightbox-description">{current.description}</p>
          {images.length > 1 && <div className="lightbox-controls">
            <button className="outline-button" type="button" disabled={selected === 0} onClick={() => setSelected((index) => (index ?? 0) - 1)}>Previous</button>
            <span>{(selected ?? 0) + 1} of {images.length}</span>
            <button className="outline-button" type="button" disabled={selected === images.length - 1} onClick={() => setSelected((index) => (index ?? 0) + 1)}>Next</button>
          </div>}
        </div>}
      </dialog>
    </section>
  )
}

function FeatureExplorer({ home }: { home: string }) {
  const [selected, setSelected] = useState(0)
  const tabs = useRef<HTMLButtonElement[]>([])
  const feature = productPages[selected]
  const image = screenshots.find((entry) => entry.feature === feature.slug)

  return <section id="features" className="section-wrap section-rule catalog-layout" aria-labelledby="features-title">
    <div className="section-heading" data-reveal>
      <h2 id="features-title">Everything your business needs, connected.</h2>
      <p className="project-intro">Explore the seven modules that make up the PeakSuite workspace.</p>
    </div>
    <div className="module-explorer">
      <div role="tablist" aria-label="PeakSuite modules" aria-orientation="vertical">
        {productPages.map((page, index) => <button type="button" role="tab" id={'module-' + page.slug} aria-controls="module-panel"
          ref={(node) => { if (node) tabs.current[index] = node }} tabIndex={selected === index ? 0 : -1}
          aria-selected={selected === index} key={page.slug} onClick={() => setSelected(index)} onKeyDown={(event) => {
            const last = productPages.length - 1
            const next = {
              ArrowDown: index === last ? 0 : index + 1,
              ArrowUp: index === 0 ? last : index - 1,
              Home: 0, End: last,
            }[event.key]
            if (next === undefined) return
            event.preventDefault()
            setSelected(next)
            tabs.current[next]?.focus()
          }}><Icon name={moduleIcons[page.slug]} />{page.title}</button>)}
      </div>
      <div id="module-panel" role="tabpanel" aria-labelledby={'module-' + feature.slug} tabIndex={0}>
        <div className="module-panel-content" key={feature.slug}>
          {image && <img src={home + image.src} alt={image.description} width={image.width ?? 1440} height={image.height ?? 960} loading="lazy" />}
          <div className="module-summary"><h3>{feature.title}</h3><p>{image?.description ?? feature.description}</p>
            <a className="hero-tour-link" href={home + feature.slug + '/'}>Learn more about {feature.title.toLowerCase()}</a>
          </div>
        </div>
      </div>
    </div>
  </section>
}

function FeaturePage({ page }: { page: (typeof productPages)[number] }) {
  const featureScreenshots = screenshots.filter((image) => image.feature === page.slug)
  const featureScreenshot = featureScreenshots[0]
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
          <a className="detail-preview" href={featureScreenshots.length > 1 ? '#feature-screens' : '../' + featureScreenshot.src} aria-label={featureScreenshots.length > 1 ? 'Browse billing screenshots' : `See ${featureScreenshot.title} screenshot`}>
            <img src={`../screenshots/${featureScreenshot.file}`} width="1440" height="960" alt={featureScreenshot.description} />
          </a>
        ) : null}
      </section></div>
      {featureScreenshots.length > 1 && <ScreenshotGallery home="../" images={featureScreenshots} id="feature-screens" title="Follow billing from quote to payment." />}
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
      <div className="section-wrap feature-next-step"><a className="marketing-primary" href={appUrl ?? '../showcase/'}>{appUrl ? 'Launch Web App' : 'View the product showcase'} <span aria-hidden="true">↗</span></a></div>
      <nav className="section-wrap feature-pagination" aria-label="Feature page navigation">
        {previous && <a href={`../${previous.slug}/`} rel="prev"><span>Previous feature</span>{previous.title}</a>}
        <p>Feature {currentIndex + 1} of {productPages.length}</p>
        {next && <a href={`../${next.slug}/`} rel="next"><span>Next feature</span>{next.title}</a>}
      </nav>
    </>
  )
}

function AccessSection({ home }: { home: string }) {
  return (
    <section id="get-started" className="section-wrap marketing-cta" aria-labelledby="get-started-title">
      <div data-reveal><h2 id="get-started-title">Take control of your business operations.</h2></div>
      <div data-reveal><p>Bring sales, billing, inventory, and customer accounts together with PeakSuite.</p>
        <div className="marketing-actions"><a className="marketing-primary" href={appUrl ?? home + '#product-tour'}>{appUrl ? 'Get started' : 'See how it works'}</a>{demoUrl && <a className="hero-tour-link" href={demoUrl}>Request a demo</a>}</div>
      </div>
    </section>
  )
}

export default function App({ pageSlug = '' }: { pageSlug?: string }) {
  const page = productPages.find((feature) => feature.slug === pageSlug)
  const showcase = pageSlug === 'showcase'
  const home = page || showcase || pageSlug === 'peaksuite' ? '../' : './'
  const [workflowStep, setWorkflowStep] = useState(0)
  const main = useRef<HTMLElement>(null)
  useScrollMotion(main)
  return (
    <div className={page ? 'product-detail-site' : 'product-marketing'}>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteNavigation home={home} pageSlug={pageSlug} />
      <main id="main" ref={main} tabIndex={-1}>{page ? <FeaturePage page={page} /> : showcase ? <><DeviceShowcase home={home} detail /><ScreenshotGallery home={home} /><AccessSection home={home} /></> : <>
        <div className="hero-band marketing-hero-band">
          <section id="top" className="hero section-wrap marketing-hero" aria-labelledby="intro-title">
            <div className="hero-copy">
              <h1 id="intro-title">Run your business from one workspace.</h1>
              <p className="hero-description">Manage sales, billing, stock, customers, and expenses together. See what sold, what’s in stock, and which payments are still due.</p>
              <div className="marketing-actions">
                <a className="marketing-primary" href="#features">Explore PeakSuite</a>
                <a className="hero-tour-link" href={demoUrl ?? '#screenshots'}>{demoUrl ? 'Request a demo' : 'View product screens'}</a>
              </div>
            </div>
            <DeviceHero home={home} />
          </section>
        </div>
        <section id="about" className="section-wrap marketing-intro" aria-labelledby="about-title" data-reveal>
          <div><p className="eyebrow">About PeakSuite</p><h2 id="about-title">Less time piecing together a sale.</h2></div>
          <p>PeakSuite gives retailers, wholesalers, and service teams a shared record of what was quoted, what went out, and what was paid. Open the customer, check available stock, or follow a balance without piecing together records from separate tools.</p>
        </section>
        <FeatureExplorer home={home} />
        <div className="workflow-band"><section id="product-tour" className="section-wrap workflow-showcase" aria-labelledby="workflow-title">
          <div data-reveal><p className="eyebrow">How it works</p><h2 id="workflow-title">From first quote to final payment.</h2>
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
        <DeviceShowcase home={home} />
        <ScreenshotGallery home={home} />
        <div className="audience-band"><section id="customers" className="section-wrap section-rule" aria-labelledby="customers-title">
          <div className="section-heading"><h2 id="customers-title" data-reveal>Built for the way your business works.</h2></div>
          <div className="features audience-grid">{solutions.map((solution, index) => <article id={'solution-' + solution.id} data-reveal key={solution.id}>
            <img src={home + 'screenshots/' + solution.image} alt="" width="1440" height="960" loading="lazy" />
            <Icon className="audience-icon" name={(['storefront', 'receipt_long', 'apartment'] as const)[index]} />
            <h3>{solution.title}</h3><p>{solution.detail}</p>
            <a className="hero-tour-link" href={home + solution.feature + '/'}>Explore features</a>
          </article>)}</div>
        </section></div>
        <section className="section-wrap section-rule" aria-labelledby="benefits-title">
          <div className="section-heading"><h2 id="benefits-title" data-reveal>See where your business stands.</h2></div>
          <div className="benefit-grid">{benefits.map(([slug, title, detail]) => <article data-reveal key={slug}>
            <Icon name={moduleIcons[slug]} /><h3>{title}</h3><p>{detail}</p>
          </article>)}</div>
        </section>
        {testimonials.length > 0 && <section className="section-wrap section-rule" aria-labelledby="testimonials-title">
          <div className="section-heading"><h2 id="testimonials-title">What customers say</h2></div>
          <div className="features">{testimonials.map(({ quote, attribution }) => <figure key={attribution}><blockquote>{quote}</blockquote><figcaption>{attribution}</figcaption></figure>)}</div>
        </section>}
        <section data-reveal id="faq" className="section-wrap section-rule about" aria-labelledby="faq-title">
          <h2 id="faq-title">Common questions</h2>
          <div className="questions">{questions.map((question) => <details key={question.title}><summary>{question.title}</summary><p>{question.detail}</p></details>)}</div>
        </section>
        <AccessSection home={home} />
      </>}</main>
      <footer className="footer-band"><div className="section-wrap footer">
        <div><a className="wordmark" href={home}><img src={`${home}favicon.svg`} alt="" width="24" height="24" />PeakSuite</a><p>Sales, stock, and customer accounts in one browser-based workspace.</p><a className="hero-tour-link" href={home + 'showcase/'}>Explore device previews ↗</a>{productLinks.length > 0 && <nav className="product-links" aria-label="Support and legal">{productLinks.map(({ label, url }) => <a href={url} key={label}>{label}</a>)}</nav>}</div>
        <nav aria-label="Footer navigation">
          <div><h2>Product</h2>{productPages.map((feature) => <a key={feature.slug} href={home + feature.slug + '/'}>{feature.title}</a>)}</div>
          <div><h2>Solutions</h2>{solutions.map(({ id, title }) => <a key={id} href={home + '#solution-' + id}>{title}</a>)}</div>
          <div><h2>Company</h2><a href={home + '#about'}>About</a><a href={home + '#faq'}>FAQ</a></div>
          <div><h2>Account</h2>{appUrl && <a href={appUrl}>Login</a>}<a href={appUrl ?? home + '#get-started'}>Get started</a>{demoUrl && <a href={demoUrl}>Request a demo</a>}</div>
        </nav>
        <p className="footer-copyright">© Technology Peak</p>
      </div></footer>
    </div>
  )
}
