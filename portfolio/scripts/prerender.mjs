import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import App from '../.prerender/App.js'

const dist = new URL('../dist/', import.meta.url)
const template = await readFile(new URL('index.html', dist), 'utf8')
const pages = JSON.parse(await readFile(new URL('../src/product-pages.json', import.meta.url), 'utf8'))
const screenshots = JSON.parse(await readFile(new URL('../src/screenshots.json', import.meta.url), 'utf8'))
const productTour = {
  slug: 'peaksuite',
  title: 'Billing, Inventory & Business Operations',
  description: 'Explore PeakSuite’s connected billing, customer management, inventory, and purchasing workflows.',
}
const showcase = {
  slug: 'showcase',
  title: 'Desktop, Tablet & Mobile Browser Showcase',
  description: 'Explore the same PeakSuite web application across laptop, tablet, and phone browser previews with actual product screenshots.',
}
const routes = [{ slug: '' }, productTour, showcase, ...pages]

function escapeMarkup(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

const siteUrl = process.env.SITE_URL ? new URL(process.env.SITE_URL) : null
if (siteUrl) {
  if (!['http:', 'https:'].includes(siteUrl.protocol) || siteUrl.username || siteUrl.password || siteUrl.search || siteUrl.hash) {
    throw new Error('SITE_URL must be a public HTTP(S) URL without credentials, a query, or a fragment.')
  }
  siteUrl.pathname = siteUrl.pathname.replace(/\/?$/, '/')
}

for (const route of routes) {
  const folder = route.slug ? route.slug + '/' : ''
  const markup = renderToString(createElement(App, { pageSlug: route.slug }))
  let html = template
    .replace('<html lang="en">', `<html lang="en" data-page="${escapeMarkup(route.slug)}">`)
    .replace('<div id="root"></div>', () => `<div id="root">${markup}</div>`)
  if (folder) {
    const title = escapeMarkup(`${route.title} | PeakSuite`)
    const description = escapeMarkup(route.description)
    html = html
      .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
      .replace(/(<meta (?:property="og:title") content=")[^"]*/, (_tag, prefix) => prefix + title)
      .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, (_tag, prefix) => prefix + description)
      .replace(/((?:src|href)=")\.\/(?=assets\/|favicon\.svg)/g, '$1../')
  }
  if (siteUrl) {
    const pageUrl = new URL(route.slug === productTour.slug ? './' : folder, siteUrl).href
    const canonical = escapeMarkup(pageUrl)
    const featured = screenshots.find((image) => image.feature === route.slug) ?? screenshots[0]
    const metadata = [
      `<link rel="canonical" href="${canonical}" />`,
      `<meta property="og:url" content="${canonical}" />`,
    ]
    if (featured) {
      const imageUrl = escapeMarkup(new URL('screenshots/' + encodeURIComponent(featured.file), siteUrl).href)
      metadata.push(
        `<meta property="og:image" content="${imageUrl}" />`,
        `<meta property="og:image:alt" content="${escapeMarkup(featured.description)}" />`,
        `<meta name="twitter:image" content="${imageUrl}" />`,
        `<meta name="twitter:image:alt" content="${escapeMarkup(featured.description)}" />`,
      )
      html = html.replace('name="twitter:card" content="summary"', 'name="twitter:card" content="summary_large_image"')
    }
    if (route.slug && route.slug !== productTour.slug) {
      const breadcrumb = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'PeakSuite', item: siteUrl.href },
          { '@type': 'ListItem', position: 2, name: route.title, item: pageUrl },
        ],
      }
      metadata.push(`<script type="application/ld+json">${JSON.stringify(breadcrumb).replaceAll('<', '\\u003c')}</script>`)
    }
    html = html.replace('</head>', `  ${metadata.join('\n    ')}\n  </head>`)
  }
  const destination = new URL(folder || './', dist)
  await mkdir(destination, { recursive: true })
  await writeFile(new URL('index.html', destination), html)
}

if (siteUrl) {
  const entries = routes.filter(({ slug }) => slug !== productTour.slug).map(({ slug }) => {
    const loc = escapeMarkup(new URL(slug ? slug + '/' : '', siteUrl).href)
    const images = screenshots
      .filter((image) => !slug || slug === showcase.slug || image.feature === slug)
      .map(({ file }) => `<image:image><image:loc>${escapeMarkup(new URL('screenshots/' + encodeURIComponent(file), siteUrl).href)}</image:loc></image:image>`)
    return `  <url>\n    <loc>${loc}</loc>${images.map((image) => '\n    ' + image).join('')}\n  </url>`
  })
  await writeFile(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join('\n')}\n</urlset>\n`)
  const robots = new URL('robots.txt', dist)
  const directives = await readFile(robots, 'utf8')
  await writeFile(robots, `${directives.trimEnd()}\n\nSitemap: ${new URL('sitemap.xml', siteUrl).href}\n`)
}
await rm(new URL('../.prerender/App.js', import.meta.url), { force: true })
