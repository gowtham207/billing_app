import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'
import productPages from './product-pages.json'
import { appUrl, solutions } from './product-links'


export function SiteNavigation({ home, pageSlug }: { home: string; pageSlug: string }) {
  const [mobile, setMobile] = useState(false)
  const [dropdown, setDropdown] = useState('')
  const [scrolled, setScrolled] = useState(false)
  const [hash, setHash] = useState('')
  const header = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)

  function close() {
    setMobile(false)
    setDropdown('')
  }

  useEffect(() => {
    const readScroll = () => setScrolled(window.scrollY > 12)
    const readHash = () => setHash(window.location.hash)
    const dismiss = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) close()
    }
    readScroll()
    readHash()
    window.addEventListener('scroll', readScroll, { passive: true })
    window.addEventListener('hashchange', readHash)
    document.addEventListener('pointerdown', dismiss)
    return () => {
      window.removeEventListener('scroll', readScroll)
      window.removeEventListener('hashchange', readHash)
      document.removeEventListener('pointerdown', dismiss)
    }
  }, [])

  function anchor(id: string, title: string) {
    return <a href={home + '#' + id} aria-current={home === './' && hash === '#' + id ? 'location' : undefined} onClick={close}>{title}</a>
  }

  function group(id: string, title: string, links: { href: string; title: string; current?: boolean }[]) {
    return <div className="nav-group">
      <button type="button" aria-expanded={dropdown === id} aria-controls={'nav-' + id} data-active={links.some((link) => link.current)} onClick={(event) => {
        opener.current = event.currentTarget
        setDropdown(dropdown === id ? '' : id)
      }}>{title}<ChevronDown size={14} aria-hidden="true" /></button>
      <div id={'nav-' + id} className="nav-dropdown" hidden={dropdown !== id}>
        {links.map((link) => <a key={link.href} href={link.href} aria-current={link.current ? 'page' : undefined} onClick={close}>{link.title}</a>)}
      </div>
    </div>
  }

  return <header ref={header} className="site-header portfolio-header" data-scrolled={scrolled} data-open={mobile} onKeyDown={(event) => {
    if (event.key !== 'Escape') return
    if (dropdown) {
      setDropdown('')
      opener.current?.focus()
    } else if (mobile) {
      close()
      toggle.current?.focus()
    }
  }}>
    <div className="scroll-progress" aria-hidden="true" />
    <div className="site-header-inner">
      <a className="wordmark" href={home} aria-label="PeakSuite home"><img src={home + 'favicon.svg'} alt="" width="32" height="32" />PeakSuite</a>
      <button ref={toggle} type="button" className="mobile-nav-toggle" aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile} aria-controls="portfolio-nav" onClick={() => {
        if (mobile) close()
        else setMobile(true)
      }}>{mobile ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}</button>
      <nav id="portfolio-nav" aria-label="Main navigation">
        {group('product', 'Product', [
          ...productPages.map((page) => ({ href: home + page.slug + '/', title: page.title, current: page.slug === pageSlug })),
          { href: home + 'showcase/', title: 'Product showcase', current: pageSlug === 'showcase' },
        ])}
        {anchor('features', 'Features')}
        {group('solutions', 'Solutions', solutions.map(({ id, title }) => ({ href: home + '#solution-' + id, title })))}
        {anchor('product-tour', 'How it works')}
        {anchor('faq', 'FAQ')}
        <div className="nav-account">
          {appUrl && <a href={appUrl}>Login</a>}
          <a className="nav-tour" href={appUrl ?? home + '#get-started'} onClick={close}>Get started</a>
        </div>
      </nav>
    </div>
  </header>
}
