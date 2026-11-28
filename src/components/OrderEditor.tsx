"use client";

import Link from "next/link";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import {
  addItems,
  cancelOrder,
  changeQty,
  moveTable,
  payOrder,
  setItemNote,
  updateOrderInfo,
} from "@/app/actions";
import { fmt, METHOD_LABEL, orderTitle, TYPE_LABEL, vietQrUrl, vnDateTime, type OrderType } from "@/lib/format";

export type OrderData = {
  id: number;
  type: OrderType;
  table_id: number | null;
  table_name: string | null;
  customer_name: string;
  customer_phone: string;
  address: string;
  note: string;
  ship_fee: number;
  discount: number;
  status: "open" | "paid" | "cancelled";
  subtotal: number;
  total: number;
  payment_method: string | null;
  created_at: string;
  paid_at: string | null;
  created_by_name: string | null;
  paid_by_name: string | null;
};
export type ItemData = { id: number; name: string; price: number; qty: number; note: string };
export type MenuData = {
  categories: { id: number; name: string }[];
  items: { id: number; name: string; price: number; category_id: number | null; available: boolean }[];
};

type Props = {
  order: OrderData;
  items: ItemData[];
  menu: MenuData;
  freeTables: { id: number; name: string }[];
  settings: Record<string, string>;
  isOwner: boolean;
};

const fail = (e: unknown) => {
  // redirect() from a server action is not an error
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  alert(e instanceof Error ? e.message : "Có lỗi, thử lại");
};

export function OrderEditor({ order, items, menu, freeTables, settings, isOwner }: Props) {
  const editable = order.status === "open";
  const [pending, start] = useTransition();
  const [optItems, applyQty] = useOptimistic(items, (cur: ItemData[], a: { id: number; delta: number }) =>
    cur.map((it) => (it.id === a.id ? { ...it, qty: it.qty + a.delta } : it)).filter((it) => it.qty > 0),
  );
  const [picker, setPicker] = useState(editable && items.length === 0);
  const [paying, setPaying] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const subtotal = optItems.reduce((s, it) => s + it.price * it.qty, 0);
  const total = Math.max(0, subtotal + order.ship_fee - order.discount);
  const count = optItems.reduce((s, it) => s + it.qty, 0);

  const run = (fn: () => Promise<unknown>) => start(async () => { try { await fn(); } catch (e) { fail(e); } });

  return (
    <main className="pb-28">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-stone-200 bg-white/95 px-3 py-2 backdrop-blur">
        {editable && optItems.length === 0 ? (
          <button onClick={() => run(() => cancelOrder(order.id))} className="rounded-lg px-2 py-1 text-2xl leading-none" aria-label="Quay lại">‹</button>
        ) : (
          <Link href={editable ? "/" : "/history"} className="rounded-lg px-2 py-1 text-2xl leading-none" aria-label="Quay lại">‹</Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{orderTitle(order)}</h1>
          <p className="text-xs text-stone-500">
            {TYPE_LABEL[order.type]} · #{order.id} · {vnDateTime(order.created_at)}
            {order.created_by_name && ` · ${order.created_by_name}`}
          </p>
        </div>
        {(editable || (isOwner && order.status === "paid")) && (
          <button onClick={() => setMoreOpen(true)} className="rounded-lg px-3 py-1 text-xl" aria-label="Thêm">⋯</button>
        )}
      </header>

      {order.status !== "open" && (
        <div className={`m-3 rounded-xl p-3 text-sm ${order.status === "paid" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {order.status === "paid"
            ? `Đã thanh toán ${METHOD_LABEL[order.payment_method ?? ""] ?? ""} lúc ${vnDateTime(order.paid_at!)}${order.paid_by_name ? ` · ${order.paid_by_name}` : ""}`
            : "Đơn đã hủy"}
        </div>
      )}

      {order.type !== "dine_in" && <CustomerInfo order={order} editable={editable} run={run} />}

      <section className="m-3 card divide-y divide-stone-100">
        {optItems.length === 0 && <p className="p-4 text-center text-stone-500">Chưa có món nào</p>}
        {optItems.map((it) => (
          <div key={it.id} className="flex items-center gap-2 p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{it.name}</p>
              <p className="text-sm text-stone-500">{fmt(it.price)}</p>
              {editable ? (
                <button
                  className={`text-left text-sm ${it.note ? "text-orange-700" : "text-stone-400"}`}
                  onClick={() => {
                    const n = prompt(`Ghi chú cho ${it.name}`, it.note);
                    if (n !== null) run(() => setItemNote(it.id, n));
                  }}
                >
                  {it.note ? `✎ ${it.note}` : "+ ghi chú"}
                </button>
              ) : (
                it.note && <p className="text-sm text-orange-700">{it.note}</p>
              )}
            </div>
            {editable ? (
              <div className="flex items-center gap-1">
                <QtyButton
                  label="−"
                  onClick={() => {
                    if (it.qty === 1 && !confirm(`Bỏ ${it.name}?`)) return;
                    start(async () => { applyQty({ id: it.id, delta: -1 }); try { await changeQty(it.id, -1); } catch (e) { fail(e); } });
                  }}
                />
                <span className="w-7 text-center font-bold">{it.qty}</span>
                <QtyButton label="+" onClick={() => start(async () => { applyQty({ id: it.id, delta: 1 }); try { await changeQty(it.id, 1); } catch (e) { fail(e); } })} />
              </div>
            ) : (
              <span className="font-semibold">×{it.qty}</span>
            )}
            <span className="w-20 text-right font-semibold">{fmt(it.price * it.qty)}</span>
          </div>
        ))}
      </section>

      <Totals order={order} subtotal={subtotal} total={total} editable={editable} run={run} />

      {editable && (
        <div className="fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] z-20 border-t border-stone-200 bg-white p-3">
          <div className="mx-auto flex max-w-2xl gap-2">
            <button className="btn-ghost flex-1" onClick={() => setPicker(true)}>+ Thêm món</button>
            <button className="btn-primary flex-[1.4]" disabled={count === 0 || pending} onClick={() => setPaying(true)}>
              Thanh toán {fmt(total)}
            </button>
          </div>
        </div>
      )}

      {picker && (
        <MenuPicker
          menu={menu}
          onClose={() => setPicker(false)}
          onAdd={(cart) => {
            setPicker(false);
            run(() => addItems(order.id, cart));
          }}
        />
      )}
      {paying && <PaySheet order={order} total={total} settings={settings} onClose={() => setPaying(false)} />}
      {moreOpen && (
        <Sheet onClose={() => setMoreOpen(false)} title="Tùy chọn">
          {editable && order.type === "dine_in" && (
            <div className="mb-4">
              <p className="mb-2 text-sm font-semibold text-stone-600">Chuyển sang bàn</p>
              {freeTables.length === 0 ? (
                <p className="text-sm text-stone-500">Không còn bàn trống</p>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {freeTables.map((t) => (
                    <button
                      key={t.id}
                      className="btn-ghost px-2 text-sm"
                      onClick={() => {
                        setMoreOpen(false);
                        run(() => moveTable(order.id, t.id));
                      }}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button
            className="btn-danger w-full"
            onClick={() => {
              const msg = order.status === "paid" ? "Hủy đơn đã thanh toán? Doanh thu sẽ bị trừ." : "Hủy đơn này?";
              if (confirm(msg)) run(() => cancelOrder(order.id));
            }}
          >
            Hủy đơn
          </button>
        </Sheet>
      )}
    </main>
  );
}

function QtyButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="h-9 w-9 rounded-full border border-stone-300 text-lg font-bold active:bg-stone-100">
      {label}
    </button>
  );
}

type Run = (fn: () => Promise<unknown>) => void;

function infoOf(o: OrderData) {
  return {
    customer_name: o.customer_name,
    customer_phone: o.customer_phone,
    address: o.address,
    note: o.note,
    ship_fee: o.ship_fee,
    discount: o.discount,
  };
}

function CustomerInfo({ order, editable, run }: { order: OrderData; editable: boolean; run: Run }) {
  const [v, setV] = useState({ customer_name: order.customer_name, customer_phone: order.customer_phone, address: order.address });
  const save = () => {
    const changed = Object.fromEntries(Object.entries(v).filter(([k, val]) => order[k as keyof typeof v] !== val));
    if (Object.keys(changed).length) run(() => updateOrderInfo(order.id, changed));
  };
  if (!editable) {
    if (!order.customer_name && !order.customer_phone && !order.address) return null;
    return (
      <section className="m-3 card p-3 text-sm">
        <p className="font-semibold">{order.customer_name || "Khách"} {order.customer_phone && `· ${order.customer_phone}`}</p>
        {order.address && <p className="text-stone-600">{order.address}</p>}
      </section>
    );
  }
  return (
    <section className="m-3 card space-y-2 p-3">
      <div className="grid grid-cols-2 gap-2">
        <input className="field" placeholder="Tên khách" value={v.customer_name} onChange={(e) => setV({ ...v, customer_name: e.target.value })} onBlur={save} />
        <input className="field" placeholder="Số điện thoại" inputMode="tel" value={v.customer_phone} onChange={(e) => setV({ ...v, customer_phone: e.target.value })} onBlur={save} />
      </div>
      {order.type === "delivery" && (
        <input className="field" placeholder="Địa chỉ giao" value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} onBlur={save} />
      )}
    </section>
  );
}

function Totals({ order, subtotal, total, editable, run }: { order: OrderData; subtotal: number; total: number; editable: boolean; run: Run }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(infoOf(order));
  return (
    <section className="m-3 card p-3 text-sm">
      <Row label="Tạm tính" value={fmt(subtotal)} />
      {(order.type === "delivery" || order.ship_fee > 0) && <Row label="Phí ship" value={fmt(order.ship_fee)} />}
      {order.discount > 0 && <Row label="Giảm giá" value={`−${fmt(order.discount)}`} />}
      {order.note && <p className="mt-1 text-stone-600">Ghi chú: {order.note}</p>}
      <div className="mt-2 flex justify-between border-t border-stone-100 pt-2 text-lg font-bold">
        <span>Tổng</span>
        <span>{fmt(total)}</span>
      </div>
      {editable && !edit && (
        <button className="mt-2 text-orange-700" onClick={() => { setV(infoOf(order)); setEdit(true); }}>
          Sửa giảm giá / {order.type === "delivery" ? "phí ship / " : ""}ghi chú đơn
        </button>
      )}
      {edit && (
        <div className="mt-3 space-y-2">
          <label className="block">
            <span className="text-stone-600">Giảm giá (đ)</span>
            <input className="field" inputMode="numeric" value={v.discount || ""} onChange={(e) => setV({ ...v, discount: Number(e.target.value.replace(/\D/g, "")) })} />
          </label>
          {order.type === "delivery" && (
            <label className="block">
              <span className="text-stone-600">Phí ship (đ)</span>
              <input className="field" inputMode="numeric" value={v.ship_fee || ""} onChange={(e) => setV({ ...v, ship_fee: Number(e.target.value.replace(/\D/g, "")) })} />
            </label>
          )}
          <label className="block">
            <span className="text-stone-600">Ghi chú đơn</span>
            <input className="field" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
          </label>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setEdit(false)}>Hủy</button>
            <button
              className="btn-primary flex-1"
              onClick={() => {
                setEdit(false);
                run(() => updateOrderInfo(order.id, { discount: v.discount, ship_fee: v.ship_fee, note: v.note }));
              }}
            >
              Lưu
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-stone-600">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="mx-auto max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="px-2 text-2xl leading-none text-stone-500" aria-label="Đóng">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function MenuPicker({ menu, onClose, onAdd }: { menu: MenuData; onClose: () => void; onAdd: (cart: { menuItemId: number; qty: number }[]) => void }) {
  const [cat, setCat] = useState<number | "all">("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<number, number>>({});

  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
  const shown = useMemo(() => {
    const k = norm(search.trim());
    return menu.items.filter((m) => (k ? norm(m.name).includes(k) : cat === "all" || m.category_id === cat));
  }, [menu.items, cat, search]);

  const add = (id: number, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }));
  const lines = Object.entries(cart).filter(([, n]) => n > 0);
  const n = lines.reduce((s, [, q]) => s + q, 0);
  const sum = lines.reduce((s, [id, q]) => s + (menu.items.find((m) => m.id === Number(id))?.price ?? 0) * q, 0);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-stone-100">
      <div className="border-b border-stone-200 bg-white p-3">
        <div className="mb-2 flex items-center gap-2">
          <button onClick={onClose} className="px-2 text-2xl leading-none" aria-label="Đóng">×</button>
          <input className="field" placeholder="Tìm món (gõ không dấu cũng được)" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!search && menu.categories.length > 0 && (
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
            {[{ id: "all" as const, name: "Tất cả" }, ...menu.categories].map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${cat === c.id ? "bg-orange-700 text-white" : "bg-stone-100 text-stone-700"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {menu.items.length === 0 && (
          <p className="p-6 text-center text-stone-500">
            Chưa có món. Chủ quán vào <Link className="text-orange-700 underline" href="/manage/menu">Quản lý → Thực đơn</Link> để thêm.
          </p>
        )}
        <ul className="mx-auto max-w-2xl space-y-2">
          {shown.map((m) => {
            const qn = cart[m.id] ?? 0;
            return (
              <li key={m.id} className={`card flex items-center gap-2 p-3 ${!m.available ? "opacity-50" : ""}`}>
                <button className="min-w-0 flex-1 text-left" disabled={!m.available} onClick={() => add(m.id, 1)}>
                  <p className="font-medium">{m.name}</p>
                  <p className="text-sm text-stone-500">{m.available ? fmt(m.price) : "Hết món"}</p>
                </button>
                {qn > 0 && (
                  <>
                    <QtyButton label="−" onClick={() => add(m.id, -1)} />
                    <span className="w-6 text-center font-bold">{qn}</span>
                  </>
                )}
                {m.available && <QtyButton label="+" onClick={() => add(m.id, 1)} />}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="border-t border-stone-200 bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <button
          className="btn-primary mx-auto flex w-full max-w-2xl"
          disabled={n === 0}
          onClick={() => onAdd(lines.map(([id, qty]) => ({ menuItemId: Number(id), qty })))}
        >
          {n === 0 ? "Chọn món" : `Thêm ${n} món · ${fmt(sum)}`}
        </button>
      </div>
    </div>
  );
}

const QUICK_CASH = [50_000, 100_000, 200_000, 500_000];

function PaySheet({ order, total, settings, onClose }: { order: OrderData; total: number; settings: Record<string, string>; onClose: () => void }) {
  const [method, setMethod] = useState<"cash" | "transfer">("cash");
  const [given, setGiven] = useState<number>(0);
  const [pending, start] = useTransition();
  const qr = vietQrUrl(settings, total, `${settings.shop_name ? settings.shop_name + " " : ""}DH${order.id}`.slice(0, 50));
  const change = given - total;

  return (
    <Sheet title={`Thanh toán ${fmt(total)}`} onClose={onClose}>
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
        {(["cash", "transfer"] as const).map((m) => (
          <button key={m} onClick={() => setMethod(m)} className={`rounded-lg py-2 font-semibold ${method === m ? "bg-white shadow" : "text-stone-500"}`}>
            {METHOD_LABEL[m]}
          </button>
        ))}
      </div>

      {method === "cash" ? (
        <div className="mb-4 space-y-2">
          <label className="block text-sm text-stone-600">
            Khách đưa
            <input className="field mt-1 text-lg" inputMode="numeric" placeholder="0" value={given ? new Intl.NumberFormat("vi-VN").format(given) : ""} onChange={(e) => setGiven(Number(e.target.value.replace(/\D/g, "")))} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setGiven(total)}>Vừa đủ</button>
            {QUICK_CASH.filter((c) => c >= total).slice(0, 3).map((c) => (
              <button key={c} className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setGiven(c)}>{fmt(c)}</button>
            ))}
          </div>
          {given > 0 && (
            <p className={`text-lg font-bold ${change < 0 ? "text-red-700" : "text-green-700"}`}>
              {change < 0 ? `Còn thiếu ${fmt(-change)}` : `Tiền thối: ${fmt(change)}`}
            </p>
          )}
        </div>
      ) : (
        <div className="mb-4 text-center">
          {qr ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Mã QR chuyển khoản" className="mx-auto w-full max-w-xs rounded-xl border" />
              <p className="mt-2 text-sm text-stone-600">Cho khách quét mã. Kiểm tra tiền đã vào tài khoản rồi mới bấm xác nhận.</p>
            </>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              Chưa cài tài khoản ngân hàng. Chủ quán vào Quản lý → Thông tin quán để thêm, khi đó app sẽ tạo mã QR có sẵn số tiền.
            </p>
          )}
        </div>
      )}

      <button
        className="btn-primary w-full py-3 text-lg"
        disabled={pending || (method === "cash" && given > 0 && change < 0)}
        onClick={() => start(async () => { try { await payOrder(order.id, method); } catch (e) { fail(e); } })}
      >
        {pending ? "Đang lưu..." : `Đã thu ${fmt(total)}`}
      </button>
    </Sheet>
  );
}
