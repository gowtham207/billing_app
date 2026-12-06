# PeakSuite product website

The public product site explains PeakSuite’s purpose, intended customers, features, and billing workflow. The screenshot gallery uses real app screens populated with demo data.

The home page links to seven feature pages and a dedicated device showcase at /showcase/. Edit their copy, workflow examples, and related links in `src/product-pages.json`.

## Development

Run `pnpm install` and `pnpm dev` from this directory. Run `pnpm build` to generate the static site in `dist/`. The build pre-renders the page into HTML, so crawlers can read the site before JavaScript runs.

Set `SITE_URL` to the final public URL before running `pnpm build`. The build adds canonical URLs, a sitemap of the canonical product pages and their screenshots, and an absolute sitemap reference in `dist/robots.txt`. Each feature directory serves its pre-rendered `index.html`.

If the site is hosted under a path such as `/portfolio/`, include that path in `SITE_URL` and serve the generated robots directives at the host root `/robots.txt`. Merge the sitemap line into the host’s existing robots file when it serves multiple apps.

## Add screenshots

1. Place PNG, JPEG, WebP, or AVIF screenshots in `public/screenshots/`.
2. Add a record to `src/screenshots.json` with the file name, a title, and a descriptive `description` for the image. Set `portrait` to `true` for phone screenshots.
3. Rebuild to include the images in the generated site. The first screenshot is used for social previews when a feature-specific image is unavailable.

## Marketing site links

Set `VITE_PEAKSUITE_APP_URL` to the public HTTPS address of the PeakSuite web app to enable the Open PeakSuite buttons. Until then, calls to action take visitors to the product tour or feature directory. Optional footer links come from `VITE_PEAKSUITE_SUPPORT`, `VITE_PEAKSUITE_SOCIAL`, `VITE_PEAKSUITE_PRIVACY`, and `VITE_PEAKSUITE_TERMS`. Use public HTTPS URLs. Add approved testimonials in `src/product-links.ts` to display the testimonial section.

The laptop uses the existing desktop Billing dashboard capture. The tablet Billing dashboard was captured from the real frontend at 900 × 720 using local demo responses, and the phone uses the existing mobile browser Bills capture. Device assets are defined in `src/devices.ts`. The static browser screenshots remain available during loading, with reduced motion, or if WebGL fails.

Set VITE_PEAKSUITE_DEMO_URL to an existing public HTTPS demo booking page to show Request a demo links. Login links use VITE_PEAKSUITE_APP_URL.
