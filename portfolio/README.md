# PeakSuite product website

The public product site explains PeakSuite’s purpose, intended customers, features, and billing workflow. The screenshot gallery uses real app screens populated with demo data.

The home page links to seven feature pages. Edit their copy, workflow examples, and related links in `src/product-pages.json`.

## Development

Run `pnpm install` and `pnpm dev` from this directory. Run `pnpm build` to generate the static site in `dist/`. The build pre-renders the page into HTML, so crawlers can read the site before JavaScript runs.

Set `SITE_URL` to the final public URL before running `pnpm build`. The build adds canonical URLs, a sitemap covering all eight pages and their screenshots, and an absolute sitemap reference in `dist/robots.txt`. Each feature directory serves its pre-rendered `index.html`.

If the site is hosted under a path such as `/portfolio/`, include that path in `SITE_URL` and serve the generated robots directives at the host root `/robots.txt`. Merge the sitemap line into the host’s existing robots file when it serves multiple apps.

## Add screenshots

1. Place PNG, JPEG, WebP, or AVIF screenshots in `public/screenshots/`.
2. Add a record to `src/screenshots.json` with the file name, a title, and a descriptive `description` for the image. Set `portrait` to `true` for phone screenshots.
3. Rebuild to include the images in the generated site. The first screenshot is used in the featured project preview.

