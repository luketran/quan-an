import { jar } from "./setup";
import { q, q1 } from "@/lib/db";
import { login, setupOwner } from "@/app/actions";

/** Run a server action that ends in redirect(); return the redirect target. */
export async function redirectOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const to = (e as { redirectTo?: string }).redirectTo;
    if (to) return to;
    throw e;
  }
  throw new Error("expected a redirect");
}

export function form(data: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
}

export async function resetDb() {
  await q(`SELECT 1`); // make sure the schema exists
  await q(`TRUNCATE order_items, orders, menu_items, categories, tables, staff, settings RESTART IDENTITY CASCADE`);
  jar.clear();
}

/** A "phone": a saved session cookie we can switch to. */
export type Phone = Map<string, string>;
export function usePhone(p: Phone) {
  jar.clear();
  for (const [k, v] of p) jar.set(k, v);
}
function snapshot(): Phone {
  return new Map(jar);
}

export async function asOwner(): Promise<Phone> {
  jar.clear();
  await redirectOf(setupOwner(undefined, form({ name: "Chủ", username: "owner", password: "secret1", shop_name: "Quán Test" })));
  return snapshot();
}

export async function asStaff(username = "staff1"): Promise<Phone> {
  const { addStaff } = await import("@/app/actions");
  await addStaff(undefined, form({ name: "NV", username, password: "secret1", role: "staff" }));
  jar.clear();
  await redirectOf(login(undefined, form({ username, password: "secret1" })));
  return snapshot();
}

export async function dish(name: string, price: number) {
  const r = await q1<{ id: number }>(`INSERT INTO menu_items (name, price) VALUES ($1, $2) RETURNING id`, [name, price]);
  return r!.id;
}

export const order = (id: number) =>
  q1<{ status: string; subtotal: number; total: number; table_id: number | null; paid_at: Date | null; customer_name: string; ship_fee: number; address: string }>(
    `SELECT * FROM orders WHERE id = $1`,
    [id],
  );
export const lines = (id: number) =>
  q<{ id: number; name: string; price: number; qty: number; note: string }>(
    `SELECT id, name, price, qty, note FROM order_items WHERE order_id = $1 ORDER BY id`,
    [id],
  );
export const orderIdFrom = (url: string) => Number(url.split("/").pop());
