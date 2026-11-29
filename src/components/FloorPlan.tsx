"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { cancelOrder, changeQty, orderItems, setItemNote, type OrderTarget } from "@/app/actions";
import { elapsed, fmt, vnTime, type OrderType } from "@/lib/format";
import { AddTableTile } from "./AddTableTile";
import { fail, MenuPicker, PaySheet, QtyButton, type MenuData } from "./OrderEditor";

export type FloorTable = { id: number; name: string };
export type FloorItem = { id: number; name: string; price: number; qty: number; note: string };
export type FloorOrder = {
  id: number;
  type: OrderType;
  table_id: number | null;
  table_name: string | null;
  total: number;
  discount: number;
  ship_fee: number;
  customer_name: string;
  created_at: string;
  items: FloorItem[];
};

type Selection = { kind: "table"; id: number } | { kind: "order"; id: number } | { kind: "new" };

const count = (items: FloorItem[]) => items.reduce((s, i) => s + i.qty, 0);

export function FloorPlan({
  header,
  logout,
  tables,
  orders,
  menu,
  settings,
}: {
  header: React.ReactNode;
  logout?: React.ReactNode;
  tables: FloorTable[];
  orders: FloorOrder[];
  menu: MenuData;
  settings: Record<string, string>;
}) {
  const [sel, setSel] = useState<Selection | null>(null);
  const byTable = new Map(orders.filter((o) => o.table_id).map((o) => [o.table_id!, o]));
  const takeaways = orders.filter((o) => !o.table_id);

  const current =
    sel?.kind === "table" ? byTable.get(sel.id) : sel?.kind === "order" ? orders.find((o) => o.id === sel.id) : undefined;
  const table = sel?.kind === "table" ? tables.find((t) => t.id === sel.id) : undefined;
  // A takeaway order that was paid or cancelled (here or on another phone) closes its drawer.
  const showDrawer = sel && !(sel.kind === "order" && !current) && !(sel.kind === "table" && !table);

  return (
    <>
      <header className="-mx-4 -mt-4 mb-4 flex items-start justify-between gap-3 border-b border-line px-4 pb-4 pt-5">
        <div className="min-w-0">{header}</div>
        <div className="flex shrink-0 items-center gap-2">
          <button className="btn-primary h-11 px-3.5 text-sm font-bold" onClick={() => setSel({ kind: "new" })}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Mang về
          </button>
          {logout}
        </div>
      </header>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="label text-mute">Sơ đồ bàn</h2>
          <span className="flex gap-3 text-xs text-mute">
            <span className="text-green">● Có khách</span>
            <span>○ Trống</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tables.map((t) => (
            <TableCard key={t.id} name={t.name} order={byTable.get(t.id)} onOpen={() => setSel({ kind: "table", id: t.id })} />
          ))}
          <AddTableTile nextName={`Bàn ${tables.length + 1}`} className="h-[148px]" />
        </div>
      </section>

      <section className="mt-7">
        <h2 className="label mb-3 text-mute">Mang về đang chờ{takeaways.length > 0 && ` · ${takeaways.length} đơn`}</h2>
        {takeaways.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong p-4 text-center text-sm text-mute">
            Chưa có đơn. Bấm “Mang về” ở trên để tạo.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {takeaways.map((o) => (
              <TableCard
                key={o.id}
                name={`#${o.id}`}
                sub={[o.type === "delivery" ? "Giao hàng" : "Mang về", o.customer_name].filter(Boolean).join(" · ")}
                order={o}
                onOpen={() => setSel({ kind: "order", id: o.id })}
              />
            ))}
          </div>
        )}
      </section>

      {showDrawer && (
        <OrderDrawer
          key={sel.kind === "new" ? "new" : `${sel.kind}-${sel.id}`}
          title={table?.name ?? (current ? `Mang về #${current.id}` : "Đơn mang về mới")}
          target={current ? { orderId: current.id } : table ? { tableId: table.id } : { takeaway: true }}
          order={current}
          menu={menu}
          settings={settings}
          onCreated={(id) => sel.kind === "new" && setSel({ kind: "order", id })}
          onClose={() => setSel(null)}
        />
      )}
    </>
  );
}

function TableCard({ name, sub, order, onOpen }: { name: string; sub?: string; order?: FloorOrder; onOpen: () => void }) {
  if (!order) {
    return (
      <button
        onClick={onOpen}
        className="flex h-[148px] flex-col justify-between rounded-xl border border-line bg-panel p-3.5 text-left active:bg-white/5"
      >
        <span className="display text-[30px] font-black uppercase">{name}</span>
        <span className="flex items-center justify-between">
          <span className="label font-medium text-mute">Trống</span>
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full border border-line-strong text-mute">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
        </span>
      </button>
    );
  }
  const n = count(order.items);
  const preview = order.items.slice(0, 2);
  const more = order.items.length - preview.length;
  return (
    <button
      onClick={onOpen}
      className="flex h-[148px] flex-col rounded-xl border border-green bg-gradient-to-b from-green/20 to-green/5 p-3.5 text-left shadow-[0_0_24px_-8px_rgba(37,196,102,0.65)] active:brightness-110"
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="display block truncate text-[30px] font-black uppercase">{name}</span>
          {sub && <span className="block truncate text-xs text-green-soft">{sub}</span>}
        </span>
        <span suppressHydrationWarning className="shrink-0 rounded bg-night/60 px-1.5 py-0.5 font-mono text-[11px] text-green-soft">
          {elapsed(order.created_at)}
        </span>
      </span>
      <span className="mt-1 min-h-0 flex-1 overflow-hidden text-xs leading-5 text-ink/75">
        {n === 0 ? (
          "Chưa gọi món"
        ) : (
          <>
            {preview.map((i) => (
              <span key={i.id} className="block truncate">
                {i.qty}× {i.name}
              </span>
            ))}
            {more > 0 && <span className="block text-mute">+{more} món khác</span>}
          </>
        )}
      </span>
      <span className="flex w-full items-baseline justify-between">
        <span className="display text-[26px] font-black">{fmt(order.total)}</span>
        <span className="font-mono text-[11px] uppercase text-green-soft">{n} món</span>
      </span>
    </button>
  );
}

function OrderDrawer({
  title,
  target,
  order,
  menu,
  settings,
  onCreated,
  onClose,
}: {
  title: string;
  target: OrderTarget;
  order?: FloorOrder;
  menu: MenuData;
  settings: Record<string, string>;
  onCreated: (orderId: number) => void;
  onClose: () => void;
}) {
  const items = order?.items ?? [];
  const [pending, start] = useTransition();
  const [optItems, applyQty] = useOptimistic(items, (cur: FloorItem[], a: { id: number; delta: number }) =>
    cur.map((it) => (it.id === a.id ? { ...it, qty: it.qty + a.delta } : it)).filter((it) => it.qty > 0),
  );
  const [picker, setPicker] = useState(!order && "takeaway" in target);
  const [paying, setPaying] = useState(false);

  const subtotal = optItems.reduce((s, it) => s + it.price * it.qty, 0);
  const total = order ? Math.max(0, subtotal + order.ship_fee - order.discount) : 0;
  const n = count(optItems);

  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      try {
        await fn();
      } catch (e) {
        fail(e);
      }
    });
  const bump = (it: FloorItem, delta: number) => {
    if (delta < 0 && it.qty === 1 && !confirm(`Bỏ ${it.name}?`)) return;
    start(async () => {
      applyQty({ id: it.id, delta });
      try {
        await changeQty(it.id, delta);
      } catch (e) {
        fail(e);
      }
    });
  };

  // Paid (or cancelled elsewhere) while the pay sheet was open: back to the floor plan.
  const gone = paying && !order;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  if (gone) return null;
  if (paying && order) {
    return (
      <PaySheet
        order={{ id: order.id, type: order.type, table_name: order.table_name }}
        total={total}
        settings={settings}
        onClose={() => setPaying(false)}
      />
    );
  }
  if (picker) {
    return (
      <MenuPicker
        menu={menu}
        onClose={() => (order || !("takeaway" in target) ? setPicker(false) : onClose())}
        onAdd={(cart) => {
          setPicker(false);
          run(async () => onCreated(await orderItems(target, cart)));
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/70" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="mx-auto flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-t-[14px] border-t border-green bg-panel shadow-[0_-20px_60px_-20px_rgba(37,196,102,0.35)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
        <header className="flex items-start justify-between gap-2 px-5 pb-3 pt-3">
          <div className="min-w-0">
            <p className="label text-green">
              {order ? `${order.table_id ? "Tại bàn" : "Mang về"} · từ ${vnTime(order.created_at)} · ${elapsed(order.created_at)}` : "Bàn trống"}
            </p>
            <h2 className="display truncate text-[40px] font-black uppercase">{title}</h2>
          </div>
          <button onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center text-mute" aria-label="Đóng">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className={`min-h-0 flex-1 overflow-y-auto px-5 ${pending ? "opacity-80" : ""}`}>
          {optItems.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-8 text-center">
              <p className="text-mute">{order ? "Đơn chưa có món nào" : "Chưa gọi món cho bàn này"}</p>
              <button className="btn-primary h-12 px-6 font-bold" onClick={() => setPicker(true)}>
                Gọi món
              </button>
              {order && (
                <button className="text-sm text-mute underline" onClick={() => run(() => cancelOrder(order.id))}>
                  Trả bàn (xóa đơn trống)
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-night/40">
              {optItems.map((it) => (
                <li key={it.id} className="px-3 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 font-semibold leading-snug">{it.name}</p>
                    <span className="shrink-0 font-bold">{fmt(it.price * it.qty)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-3">
                    <button
                      className={`min-w-0 truncate text-left text-sm ${it.note ? "text-green" : "text-mute"}`}
                      onClick={() => {
                        const v = prompt(`Ghi chú cho ${it.name}`, it.note);
                        if (v !== null) run(() => setItemNote(it.id, v));
                      }}
                    >
                      {it.note ? `✎ ${it.note}` : `${fmt(it.price)} · + ghi chú`}
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <QtyButton label="−" onClick={() => bump(it, -1)} />
                      <span className="display w-8 text-center text-[22px] font-extrabold">{it.qty}</span>
                      <QtyButton label="+" onClick={() => bump(it, 1)} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {order && optItems.length > 0 && (
          <footer className="mt-3 space-y-3 border-t border-line px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-mute">
                {n} món{order.discount > 0 && ` · giảm ${fmt(order.discount)}`}
              </span>
              <span className="display text-[34px] font-black">{fmt(total)}</span>
            </div>
            <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
              <button className="btn-ghost h-13 whitespace-nowrap font-bold" onClick={() => setPicker(true)}>
                + Thêm món
              </button>
              <button className="btn-primary h-13 font-bold" disabled={pending} onClick={() => setPaying(true)}>
                Thanh toán
              </button>
            </div>
            <Link href={`/order/${order.id}`} className="block text-center text-sm text-mute underline">
              Chi tiết đơn: giảm giá, chuyển bàn, hủy đơn
            </Link>
          </footer>
        )}
        {!(order && optItems.length > 0) && <div className="h-[calc(1rem+env(safe-area-inset-bottom))]" />}
      </div>
    </div>
  );
}
