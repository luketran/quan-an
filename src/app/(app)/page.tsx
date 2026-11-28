import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getSettings, q } from "@/lib/db";
import { fmt, minutesSince, TYPE_LABEL, type OrderType } from "@/lib/format";
import { logout, newOrder, openTable } from "@/app/actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AddTableTile } from "@/components/AddTableTile";

type TableRow = { id: number; name: string; order_id: number | null; total: number; n: number; created_at: string | null };
type OpenOrder = { id: number; type: OrderType; customer_name: string; customer_phone: string; address: string; total: number; n: number; created_at: string };

export default async function Home() {
  const user = (await getUser())!;
  const [s, tables, others] = await Promise.all([
    getSettings(),
    q<TableRow>(
      `SELECT t.id, t.name, o.id AS order_id, COALESCE(o.total, 0) AS total, o.created_at,
              (SELECT COALESCE(SUM(qty), 0)::int FROM order_items WHERE order_id = o.id) AS n
       FROM tables t LEFT JOIN orders o ON o.table_id = t.id AND o.status = 'open'
       WHERE NOT t.archived ORDER BY t.sort, t.id`,
    ),
    q<OpenOrder>(
      `SELECT o.id, o.type, o.customer_name, o.customer_phone, o.address, o.total, o.created_at,
              (SELECT COALESCE(SUM(qty), 0)::int FROM order_items WHERE order_id = o.id) AS n
       FROM orders o WHERE o.status = 'open' AND o.type <> 'dine_in' ORDER BY o.created_at`,
    ),
  ]);
  const busy = tables.filter((t) => t.order_id).length;

  return (
    <main className="p-4">
      <AutoRefresh />
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{s.shop_name || "Quán"}</h1>
          <p className="text-sm text-stone-500">
            Xin chào {user.name} · {busy}/{tables.length} bàn có khách
          </p>
        </div>
        <form action={logout}>
          <button className="text-sm text-stone-500 underline">Đăng xuất</button>
        </form>
      </header>

      <section className="mb-6">
        <div className="mb-2 grid grid-cols-2 gap-2">
          <form action={newOrder.bind(null, "takeaway")}>
            <button className="btn-primary w-full">+ Mang về</button>
          </form>
          <form action={newOrder.bind(null, "delivery")}>
            <button className="btn-primary w-full bg-sky-700 active:bg-sky-800">+ Giao hàng</button>
          </form>
        </div>
        {others.length > 0 && (
          <ul className="space-y-2">
            {others.map((o) => (
              <li key={o.id}>
                <Link href={`/order/${o.id}`} className="card flex items-center justify-between p-3 active:bg-stone-50">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      <span className={o.type === "delivery" ? "text-sky-700" : "text-orange-700"}>{TYPE_LABEL[o.type]}</span> #{o.id}
                      {o.customer_name && <span className="font-normal"> · {o.customer_name}</span>}
                    </p>
                    <p className="truncate text-sm text-stone-500">
                      {o.n} món · {minutesSince(o.created_at)} phút{o.address && ` · ${o.address}`}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold">{fmt(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold text-stone-600">Bàn</h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {tables.map((t) =>
            t.order_id ? (
              <Link
                key={t.id}
                href={`/order/${t.order_id}`}
                className="flex aspect-square flex-col items-center justify-center rounded-2xl bg-orange-600 p-1 text-center text-white shadow active:bg-orange-700"
              >
                <span className="font-bold">{t.name}</span>
                <span className="text-sm font-semibold">{fmt(t.total)}</span>
                <span className="text-xs opacity-90">
                  {t.n} món · {minutesSince(t.created_at!)}′
                </span>
              </Link>
            ) : (
              <form key={t.id} action={openTable.bind(null, t.id)}>
                <button className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white p-1 text-center shadow-sm active:bg-stone-50">
                  <span className="font-bold">{t.name}</span>
                  <span className="text-xs text-stone-400">Trống</span>
                </button>
              </form>
            ),
          )}
          <AddTableTile nextName={`Bàn ${tables.length + 1}`} />
        </div>
      </section>
    </main>
  );
}
