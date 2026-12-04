# Design direction: Aaradhya Setu puja operations

## Contract

| | |
|---|---|
| Product surface | Internal operations console: bookings list (`/`), booking detail (`/bookings/[id]`), WhatsApp delivery log (`/notifications`) |
| User's job | Move each puja booking forward one ritual stage at a time and make sure the devotee received the WhatsApp update |
| Primary action | The single stage-advance button on the booking detail page ("Mark Puja Started", and so on) |
| Hierarchy | Devotee name → current stage → next action → message history. On the list: booking ID and stage badge are what operators scan for |
| Target viewports | 390x844 (temple staff on phones) and 1440x900 (desk) |
| Tone | **Calm temple-office ledger.** Dense, quiet and scannable for repeated daily use. Warm sandstone surfaces, one saffron accent kept for actions, never for decoration |
| Memorable detail | The WhatsApp-style chat panel: the exact rendered message, delivery ticks, and retry inline. It doubles as the audit trail |
| Constraints | Next.js 15 App Router, Tailwind v4 with CSS tokens in `app/globals.css`, Plus Jakarta Sans + JetBrains Mono, no new UI dependencies, WCAG 2.2 AA |

The existing design already matched this direction, so nothing was redesigned. The work was fixing the problems below.

## Findings and fixes

| # | Finding (before) | Fix |
|---|---|---|
| 1 | Home page crashed on every load: a server page called `normalizeStatusParam()` exported from a `'use client'` file | Moved the function to `lib/workflow.ts` with a unit test (RED, then GREEN) |
| 2 | A failed load showed "No bookings match" with all counts at 0, plus a toast | New `LoadErrorPanel` (role="alert", Try again) on the list and the notifications log |
| 3 | Horizontal scroll on phones when a booking has a long video URL | `min-w-0` on the detail grid children |
| 4 | Contrast below AA: white on saffron 3.92, saffron text 3.88, muted ink 3.74–4.27 | `--accent` → `oklch(0.555 0.165 42)` (#be4806), `--ink-muted` → `oklch(0.5 0.018 55)`; now 5.06–5.96 |
| 5 | Small targets: Copy ID 23px tall, ✕ close buttons 23px wide, 13px checkbox, 28px nav links | Copy 28px, close buttons 40x40, nav 36px, checkbox 16px, larger back-link hit area |
| 6 | Focus was the browser's faint 1px default | Global `:focus-visible` 2px saffron ring with offset |

## Known gaps

- On phones the success toast covers the next primary button for its 5 seconds on screen.
- Stage chips show 0 counts while the error panel is visible on a first-load failure.
- The app has no authentication or roles. That is a production gap, not a UI state.
- Only Chromium was tested; Safari and Firefox were not checked. Dark mode is not supported.
