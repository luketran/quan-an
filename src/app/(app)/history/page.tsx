import Link from "next/link";
import { q, vnDate } from "@/lib/db";
import { fmt, METHOD_LABEL, orderTitle, vnTime, vnToday } from "@/lib/format";
import { DateNav } from "@/components/DateNav";

type H = { id: number; type: string; table_name: string | null; customer_name: string; status: string; total: number; payment_method: string | null; created_at: string; paid_at: string | null; n: number };

export default async function History({ searchParams }: PageProps<"/history">) {
  const sp = await searchParams;
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : vnToday();
  const rows = await q<H>(
    `SELECT o.id, o.type, t.name AS table_name, o.customer_name, o.status, o.total, o.payment_method, o.created_at, o.paid_at,
            (SELECT COALESCE(SUM(qty), 0)::int FROM order_items WHERE order_id = o.id) AS n
     FROM orders o LEFT JOIN tables t ON t.id = o.table_id
     WHERE o.status <> 'open' AND ${vnDate("COALESCE(o.paid_at, o.created_at)")} = $1::date
     ORDER BY COALESCE(o.paid_at, o.created_at) DESC`,
    [date],
  );
  const paid = rows.filter((r) => r.status === "paid");
  const sum = paid.reduce((s, r) => s + r.total, 0);

  return (
    <main className="p-4">
      <h1 className="display mb-4 text-[34px] font-black uppercase">Lịch sử đơn</h1>
      <DateNav date={date} basePath="/history" />
      <p className="my-3 text-sm text-mute">
        {paid.length} đơn đã thanh toán · <b>{fmt(sum)}</b>
      </p>
      {rows.length === 0 && <p className="py-8 text-center text-mute">Không có đơn nào trong ngày này</p>}
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/order/${r.id}`} className={`card flex items-center justify-between p-3 active:bg-white/5 ${r.status === "cancelled" ? "opacity-60" : ""}`}>
              <div>
                <p className="font-semibold">
                  {orderTitle(r)}
                  {r.customer_name && <span className="font-normal"> · {r.customer_name}</span>}
                </p>
                <p className="text-sm text-mute">
                  {vnTime(r.paid_at ?? r.created_at)} · {r.n} món · {r.status === "cancelled" ? "Đã hủy" : METHOD_LABEL[r.payment_method ?? ""]}
                </p>
              </div>
              <span className={`font-bold ${r.status === "cancelled" ? "line-through" : ""}`}>{fmt(r.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
