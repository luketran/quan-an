# Quán Ăn

Order and payment app for a small Vietnamese restaurant, built for staff phones.

[![CI](https://github.com/luketran/quan-an/actions/workflows/ci.yml/badge.svg)](https://github.com/luketran/quan-an/actions/workflows/ci.yml)

**Live:** https://quan-an-mauve.vercel.app · **Design doc:** [docs/design.md](docs/design.md)

## What it does

- Floor plan of tables plus takeaway orders, shared live across every staff phone. Tap a table to
  open a drawer with its order: add or remove dishes and take payment there. (Delivery was removed
  on 2026-11-29; old delivery orders still show in history and reports.)
- Menu with categories, per-line notes, "sold out" switch
- Payment by cash (change calculator) or bank transfer (VietQR with exact amount)
- Order history and daily reports by payment method and top dishes
- Owner and staff roles

## Stack

Next.js 16 (server actions) · React 19 · Tailwind 4 · Postgres (Neon, Singapore) ·
PGlite for local dev · bcrypt + JWT cookie auth · Vercel

## Key design points

- One open order per table is enforced by a partial unique index, not the UI.
- Totals are recomputed in SQL after every change; dish name and price are copied
  into each order line so menu edits never change old bills.
- Payment is idempotent (`WHERE status = 'open'`), so a double tap cannot pay twice.
- Deliberately out of scope for v1: kitchen screen, printed receipts, inventory,
  customer self-order, offline mode. Reasons in the design doc.

## Run locally

```bash
npm install
npm run dev
```

No database setup needed: without `DATABASE_URL`, the app uses an embedded Postgres
in `.pglite/`. Open http://localhost:3000/setup to create the owner account.

Production needs `DATABASE_URL` (or `POSTGRES_URL`) and `AUTH_SECRET`.

`AUTH_DISABLED=1` turns login off for now: anyone who opens the app acts as the shop owner. Remove the variable (and redeploy) to require login again.

## Tests

```bash
npm test
```

18 integration tests run every server action against an in-memory Postgres
(PGlite). CI runs typecheck, lint and tests on every push. Details in the design doc.
