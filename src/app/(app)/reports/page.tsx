import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { q, q1, vnDate } from "@/lib/db";
import { fmt, METHOD_LABEL, TYPE_LABEL, vnToday, type OrderType } from "@/lib/format";

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function presets() {
  const today = vnToday();
  const [y, m] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01`;
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const prevStart = `${prevY}-${String(prevM).padStart(2, "0")}-01`;
  const prevEnd = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
  return [
    { label: "Hôm nay", from: today, to: today },
    { label: "Hôm qua", from: vnToday(-1), to: vnToday(-1) },
    { label: "7 ngày", from: vnToday(-6), to: today },
    { label: "Tháng này", from: monthStart, to: today },
    { label: "Tháng trước", from: prevStart, to: prevEnd },
  ];
}

export default async function Reports({ searchParams }: PageProps<"/reports">) {
  await requireOwner();
  const sp = await searchParams;
  const from = isDate(sp.from) ? sp.from : vnToday();
  const to = isDate(sp.to) && sp.to >= from ? sp.to : from;
  const P = [from, to];
  const inRange = `o.status = 'paid' AND ${vnDate("o.paid_at")} BETWEEN $1::date AND $2::date`;

  const [sum, byType, byMethod, byDay, byHour, top, byStaff] = await Promise.all([
    q1<{ n: number; revenue: number; discount: number; ship: number }>(
      `SELECT count(*)::int AS n, COALESCE(SUM(total), 0)::float8 AS revenue,
              COALESCE(SUM(discount), 0)::float8 AS discount, COALESCE(SUM(ship_fee), 0)::float8 AS ship
       FROM orders o WHERE ${inRange}`, P),
    q<{ type: OrderType; n: number; revenue: number }>(
      `SELECT type, count(*)::int AS n, SUM(total)::float8 AS revenue FROM orders o WHERE ${inRange} GROUP BY type ORDER BY revenue DESC`, P),
    q<{ payment_method: string; n: number; revenue: number }>(
      `SELECT payment_method, count(*)::int AS n, SUM(total)::float8 AS revenue FROM orders o WHERE ${inRange} GROUP BY payment_method ORDER BY revenue DESC`, P),
    q<{ d: string; n: number; revenue: number }>(
      `SELECT to_char(${vnDate("o.paid_at")}, 'DD/MM') AS d, count(*)::int AS n, SUM(total)::float8 AS revenue
       FROM orders o WHERE ${inRange} GROUP BY ${vnDate("o.paid_at")} ORDER BY ${vnDate("o.paid_at")}`, P),
    q<{ h: number; n: number; revenue: number }>(
      `SELECT extract(hour FROM (o.paid_at AT TIME ZONE 'UTC') + interval '7 hours')::int AS h, count(*)::int AS n, SUM(total)::float8 AS revenue
       FROM orders o WHERE ${inRange} GROUP BY h ORDER BY h`, P),
    q<{ name: string; qty: number; revenue: number }>(
      `SELECT i.name, SUM(i.qty)::int AS qty, SUM(i.qty * i.price)::float8 AS revenue
       FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${inRange}
       GROUP BY i.name ORDER BY qty DESC, revenue DESC LIMIT 20`, P),
    q<{ name: string; n: number; revenue: number }>(
      `SELECT COALESCE(s.name, '?') AS name, count(*)::int AS n, SUM(o.total)::float8 AS revenue
       FROM orders o LEFT JOIN staff s ON s.id = o.paid_by WHERE ${inRange} GROUP BY s.name ORDER BY revenue DESC`, P),
  ]);
  const s = sum ?? { n: 0, revenue: 0, discount: 0, ship: 0 };

  return (
    <main className="space-y-4 p-4">
      <h1 className="display text-[34px] font-black uppercase">Doanh thu</h1>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {presets().map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <Link
              key={p.label}
              href={`/reports?from=${p.from}&to=${p.to}`}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${active ? "bg-green text-green-ink" : "bg-panel text-ink border border-line"}`}
            >
              {p.label}
            </Link>
          );
        })}
      </div>
      <form className="grid grid-cols-[1fr_1fr_auto] gap-2" action="/reports">
        <input type="date" name="from" defaultValue={from} className="field min-w-0 px-2" aria-label="Từ ngày" />
        <input type="date" name="to" defaultValue={to} className="field min-w-0 px-2" aria-label="Đến ngày" />
        <button className="btn-ghost">Xem</button>
      </form>

      <section className="grid grid-cols-2 gap-2">
        <Stat label="Doanh thu" value={fmt(s.revenue)} big />
        <Stat label="Số đơn" value={String(s.n)} />
        <Stat label="TB mỗi đơn" value={fmt(s.n ? s.revenue / s.n : 0)} />
        <Stat label="Đã giảm giá" value={fmt(s.discount)} />
      </section>
      {s.ship > 0 && <p className="text-sm text-mute">Doanh thu đã gồm {fmt(s.ship)} phí ship.</p>}

      {s.n === 0 ? (
        <p className="py-8 text-center text-mute">Chưa có đơn thanh toán trong khoảng này</p>
      ) : (
        <>
          <Bars title="Theo loại đơn" rows={byType.map((r) => ({ label: TYPE_LABEL[r.type], value: r.revenue, sub: `${r.n} đơn` }))} />
          <Bars title="Theo cách trả" rows={byMethod.map((r) => ({ label: METHOD_LABEL[r.payment_method] ?? r.payment_method, value: r.revenue, sub: `${r.n} đơn` }))} />
          {byDay.length > 1 && <Bars title="Theo ngày" rows={byDay.map((r) => ({ label: r.d, value: r.revenue, sub: `${r.n} đơn` }))} />}
          <Bars title="Theo giờ" rows={byHour.map((r) => ({ label: `${r.h}h`, value: r.revenue, sub: `${r.n} đơn` }))} />
          <section className="card p-3">
            <h2 className="label mb-3 text-mute">Món bán chạy</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-mute">
                  <th className="py-1 font-normal">Món</th>
                  <th className="py-1 text-right font-normal">SL</th>
                  <th className="py-1 text-right font-normal">Tiền</th>
                </tr>
              </thead>
              <tbody>
                {top.map((t, i) => (
                  <tr key={t.name} className="border-t border-line">
                    <td className="py-1.5">{i + 1}. {t.name}</td>
                    <td className="py-1.5 text-right font-semibold">{t.qty}</td>
                    <td className="py-1.5 text-right">{fmt(t.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {byStaff.length > 1 && <Bars title="Theo người thu tiền" rows={byStaff.map((r) => ({ label: r.name, value: r.revenue, sub: `${r.n} đơn` }))} />}
        </>
      )}
    </main>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className={`card p-3 ${big ? "col-span-2 border-line-strong bg-gradient-to-br from-green/25 via-violet/15 to-panel p-4" : ""}`}>
      <p className={big ? "label text-green-soft" : "text-xs text-mute"}>{label}</p>
      <p className={`display font-black ${big ? "mt-1 text-[52px]" : "mt-0.5 text-[28px]"}`}>{value}</p>
    </div>
  );
}

function Bars({ title, rows }: { title: string; rows: { label: string; value: number; sub: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="card p-3">
      <h2 className="label mb-3 text-mute">{title}</h2>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.label} className="text-sm">
            <div className="flex justify-between">
              <span>{r.label} <span className="text-mute">· {r.sub}</span></span>
              <span className="font-semibold">{fmt(r.value)}</span>
            </div>
            <div className="mt-1 h-2 rounded bg-[#1a2226]">
              <div className="h-2 rounded bg-green" style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
