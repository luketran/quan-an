import "server-only";

type Row = Record<string, unknown>;
type Runner = <T = Row>(text: string, params?: unknown[]) => Promise<T[]>;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS staff (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  sort INT NOT NULL DEFAULT 0,
  archived BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS menu_items (
  id SERIAL PRIMARY KEY,
  category_id INT REFERENCES categories(id),
  name TEXT NOT NULL,
  price INT NOT NULL DEFAULT 0,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort INT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tables (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  sort INT NOT NULL DEFAULT 0,
  archived BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  type TEXT NOT NULL,
  table_id INT REFERENCES tables(id),
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  ship_fee INT NOT NULL DEFAULT 0,
  discount INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  subtotal INT NOT NULL DEFAULT 0,
  total INT NOT NULL DEFAULT 0,
  payment_method TEXT,
  created_by INT REFERENCES staff(id),
  paid_by INT REFERENCES staff(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
CREATE INDEX IF NOT EXISTS orders_paid_at_idx ON orders(paid_at);
CREATE UNIQUE INDEX IF NOT EXISTS orders_one_open_per_table ON orders(table_id) WHERE status = 'open' AND table_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id INT REFERENCES menu_items(id),
  name TEXT NOT NULL,
  price INT NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
`;

const g = globalThis as unknown as { __qaRunner?: Promise<Runner> };

async function createRunner(): Promise<Runner> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 3 });
    await pool.query(SCHEMA);
    return async (text, params = []) => (await pool.query(text, params)).rows;
  }
  // Local dev without a DB server: embedded Postgres stored in .pglite/
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.PGLITE_DIR || "./.pglite");
  await db.exec(SCHEMA);
  return async (text, params = []) =>
    (await db.query(text, params)).rows as never;
}

function runner() {
  if (!g.__qaRunner) {
    g.__qaRunner = createRunner().catch((e) => {
      g.__qaRunner = undefined;
      throw e;
    });
  }
  return g.__qaRunner;
}

export async function q<T = Row>(text: string, params?: unknown[]): Promise<T[]> {
  const run = await runner();
  return run<T>(text, params);
}

export async function q1<T = Row>(text: string, params?: unknown[]): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}

/** Recompute an order's subtotal and total from its items. */
export async function recalcOrder(orderId: number) {
  await q(
    `UPDATE orders o SET
       subtotal = s.sub,
       total = GREATEST(s.sub + o.ship_fee - o.discount, 0)
     FROM (SELECT COALESCE(SUM(price * qty), 0)::int AS sub FROM order_items WHERE order_id = $1) s
     WHERE o.id = $1`,
    [orderId],
  );
}

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await q<{ key: string; value: string }>(`SELECT key, value FROM settings`);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** SQL expression: a timestamptz column as a Vietnam (UTC+7, no DST) calendar date. */
export const vnDate = (col: string) => `((${col} AT TIME ZONE 'UTC') + interval '7 hours')::date`;
