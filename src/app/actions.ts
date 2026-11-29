"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { q, q1, recalcOrder } from "@/lib/db";
import { createSession, destroySession, requireOwner, requireUser } from "@/lib/auth";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (v: unknown) => {
  const n = Math.round(Number(String(v ?? "").replace(/[^\d-]/g, "")));
  return Number.isFinite(n) ? n : 0;
};

/* ---------------- Auth ---------------- */

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const username = str(f, "username").toLowerCase();
  const password = String(f.get("password") ?? "");
  const user = await q1<{ id: number; password_hash: string }>(
    `SELECT id, password_hash FROM staff WHERE username = $1 AND active`,
    [username],
  );
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return { error: "Sai tên đăng nhập hoặc mật khẩu" };
  }
  await createSession(user.id);
  redirect("/");
}

export async function setupOwner(_: FormState, f: FormData): Promise<FormState> {
  const count = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM staff`);
  if (count && count.n > 0) return { error: "Quán đã được thiết lập. Hãy đăng nhập." };
  const name = str(f, "name");
  const username = str(f, "username").toLowerCase();
  const password = String(f.get("password") ?? "");
  const shop = str(f, "shop_name");
  if (!name || !/^[a-z0-9._-]{3,}$/.test(username)) return { error: "Tên đăng nhập tối thiểu 3 ký tự, chỉ chữ thường không dấu, số" };
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự" };
  const hash = await bcrypt.hash(password, 10);
  const u = await q1<{ id: number }>(
    `INSERT INTO staff (username, name, password_hash, role) VALUES ($1, $2, $3, 'owner') RETURNING id`,
    [username, name, hash],
  );
  if (shop) await q(`INSERT INTO settings (key, value) VALUES ('shop_name', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [shop]);
  // Starter data so the app is usable right away.
  await q(`INSERT INTO tables (name, sort) SELECT 'Bàn ' || g, g FROM generate_series(1, 6) g`);
  await createSession(u!.id);
  redirect("/manage/menu");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

/* ---------------- Orders ---------------- */

async function openOrder(orderId: number) {
  const o = await q1<{ id: number; status: string; type: string }>(
    `SELECT id, status, type FROM orders WHERE id = $1`,
    [orderId],
  );
  if (!o) throw new Error("Không tìm thấy đơn");
  if (o.status !== "open") throw new Error("Đơn đã đóng, không sửa được");
  return o;
}

function touch(orderId?: number) {
  revalidatePath("/");
  if (orderId) revalidatePath(`/order/${orderId}`);
}

export async function openTable(tableId: number) {
  const user = await requireUser();
  await q(
    `INSERT INTO orders (type, table_id, created_by) VALUES ('dine_in', $1, $2) ON CONFLICT DO NOTHING`,
    [tableId, user.id],
  );
  const o = await q1<{ id: number }>(
    `SELECT id FROM orders WHERE table_id = $1 AND status = 'open'`,
    [tableId],
  );
  touch();
  redirect(`/order/${o!.id}`);
}

/** New takeaway order. (Delivery was dropped from the app; old delivery orders still display.) */
export async function newOrder(type: "takeaway" = "takeaway") {
  const user = await requireUser();
  if (type !== "takeaway") throw new Error("Chỉ còn đơn mang về");
  const o = await q1<{ id: number }>(
    `INSERT INTO orders (type, created_by) VALUES ('takeaway', $1) RETURNING id`,
    [user.id],
  );
  touch();
  redirect(`/order/${o!.id}`);
}

type CartLine = { menuItemId: number; qty: number; note?: string };
export type OrderTarget = { tableId: number } | { orderId: number } | { takeaway: true };

/**
 * Add dishes from the floor-plan drawer. The order is created only now, with its first
 * dishes, so tapping a table and backing out never leaves an empty order behind.
 * Returns the order id.
 */
export async function orderItems(target: OrderTarget, items: CartLine[]): Promise<number> {
  const user = await requireUser();
  if (!items.some((i) => i.qty > 0)) throw new Error("Chưa chọn món");
  let orderId: number;
  if ("orderId" in target) {
    orderId = target.orderId;
  } else if ("tableId" in target) {
    const t = await q1(`SELECT id FROM tables WHERE id = $1 AND NOT archived`, [target.tableId]);
    if (!t) throw new Error("Không tìm thấy bàn");
    await q(
      `INSERT INTO orders (type, table_id, created_by) VALUES ('dine_in', $1, $2) ON CONFLICT DO NOTHING`,
      [target.tableId, user.id],
    );
    const o = await q1<{ id: number }>(`SELECT id FROM orders WHERE table_id = $1 AND status = 'open'`, [target.tableId]);
    orderId = o!.id;
  } else {
    const o = await q1<{ id: number }>(
      `INSERT INTO orders (type, created_by) VALUES ('takeaway', $1) RETURNING id`,
      [user.id],
    );
    orderId = o!.id;
  }
  await addItems(orderId, items);
  return orderId;
}

export async function addItems(orderId: number, items: { menuItemId: number; qty: number; note?: string }[]) {
  await requireUser();
  await openOrder(orderId);
  for (const it of items) {
    if (it.qty <= 0) continue;
    const m = await q1<{ name: string; price: number }>(
      `SELECT name, price FROM menu_items WHERE id = $1 AND NOT archived`,
      [it.menuItemId],
    );
    if (!m) continue;
    const note = (it.note ?? "").trim();
    // Merge into an existing line with the same dish and note.
    const existing = await q1<{ id: number }>(
      `SELECT id FROM order_items WHERE order_id = $1 AND menu_item_id = $2 AND note = $3 AND price = $4`,
      [orderId, it.menuItemId, note, m.price],
    );
    if (existing) {
      await q(`UPDATE order_items SET qty = qty + $2 WHERE id = $1`, [existing.id, it.qty]);
    } else {
      await q(
        `INSERT INTO order_items (order_id, menu_item_id, name, price, qty, note) VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, it.menuItemId, m.name, m.price, it.qty, note],
      );
    }
  }
  await recalcOrder(orderId);
  touch(orderId);
}

export async function changeQty(itemId: number, delta: number) {
  await requireUser();
  const it = await q1<{ order_id: number; qty: number }>(`SELECT order_id, qty FROM order_items WHERE id = $1`, [itemId]);
  if (!it) return;
  await openOrder(it.order_id);
  if (it.qty + delta <= 0) await q(`DELETE FROM order_items WHERE id = $1`, [itemId]);
  else await q(`UPDATE order_items SET qty = qty + $2 WHERE id = $1`, [itemId, delta]);
  await recalcOrder(it.order_id);
  touch(it.order_id);
}

export async function setItemNote(itemId: number, note: string) {
  await requireUser();
  const it = await q1<{ order_id: number }>(`SELECT order_id FROM order_items WHERE id = $1`, [itemId]);
  if (!it) return;
  await openOrder(it.order_id);
  await q(`UPDATE order_items SET note = $2 WHERE id = $1`, [itemId, note.trim()]);
  touch(it.order_id);
}

type OrderInfo = { customer_name: string; customer_phone: string; address: string; note: string; ship_fee: number; discount: number };

/** Update only the fields given, so two edits made close together do not overwrite each other. */
export async function updateOrderInfo(orderId: number, info: Partial<OrderInfo>) {
  await requireUser();
  await openOrder(orderId);
  const sets: string[] = [];
  const vals: unknown[] = [orderId];
  for (const k of ["customer_name", "customer_phone", "address", "note"] as const) {
    if (info[k] !== undefined) {
      vals.push(String(info[k]).trim());
      sets.push(`${k} = $${vals.length}`);
    }
  }
  for (const k of ["ship_fee", "discount"] as const) {
    if (info[k] !== undefined) {
      vals.push(Math.max(0, int(info[k])));
      sets.push(`${k} = $${vals.length}`);
    }
  }
  if (!sets.length) return;
  await q(`UPDATE orders SET ${sets.join(", ")} WHERE id = $1`, vals);
  await recalcOrder(orderId);
  touch(orderId);
}

export async function moveTable(orderId: number, tableId: number) {
  await requireUser();
  const o = await openOrder(orderId);
  if (o.type !== "dine_in") throw new Error("Chỉ chuyển bàn cho đơn tại bàn");
  const busy = await q1(`SELECT id FROM orders WHERE table_id = $1 AND status = 'open'`, [tableId]);
  if (busy) throw new Error("Bàn đó đang có khách");
  await q(`UPDATE orders SET table_id = $2 WHERE id = $1`, [orderId, tableId]);
  touch(orderId);
}

export async function cancelOrder(orderId: number) {
  const user = await requireUser();
  const o = await q1<{ status: string; n: number }>(
    `SELECT status, (SELECT count(*)::int FROM order_items WHERE order_id = $1) AS n FROM orders WHERE id = $1`,
    [orderId],
  );
  if (!o) redirect("/");
  if (o.status === "paid" && user.role !== "owner") throw new Error("Chỉ chủ quán được hủy đơn đã thanh toán");
  if (o.status === "open" && o.n === 0) {
    await q(`DELETE FROM orders WHERE id = $1`, [orderId]);
  } else {
    await q(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [orderId]);
  }
  touch(orderId);
  revalidatePath("/history");
  revalidatePath("/reports");
  redirect("/");
}

export async function payOrder(orderId: number, method: "cash" | "transfer") {
  const user = await requireUser();
  await openOrder(orderId);
  await recalcOrder(orderId);
  const n = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM order_items WHERE order_id = $1`, [orderId]);
  if (!n || n.n === 0) throw new Error("Đơn chưa có món");
  await q(
    `UPDATE orders SET status = 'paid', payment_method = $2, paid_by = $3, paid_at = now() WHERE id = $1 AND status = 'open'`,
    [orderId, method === "transfer" ? "transfer" : "cash", user.id],
  );
  touch(orderId);
  revalidatePath("/history");
  revalidatePath("/reports");
  redirect("/");
}

/* ---------------- Manage: menu ---------------- */

export async function saveCategory(id: number | null, name: string) {
  await requireOwner();
  name = name.trim();
  if (!name) throw new Error("Nhập tên nhóm");
  if (id) await q(`UPDATE categories SET name = $2 WHERE id = $1`, [id, name]);
  else await q(`INSERT INTO categories (name, sort) VALUES ($1, (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`, [name]);
  revalidatePath("/manage/menu");
}

export async function deleteCategory(id: number) {
  await requireOwner();
  await q(`UPDATE categories SET archived = TRUE WHERE id = $1`, [id]);
  await q(`UPDATE menu_items SET category_id = NULL WHERE category_id = $1`, [id]);
  revalidatePath("/manage/menu");
}

export async function saveMenuItem(
  id: number | null,
  data: { name: string; price: number; category_id: number | null },
) {
  await requireOwner();
  const name = data.name.trim();
  const price = Math.max(0, int(data.price));
  if (!name) throw new Error("Nhập tên món");
  if (id) {
    await q(`UPDATE menu_items SET name = $2, price = $3, category_id = $4 WHERE id = $1`, [id, name, price, data.category_id]);
  } else {
    await q(
      `INSERT INTO menu_items (name, price, category_id, sort) VALUES ($1, $2, $3, (SELECT COALESCE(MAX(sort), 0) + 1 FROM menu_items))`,
      [name, price, data.category_id],
    );
  }
  revalidatePath("/manage/menu");
}

export async function toggleAvailable(id: number) {
  await requireUser();
  await q(`UPDATE menu_items SET available = NOT available WHERE id = $1`, [id]);
  revalidatePath("/manage/menu");
}

export async function deleteMenuItem(id: number) {
  await requireOwner();
  await q(`UPDATE menu_items SET archived = TRUE WHERE id = $1`, [id]);
  revalidatePath("/manage/menu");
}

/* ---------------- Manage: tables ---------------- */

export async function saveTable(id: number | null, name: string) {
  await requireUser();
  name = name.trim();
  if (!name) throw new Error("Nhập tên bàn");
  if (id) await q(`UPDATE tables SET name = $2 WHERE id = $1`, [id, name]);
  else await q(`INSERT INTO tables (name, sort) VALUES ($1, (SELECT COALESCE(MAX(sort), 0) + 1 FROM tables))`, [name]);
  revalidatePath("/");
  revalidatePath("/manage/tables");
}

export async function deleteTable(id: number) {
  await requireUser();
  const busy = await q1(`SELECT id FROM orders WHERE table_id = $1 AND status = 'open'`, [id]);
  if (busy) throw new Error("Bàn đang có khách, không xóa được");
  await q(`UPDATE tables SET archived = TRUE WHERE id = $1`, [id]);
  revalidatePath("/");
  revalidatePath("/manage/tables");
}

/* ---------------- Manage: staff ---------------- */

export async function addStaff(_: FormState, f: FormData): Promise<FormState> {
  await requireOwner();
  const name = str(f, "name");
  const username = str(f, "username").toLowerCase();
  const password = String(f.get("password") ?? "");
  const role = str(f, "role") === "owner" ? "owner" : "staff";
  if (!name) return { error: "Nhập tên nhân viên" };
  if (!/^[a-z0-9._-]{3,}$/.test(username)) return { error: "Tên đăng nhập tối thiểu 3 ký tự, chỉ chữ thường không dấu, số" };
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự" };
  const exists = await q1(`SELECT id FROM staff WHERE username = $1`, [username]);
  if (exists) return { error: "Tên đăng nhập đã có người dùng" };
  await q(`INSERT INTO staff (username, name, password_hash, role) VALUES ($1, $2, $3, $4)`, [
    username,
    name,
    await bcrypt.hash(password, 10),
    role,
  ]);
  revalidatePath("/manage/staff");
  return { ok: `Đã thêm ${name}` };
}

export async function resetPassword(id: number, password: string) {
  await requireOwner();
  if (password.length < 6) throw new Error("Mật khẩu tối thiểu 6 ký tự");
  await q(`UPDATE staff SET password_hash = $2 WHERE id = $1`, [id, await bcrypt.hash(password, 10)]);
}

export async function setStaffActive(id: number, active: boolean) {
  const me = await requireOwner();
  if (id === me.id) throw new Error("Không thể khóa chính mình");
  await q(`UPDATE staff SET active = $2 WHERE id = $1`, [id, active]);
  revalidatePath("/manage/staff");
}

/* ---------------- Manage: settings ---------------- */

export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  await requireOwner();
  for (const key of ["shop_name", "bank_bin", "bank_account", "bank_account_name"]) {
    let value = str(f, key);
    if (key === "bank_account") value = value.replace(/\s/g, "");
    if (key === "bank_account_name") value = value.toUpperCase();
    await q(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, value]);
  }
  revalidatePath("/", "layout");
  return { ok: "Đã lưu" };
}
