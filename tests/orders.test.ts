import { beforeEach, describe, expect, it } from "vitest";
import { q, q1, vnDate } from "@/lib/db";
import {
  addItems, cancelOrder, changeQty, login, moveTable, newOrder, openTable, orderItems, payOrder,
  saveMenuItem, setStaffActive, setupOwner, updateOrderInfo,
} from "@/app/actions";
import { getUser } from "@/lib/auth";
import {
  asOwner, asStaff, dish, form, lines, order, orderIdFrom, redirectOf, resetDb, usePhone, type Phone,
} from "./helpers";

let owner: Phone;
let tableA: number;
let tableB: number;

beforeEach(async () => {
  await resetDb();
  owner = await asOwner(); // setup also creates "Bàn 1".."Bàn 6"
  const t = await q<{ id: number }>(`SELECT id FROM tables ORDER BY id LIMIT 2`);
  [tableA, tableB] = [t[0].id, t[1].id];
});

describe("setup and auth", () => {
  it("only the first visitor can become owner", async () => {
    const res = await setupOwner(undefined, form({ name: "X", username: "intruder", password: "secret1" }));
    expect(res?.error).toBeTruthy();
    const n = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM staff WHERE role = 'owner'`);
    expect(n!.n).toBe(1);
  });

  it("rejects a wrong password", async () => {
    const res = await login(undefined, form({ username: "owner", password: "wrong!!" }));
    expect(res?.error).toBeTruthy();
  });

  it("a disabled staff member is logged out on the next request", async () => {
    const staff = await asStaff();
    usePhone(staff);
    expect(await getUser()).not.toBeNull();
    usePhone(owner);
    const s = await q1<{ id: number }>(`SELECT id FROM staff WHERE username = 'staff1'`);
    await setStaffActive(s!.id, false);
    usePhone(staff);
    expect(await getUser()).toBeNull();
  });

  it("staff cannot use owner-only actions", async () => {
    usePhone(await asStaff());
    expect(await redirectOf(saveMenuItem(null, { name: "Phở", price: 50000, category_id: null }))).toBe("/");
    const n = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM menu_items`);
    expect(n!.n).toBe(0);
  });

  it("actions without a session go to /login", async () => {
    usePhone(new Map());
    expect(await redirectOf(newOrder("takeaway"))).toBe("/login");
  });

  describe("with AUTH_DISABLED=1", () => {
    beforeEach(() => {
      process.env.AUTH_DISABLED = "1";
      return () => void delete process.env.AUTH_DISABLED;
    });

    it("a phone with no session acts as the owner", async () => {
      usePhone(new Map());
      expect((await getUser())?.role).toBe("owner");
      const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
      expect((await order(id))!.status).toBe("open");
    });

    it("a staff member who did log in keeps their own account", async () => {
      usePhone(await asStaff());
      expect((await getUser())?.username).toBe("staff1");
    });
  });
});

describe("tables", () => {
  it("two phones opening the same table at once land on one order", async () => {
    const staff = await asStaff();
    usePhone(owner);
    // Same cookie jar is shared, so run both as the same user but in parallel.
    const urls = await Promise.all(
      Array.from({ length: 5 }, () => redirectOf(openTable(tableA))),
    );
    expect(new Set(urls).size).toBe(1);
    usePhone(staff);
    expect(await redirectOf(openTable(tableA))).toBe(urls[0]);
    const open = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM orders WHERE table_id = $1 AND status = 'open'`, [tableA]);
    expect(open!.n).toBe(1);
  });

  it("cannot move an order onto a table that has guests", async () => {
    usePhone(owner);
    const a = orderIdFrom(await redirectOf(openTable(tableA)));
    await redirectOf(openTable(tableB));
    await expect(moveTable(a, tableB)).rejects.toThrow();
    expect((await order(a))!.table_id).toBe(tableA);
  });

  it("moving to a free table frees the old one", async () => {
    usePhone(owner);
    const a = orderIdFrom(await redirectOf(openTable(tableA)));
    await moveTable(a, tableB);
    expect((await order(a))!.table_id).toBe(tableB);
    const again = orderIdFrom(await redirectOf(openTable(tableA)));
    expect(again).not.toBe(a);
  });
});

describe("floor plan drawer (orderItems)", () => {
  const openCount = async () => (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM orders WHERE status = 'open'`))!.n;

  it("the first dishes for a table create its order; later ones go to the same order", async () => {
    usePhone(owner);
    const com = await dish("Cơm gà", 35000);
    const tra = await dish("Trà đá", 5000);
    const id = await orderItems({ tableId: tableA }, [{ menuItemId: com, qty: 2 }]);
    expect((await order(id))!.table_id).toBe(tableA);
    // Another phone adds to the same table without knowing the order id.
    expect(await orderItems({ tableId: tableA }, [{ menuItemId: tra, qty: 1 }])).toBe(id);
    expect(await orderItems({ orderId: id }, [{ menuItemId: com, qty: 1 }])).toBe(id);
    expect((await lines(id)).map((l) => [l.name, l.qty])).toEqual([["Cơm gà", 3], ["Trà đá", 1]]);
    expect((await order(id))!.total).toBe(110000);
  });

  it("an empty cart creates no order", async () => {
    usePhone(owner);
    const com = await dish("Cơm gà", 35000);
    await expect(orderItems({ tableId: tableA }, [])).rejects.toThrow();
    await expect(orderItems({ takeaway: true }, [{ menuItemId: com, qty: 0 }])).rejects.toThrow();
    expect(await openCount()).toBe(0);
  });

  it("each new takeaway is its own order", async () => {
    usePhone(owner);
    const com = await dish("Cơm gà", 35000);
    const a = await orderItems({ takeaway: true }, [{ menuItemId: com, qty: 1 }]);
    const b = await orderItems({ takeaway: true }, [{ menuItemId: com, qty: 1 }]);
    expect(a).not.toBe(b);
    const o = await q1<{ type: string; table_id: number | null }>(`SELECT type, table_id FROM orders WHERE id = $1`, [a]);
    expect(o).toEqual({ type: "takeaway", table_id: null });
  });

  it("delivery orders can no longer be created", async () => {
    usePhone(owner);
    await expect(newOrder("delivery" as "takeaway")).rejects.toThrow();
  });

  it("needs a session like every other action", async () => {
    usePhone(new Map());
    const com = await dish("Cơm gà", 35000);
    expect(await redirectOf(orderItems({ tableId: tableA }, [{ menuItemId: com, qty: 1 }]))).toBe("/login");
  });
});

describe("order lines and totals", () => {
  it("merges the same dish and note, keeps different notes apart", async () => {
    usePhone(owner);
    const pho = await dish("Phở bò", 50000);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(id, [{ menuItemId: pho, qty: 1 }]);
    await addItems(id, [{ menuItemId: pho, qty: 2 }]);
    await addItems(id, [{ menuItemId: pho, qty: 1, note: "ít cay" }]);
    const l = await lines(id);
    expect(l.map((x) => [x.qty, x.note])).toEqual([[3, ""], [1, "ít cay"]]);
    expect((await order(id))!.total).toBe(200000);
  });

  it("total = items + ship fee - discount, never below zero", async () => {
    usePhone(owner);
    const com = await dish("Cơm gà", 35000);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(id, [{ menuItemId: com, qty: 2 }]);
    await updateOrderInfo(id, { ship_fee: 15000, discount: 5000 });
    let o = await order(id);
    expect([o!.subtotal, o!.total]).toEqual([70000, 80000]);
    await updateOrderInfo(id, { discount: 999999 });
    expect((await order(id))!.total).toBe(0);
    await updateOrderInfo(id, { discount: -50000 }); // negative input is clamped
    o = await order(id);
    expect(o!.total).toBe(85000);
  });

  it("qty to zero removes the line and the total follows", async () => {
    usePhone(owner);
    const tra = await dish("Trà đá", 5000);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(id, [{ menuItemId: tra, qty: 1 }]);
    const [line] = await lines(id);
    await changeQty(line.id, -1);
    expect(await lines(id)).toHaveLength(0);
    expect((await order(id))!.total).toBe(0);
  });

  it("changing the menu price does not change an existing order", async () => {
    usePhone(owner);
    const pho = await dish("Phở bò", 50000);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(id, [{ menuItemId: pho, qty: 1 }]);
    await saveMenuItem(pho, { name: "Phở bò", price: 60000, category_id: null });
    expect((await lines(id))[0].price).toBe(50000);
    await addItems(id, [{ menuItemId: pho, qty: 1 }]); // new price -> separate line
    expect((await lines(id)).map((l) => l.price)).toEqual([50000, 60000]);
    expect((await order(id))!.total).toBe(110000);
  });

  it("two edits to different fields at once both survive", async () => {
    usePhone(owner);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await Promise.all([
      updateOrderInfo(id, { customer_name: "Chị Hoa" }),
      updateOrderInfo(id, { ship_fee: 20000 }),
    ]);
    const o = await order(id);
    expect([o!.customer_name, o!.ship_fee]).toEqual(["Chị Hoa", 20000]);
  });
});

describe("payment", () => {
  it("an empty order cannot be paid", async () => {
    usePhone(owner);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await expect(payOrder(id, "cash")).rejects.toThrow();
    expect((await order(id))!.status).toBe("open");
  });

  it("a double tap pays once, and a paid order is read-only", async () => {
    usePhone(owner);
    const pho = await dish("Phở bò", 50000);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(id, [{ menuItemId: pho, qty: 1 }]);
    const results = await Promise.allSettled([payOrder(id, "cash"), payOrder(id, "transfer")]);
    // Every call either redirected home or was refused because the order closed.
    for (const r of results) expect(r.status).toBe("rejected");
    const o = await q1<{ status: string; payment_method: string; paid_at: Date }>(
      `SELECT status, payment_method, paid_at FROM orders WHERE id = $1`, [id]);
    expect(o!.status).toBe("paid");
    const paidAt = o!.paid_at.getTime();
    await expect(payOrder(id, "transfer")).rejects.toThrow(/đóng/);
    await expect(addItems(id, [{ menuItemId: pho, qty: 1 }])).rejects.toThrow(/đóng/);
    const after = await q1<{ payment_method: string; paid_at: Date; total: number }>(
      `SELECT payment_method, paid_at, total FROM orders WHERE id = $1`, [id]);
    expect(after!.payment_method).toBe(o!.payment_method);
    expect(after!.paid_at.getTime()).toBe(paidAt);
    expect(after!.total).toBe(50000);
  });

  it("only the owner can cancel a paid order", async () => {
    usePhone(owner);
    const pho = await dish("Phở bò", 50000);
    const staff = await asStaff();
    usePhone(owner);
    const id = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(id, [{ menuItemId: pho, qty: 1 }]);
    await redirectOf(payOrder(id, "cash"));
    usePhone(staff);
    await expect(cancelOrder(id)).rejects.toThrow(/chủ quán/);
    expect((await order(id))!.status).toBe("paid");
    usePhone(owner);
    await redirectOf(cancelOrder(id));
    expect((await order(id))!.status).toBe("cancelled");
  });

  it("cancelling an empty open order deletes it, a non-empty one is kept as cancelled", async () => {
    usePhone(owner);
    const pho = await dish("Phở bò", 50000);
    const empty = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await redirectOf(cancelOrder(empty));
    expect(await order(empty)).toBeUndefined();
    const full = orderIdFrom(await redirectOf(newOrder("takeaway")));
    await addItems(full, [{ menuItemId: pho, qty: 1 }]);
    await redirectOf(cancelOrder(full));
    expect((await order(full))!.status).toBe("cancelled");
  });
});

describe("reports", () => {
  it("groups by Vietnam calendar day (UTC+7)", async () => {
    const rows = await q<{ d: string }>(
      `SELECT ${vnDate("t")}::text AS d FROM (VALUES
         ('2026-11-28T16:30:00Z'::timestamptz),  -- 23:30 on the 28th in Vietnam
         ('2026-11-28T17:30:00Z'::timestamptz)   -- 00:30 on the 29th in Vietnam
       ) v(t)`,
    );
    expect(rows.map((r) => r.d)).toEqual(["2026-11-28", "2026-11-29"]);
  });
});
