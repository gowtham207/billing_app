---
name: "PeakSuite Editorial SaaS"
description: "Modern editorial SaaS design system for PeakSuite with an off-white canvas, deep navy typography, electric indigo actions, and soft mint accents."
---

## Overview

PeakSuite is a business operations platform for retailers, wholesalers, service businesses, and multi-branch teams. The visual language pairs editorial clarity with operational precision: generous off-white breathing room, deep navy authority, electric indigo for decisive primary actions, and soft mint accents for live status and collection progress. Layouts vary rhythmically across sections—centered hero showcases, split directories, interactive scroll stages, and structured feature walkthroughs—avoiding repetitive card stacks.

## Colors

The palette anchors on a crisp off-white canvas (`#FAF8FF`) and deep navy ink (`#131B2E`) for effortless long-form reading. Electric indigo (`#3525CD` / `#4F46E5`) drives primary calls to action, while soft mint (`#64F9BC` / `#006C4B`) highlights active states, collection progress, and workflow milestones.

- **Primary:** Electric indigo for primary CTAs, active navigation indicators, and key interactive controls.
- **Secondary (Mint):** Soft mint containers and deep emerald ink for positive operational status, badges, and subtle editorial accents.
- **Surface & Ink:** Warm off-white ground with pure white elevated panels and deep navy text.

```yaml
colors:
  mint-glow: "#64F9BC"
  navy-ink: "#131B2E"
  light:
    primary: "#3525CD"
    on-primary: "#FFFFFF"
    primary-container: "#4F46E5"
    on-primary-container: "#FFFFFF"
    secondary: "#006C4B"
    on-secondary: "#FFFFFF"
    secondary-container: "#64F9BC"
    on-secondary-container: "#003825"
    tertiary: "#7E3000"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#A44100"
    on-tertiary-container: "#FFFFFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#131B2E"
    surface: "#FAF8FF"
    surface-dim: "#D2D9F4"
    surface-bright: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FF"
    surface-container: "#EAEDFF"
    surface-container-high: "#E2E7FF"
    surface-container-highest: "#DAE2FD"
    on-surface: "#131B2E"
    surface-variant: "#E3E0F4"
    on-surface-variant: "#464555"
    outline: "#777587"
    outline-variant: "#C7C4D8"
    inverse-surface: "#283044"
    inverse-on-surface: "#EEF0FF"
    inverse-primary: "#C3C0FF"
  dark:
    primary: "#C3C0FF"
    on-primary: "#1D00A5"
    primary-container: "#4F46E5"
    on-primary-container: "#FFFFFF"
    secondary: "#45DFA4"
    on-secondary: "#003825"
    secondary-container: "#00BD85"
    on-secondary-container: "#002114"
    tertiary: "#FFB695"
    on-tertiary: "#571F00"
    tertiary-container: "#A44100"
    on-tertiary-container: "#FFFFFF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0B1326"
    on-background: "#DAE2FD"
    surface: "#0B1326"
    surface-dim: "#0B1326"
    surface-bright: "#31394D"
    surface-container-lowest: "#060E20"
    surface-container-low: "#131B2E"
    surface-container: "#171F33"
    surface-container-high: "#222A3D"
    surface-container-highest: "#2D3449"
    on-surface: "#DAE2FD"
    surface-variant: "#464555"
    on-surface-variant: "#C7C4D8"
    outline: "#918FA1"
    outline-variant: "#464555"
    inverse-surface: "#DAE2FD"
    inverse-on-surface: "#283044"
    inverse-primary: "#4D44E3"
```

## Typography

**Wix Madefor Display** commands headlines with crisp geometric authority, paired with **Instrument Sans** for highly legible body copy and UI controls, and **Red Hat Mono** for invoice codes, SKUs, and motion timing specs.

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 56px
    fontWeight: 700
    lineHeight: 62px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.6px
  display-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 44px
    fontWeight: 700
    lineHeight: 50px
    letterSpacing: -0.8px
  display-md-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.3px
  headline-sm:
    fontFamily: "Wix Madefor Display"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.2px
```

## Layout & Spacing

The website uses a **Fixed-Max-Width Grid** (`1200px` content container) on desktop with generous editorial vertical rhythm (`64px`–`96px` section padding) and a **Fluid Grid** with `20px` horizontal gutters on mobile (`390px`). A strict `4px` / `8px` spacing scale aligns all interactive rows, device frames, and split columns.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  section-lg: 96px
  page-margin: 20px
```

## Elevation & Depth

Depth is achieved through **tonal surface layering** (`surface` → `surface-container-lowest` → `surface-container-low`) paired with subtle `1px` `outline-variant` hairlines and restrained, diffused ambient shadows reserved strictly for product screenshot frames, the layered mobile Bills overlay, and modal lightboxes.

## Shapes

Crisp, modern geometry with `8px` (`DEFAULT`) for buttons and inputs, `12px` (`md`) for feature rows and cards, `16px` (`lg`) for device frames and panels, and `9999px` (`full`) for status pills and icon buttons.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is editorial, restrained, and strictly hardware-accelerated (`transform`, `opacity`). Hero elements enter once with a gentle lift; sections reveal once on viewport entry; interactive links, buttons, and screenshots provide crisp hover and keyboard-focus feedback. A `2px` scroll progress bar tracks reading depth beneath the sticky header. All motion respects `prefers-reduced-motion: reduce` with immediate static states.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  hero-enter:
    duration: 450ms
    delay: 80ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  section-reveal:
    duration: 380ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  lightbox-open:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, grounded, operational. Speaks to business owners, branch managers, and finance leads without SaaS buzzwords ("streamline", "elevate", "reimagine" are banned).
- **Capitalisation:** Sentence case across all headings, navigation items, buttons, and table headers.
- **Terminology:** Consistent PeakSuite domain nouns: _quotations_, _sales orders_, _bills_, _payments_, _credit notes_, _stock levels_, _warehouses_, _purchase orders_, _goods receipts_, _branches_.
- **Button labels:** Clear verb-noun actions (_See the product tour_, _Explore features_, _Previous_, _Next_).
- **Do's and Don'ts:**
  - **Do** preserve real PeakSuite product screenshots with natural aspect ratios and legible UI details.
  - **Do** include keyboard-focus rings (`focus-visible:outline-2 focus-visible:outline-light-primary`) on every interactive element.
  - **Don't** include pricing, testimonials, customer logos, technology stack badges, or personal portfolio copy.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Accordion** → `@components/accordion.html` — `accordion-single`, `accordion-group`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
