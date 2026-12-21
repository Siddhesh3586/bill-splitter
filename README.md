# BaantDost — Bill Splitter

**Kharcha baanto, dosti pakki.** A free group bill splitter that runs entirely
in the browser — add dost, add kharcha, and instantly see *kaun kisko kitna
dega* with the fewest possible payments.

Live: https://siddhesh3586.github.io/bill-splitter/

## Features

- Add/remove group members with coloured avatar initials
- Expenses with title, amount, payer, category, and **custom split** (split
  among everyone, or only some members — e.g. only the two who went scuba diving)
- Live stats: total kharcha, per-head average, entries, biggest payer
- **Smart settlement** — greedy matching of the biggest debtor to the biggest
  creditor, so the group settles in the fewest payments
- Per-person balance bars (lena hai / dena hai) with paid-vs-share breakdown
- Quick split calculator for a single bill (bill + tip % + people → per head)
- One-tap sample hisaab presets: Dinner night, Goa trip, Flat ka mahina
  (clearly labelled sample data for trying the app)
- Copy the full hisaab as text (paste into WhatsApp) or download it as `.txt`
- Everything saved in `localStorage` — no server, no account, no tracking
- Mobile-first, accessible (labels, focus states, aria-live), reduced-motion support

## Tech

Plain HTML, CSS and vanilla JavaScript. No frameworks, no build step.
Settlement/balance logic is pure functions in `script.js` (also exportable
for Node unit tests).

Built by [Siddhesh Mahadik](https://siddhesh3586.github.io/).
