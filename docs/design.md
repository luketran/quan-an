# Design: Quán Ăn, order and payment for a small restaurant

Status: v1 shipped (2026-11-28). Live at https://quan-an-mauve.vercel.app
Author: Luke Tran

## 1. Problem

A small Vietnamese restaurant takes orders on paper and adds up bills by hand.
Several staff serve at the same time, mostly from their own phones. The owner
wants three things:

1. Staff can open a table (or a takeaway order), add dishes, and take payment from a phone, all from
   the floor-plan drawer. An order is created only with its first dishes.
2. Every phone sees the same open orders, so two people do not serve the same table twice.
3. The owner can see revenue per day and per payment method without counting cash slips.

Success for v1: one full service runs on the app with no paper, and the day's
total in the app matches the cash drawer plus bank transfers.

## 2. Scope

**In v1**

- Tables the owner can add, rename, archive. Dine-in and takeaway orders (delivery removed 2026-11-29).
- Menu with categories, prices, and a "sold out" switch staff can flip.
- Order editor: add dishes, quantity, per-line notes ("ít cay"), discount, ship fee.
- Payment: cash (with change calculator) or bank transfer (VietQR image with the exact amount).
- Order history and daily reports (revenue, count, by payment method, top dishes).
- Two roles: owner (menu, staff, settings, reports, cancel paid orders) and staff (everything else).

**Cut on purpose** (asked for or obvious, and said no to)

| Feature | Why it is out |
|---|---|
| Kitchen display screen | In a small shop staff can pass orders to the kitchen directly. A screen adds a device and a failure point before the core loop is proven. |
| Printed receipts | Needs printer hardware and drivers per phone. The bill and the VietQR code on screen cover payment for v1. |
| Inventory, expenses, timekeeping | Different problem (back office). Would double the data model before the core loop is proven. |
| Customer self-order by QR | Needs a public, abuse-resistant surface. Revisit only after staff use v1 daily. |
| Offline mode | Real offline sync (conflicts, replay) is weeks of work; v1 assumes the shop's Wi-Fi or 4G is up. |

## 3. Decisions

**D1. Web app (PWA), not native.** Staff use whatever phone they have, Android and
iOS. A web app installs from a link, updates without an app store, and one
codebase covers the owner's laptop too. Trade-off: no push notifications, accepted.

**D2. Next.js server actions plus Postgres, no separate API.** All writes go through
one file (`src/app/actions.ts`), each action checks the session first. Fewer moving
parts than a REST API plus client state. Postgres is Neon in Singapore (`sin1`),
and Vercel functions run in the same region (cut a cross-region round trip on every action).

**D3. Correctness lives in the database, not the UI.**
- A partial unique index `orders_one_open_per_table` makes "one open order per table"
  impossible to break, even when two phones tap the same table at the same moment.
  `openTable` does `INSERT ... ON CONFLICT DO NOTHING` then reads the open order, so
  both phones land on the same order.
- Totals are never computed on the client. `recalcOrder` recomputes subtotal and
  total from `order_items` in one SQL statement after every change.
- Order lines copy the dish name and price at the time of order. Changing the menu
  price later does not change old bills or reports.
- `payOrder` updates `WHERE status = 'open'`, so a double tap cannot pay twice.
- `updateOrderInfo` writes only the fields that changed, so two staff editing the
  address and the ship fee at once do not overwrite each other.

**D4. Sync by polling, not websockets.** The home screen refreshes server data every
8 seconds while visible, and right away when the phone comes back to the screen.
With under 10 devices this is cheap and has no connection state to manage.
Trade-off: up to 8 s delay before another phone sees a new order; acceptable for a
small floor, revisit if staff complain.

**D5. Own auth, not a third-party provider.** Staff do not have email accounts to
sign in with. Owner creates usernames and passwords; passwords are bcrypt-hashed;
the session is a signed JWT in an httpOnly cookie (30 days, so staff do not log in
every shift). The first visitor to `/setup` becomes owner, then `/setup` is closed
for good. Disabling a staff member takes effect on their next request because the
session is checked against the `staff` table each time.

**D6. Money as integers (VND).** No decimals in VND, so all amounts are `INT`, no
floating point anywhere.

**D7. Vietnam dates in SQL.** Reports group by `(paid_at AT TIME ZONE 'UTC') + 7h`,
so an order paid at 23:30 counts for the right day no matter where the server runs.

**D8. Local dev with embedded Postgres (PGlite).** No Docker or DB server needed
to run the app; the same SQL runs on PGlite locally and Neon in production. The
schema is created at startup with `CREATE TABLE IF NOT EXISTS`.

## 4. Data model

```
staff(id, username, name, password_hash, role, active)
categories(id, name, sort, archived)
menu_items(id, category_id, name, price, available, archived, sort)
tables(id, name, sort, archived)
orders(id, type, table_id, customer_*, address, note, ship_fee, discount,
       status: open|paid|cancelled, subtotal, total, payment_method,
       created_by, paid_by, created_at, paid_at)
order_items(id, order_id, menu_item_id, name, price, qty, note)   -- name/price copied
settings(key, value)   -- shop name, bank account for VietQR
```

Nothing is hard-deleted once used: menu items, tables and staff are archived or
disabled, so old orders and reports stay intact.

## 5. Task plan (as built)

Each task was one reviewable change with a "done" check.

| # | Task | Done when |
|---|---|---|
| 1 | Schema + DB wrapper (Neon / PGlite) | App boots on an empty DB locally and on Neon |
| 2 | Setup, login, roles | First visitor becomes owner; staff cannot open `/manage` |
| 3 | Menu and tables management | Owner adds category, dish, table; sold-out dish hidden from picker |
| 4 | Order editor | Add, merge same dish + note, change qty, notes, discount, ship fee; total matches hand count |
| 5 | Payment | Cash change correct; VietQR shows exact total; paid order is read-only |
| 6 | History + reports | Day totals match the sum of paid orders for that day |
| 7 | Mobile pass + deploy | Every screen usable at 375 px wide; deployed to Vercel `sin1` |
| 8 | Visual redesign | Matches the brand tokens of the sister site |

## 6. Verification

**Manual run-through** at 375 px (phone) viewport, local and production:
setup, add menu, dine-in order, quantity changes, cash payment with change,
delivery with ship fee, transfer with VietQR, history, reports. All passed.

**Measured** (2026-11-29, from Vietnam, 6 requests to production `/login`):
time to first byte 0.27-0.32 s, median about 0.30 s.

**Code size:** about 2,200 lines of TypeScript, 4 runtime dependencies besides
Next/React (`pg`, `@electric-sql/pglite`, `bcryptjs`, `jose`).

**Automated tests** (`npm test`, 18 integration tests, about 8 s): every server
action runs against a real in-memory Postgres (PGlite), with only Next's cookies,
redirect and cache mocked. CI (GitHub Actions) runs typecheck, lint and tests on
every push. Covered:
- First visitor becomes owner, nobody else can; wrong password rejected.
- Disabled staff lose access on their next request; staff are blocked from owner actions.
- 5 parallel "open table" calls on the same table give one order (D3).
- Cannot move an order onto a busy table; moving frees the old table.
- Same dish + note merges, different note stays a separate line.
- Total = items + ship fee - discount, clamped at 0; negative input clamped.
- Menu price change leaves existing lines at the old price (D3).
- Two concurrent edits to different order fields both survive.
- Empty order cannot be paid; a double tap pays once; a paid order is read-only.
- Only the owner can cancel a paid order.
- Reports put 23:30 Vietnam time on the right day (D7).

**Do the tests catch real bugs?** Four bugs were planted one at a time and the suite
was run each time: removing the "order is open" guard, dropping the one-open-order
index, removing the zero clamp on totals, removing the owner check on cancel.
4 of 4 were caught (1 failing test each), and all 18 pass on the real code.

**Not yet verified:**
- The UI layer (forms, order editor) has no automated tests; checked by hand only.
- Behaviour on Neon under real network latency with several phones at once.

## 7. Open points

1. **UI tests.** Server actions are covered; add a few browser tests (Playwright) for
   the order editor and pay sheet on a phone-sized viewport.
2. **Audit trail.** Cancelled paid orders keep their row but not who cancelled them or why.
   Add `cancelled_by`, `cancelled_reason` before the owner relies on reports for staff trust.
3. **Polling cost.** Fine for one shop. If this becomes multi-shop, move to server-sent
   events or a Postgres `LISTEN/NOTIFY` channel.
4. **Session revocation.** A stolen cookie lasts 30 days unless the staff member is
   disabled. Acceptable for one shop's own phones; add a session table if needed.
5. **Day close.** An "end of day" summary to compare with the cash drawer. Small, but
   needs a decision on what happens to orders still open at close.
