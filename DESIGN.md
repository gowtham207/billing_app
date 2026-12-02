---
name: "Tillmark Merchant OS"
description: "A crisp, light-first design system for store billing, customer credit accounts, and daily retail operations."
---

## Overview

Tillmark is built for independent store owners and wholesale-retail merchants who balance walk-in counter billing with B2B supplier orders, credit accounts, and daily store tasks. The interface feels calm, trustworthy, and fast—like a well-kept merchant ledger modernized for the browser.

We pair a **Corporate / Modern** structure with **Tinted Teal** tonal surfaces and **Soft Tactile** geometry. Clean hierarchy, tabular numbers, and generous breathing room keep financial figures and store statuses immediately scannable without visual noise.

## Colors

The palette is anchored by a deep cyan-teal primary (`#005A71`) that communicates financial reliability, paired with an ochre-amber tertiary accent (`#794602` / `#CA8A04`) reserved for pending approvals and priority highlights. Surfaces step subtly from cool tinted canvas (`#F7FAFC`) to crisp white cards (`#FFFFFF`).

- **Primary:** Cyan-teal for primary actions (`Create Bill`), active navigation states, and key interactive controls.
- **Secondary:** Cool slate-teal for supporting badges, filter chips, and muted metadata.
- **Tertiary / Accent:** Warm ochre for overdue reminders, low-stock alerts, and secondary callouts.
- **Status:** Semantic green (`success`) for paid invoices and settled balances; crimson (`error`) for overdue bills; amber (`warning`) for pending credit approvals. Never use status colors decoratively.

```yaml
colors:
  accent: "#CA8A04"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  light:
    primary: "#005A71"
    on-primary: "#FFFFFF"
    primary-container: "#0E7490"
    on-primary-container: "#D3F1FF"
    secondary: "#46626E"
    on-secondary: "#FFFFFF"
    secondary-container: "#C9E7F5"
    on-secondary-container: "#17343F"
    tertiary: "#794602"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFDCBD"
    on-tertiary-container: "#4A2800"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F7FAFC"
    on-background: "#181C1E"
    surface: "#F7FAFC"
    surface-dim: "#D7DADD"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F4F6"
    surface-container: "#EBEEF0"
    surface-container-high: "#E6E8EB"
    surface-container-highest: "#E0E3E5"
    on-surface: "#181C1E"
    surface-variant: "#DAE4E9"
    on-surface-variant: "#3F484C"
    outline: "#6F787D"
    outline-variant: "#BEC8CD"
    inverse-surface: "#2D3133"
    inverse-on-surface: "#EEF1F3"
    inverse-primary: "#81D1F0"
  dark:
    primary: "#81D1F0"
    on-primary: "#003544"
    primary-container: "#0E7490"
    on-primary-container: "#D3F1FF"
    secondary: "#AECBD9"
    on-secondary: "#17343F"
    secondary-container: "#314D58"
    on-secondary-container: "#C9E7F5"
    tertiary: "#FFB86F"
    on-tertiary: "#4A2800"
    tertiary-container: "#693C00"
    on-tertiary-container: "#FFDCBD"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#101416"
    on-background: "#E0E3E5"
    surface: "#101416"
    surface-dim: "#101416"
    surface-bright: "#363A3C"
    surface-container-lowest: "#0B0F11"
    surface-container-low: "#181C1E"
    surface-container: "#1C2022"
    surface-container-high: "#272B2C"
    surface-container-highest: "#313537"
    on-surface: "#E0E3E5"
    surface-variant: "#3F484C"
    on-surface-variant: "#BEC8CD"
    outline: "#899297"
    outline-variant: "#3F484C"
    inverse-surface: "#E0E3E5"
    inverse-on-surface: "#2D3133"
    inverse-primary: "#006781"
```

## Typography

Tillmark uses **Space Grotesk** for display figures and page headings to give financial totals and store names crisp geometric authority, paired with **Instrument Sans** for body copy, tables, and form controls for high legibility at small sizes. **Space Mono** is reserved for invoice numbers, SKU codes, and register IDs. All currency and metric values use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Space Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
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
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Space Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Tillmark uses a **Responsive Shell Grid** with a persistent `240px` left navigation rail on desktop (`>= 1024px`) and a collapsible header drawer plus compact bottom bar on mobile (`< 1024px`). Main content sits on a 12-column CSS Grid with `16px` gutters on mobile and `24px` gutters on desktop, bounded to a `1280px` max width inside the workspace canvas. Spacing follows a strict `4px` base unit (`8px`, `12px`, `16px`, `24px`, `32px`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Elevation relies on **Tonal Layers and Hairline Borders** rather than heavy drop shadows. The page canvas sits on `surface` (`#F7FAFC`), primary cards sit on `surface-container-lowest` (`#FFFFFF`) with a `1px` `outline-variant` hairline border, and recessed summary strips or table headers sit on `surface-container-low` (`#F1F4F6`). Floating menus and drawers may use a soft, low-opacity ambient shadow without backdrop blur.

## Shapes

The shape language is **Soft Tactile**: approachable without feeling toy-like. Interactive buttons, inputs, and select controls use `8px` (`md`), cards and data tables use `12px` (`lg`), and status pills or avatars use `9999px` (`full`). Nested elements inside padded cards step down one radius size.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and immediate, matching the pace of counter checkout and ledger updates. Hover and active states respond in `100ms`, while drawers or filter transitions settle in `200ms` with a clean ease-out curve. No decorative loops or layout-shifting transitions are used, and `prefers-reduced-motion` is respected.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Practical, concise, and merchant-first. Speak in clear numbers and concrete actions ("Mark Paid", "Send Reminder", "Create Bill"), avoiding corporate jargon or hype.
- **Capitalisation:** Sentence case for headings, table headers, and descriptions; Title Case for short status badges and primary navigation items.
- **Terminology:** Use "Bills" for customer invoices/receipts, "Stores" for branch or B2B client accounts, "Deals" for restock/wholesale pipeline opportunities, and "Tasks" for operational follow-ups.
- **Numbers & dates:** Format currency with two decimal places (`$1,420.50`), use `tabular-nums`, and write short dates (`Dec 2`, `Due in 3d`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
