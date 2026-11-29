import Link from "next/link";
import { authDisabled, getUser } from "@/lib/auth";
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
      <header className="-mx-4 -mt-4 mb-4 flex items-start justify-between border-b border-line px-4 pb-4 pt-5">
        <div className="flex flex-col gap-1">
          <span className="label text-green">Xin chào {user.name}</span>
          <h1 className="display text-[34px] font-black uppercase">{s.shop_name || "Quán"}</h1>
          <p className="text-sm text-mute">
            <b className="font-semibold text-ink">
              {busy}/{tables.length}
            </b>{" "}
            bàn có khách
          </p>
        </div>
        {!authDisabled() && (
        <form action={logout}>
          <button aria-label="Đăng xuất" className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-panel text-mute">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </button>
        </form>
        )}
      </header>

      <section className="mb-6">
        <div className="mb-4 grid grid-cols-2 gap-2.5">
          <form action={newOrder.bind(null, "takeaway")}>
            <button className="btn-primary h-13 w-full font-bold">+ Mang về</button>
          </form>
          <form action={newOrder.bind(null, "delivery")}>
            <button className="btn-violet h-13 w-full font-bold">+ Giao hàng</button>
          </form>
        </div>
        {others.length > 0 && (
          <ul className="space-y-2">
            <li className="label text-mute">Đang chờ · {others.length} đơn</li>
            {others.map((o) => (
              <li key={o.id}>
                <Link href={`/order/${o.id}`} className="card flex items-center gap-3 px-3.5 py-3 active:bg-white/5">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${o.type === "delivery" ? "bg-violet shadow-[0_0_10px_#8c6cff]" : "bg-green shadow-[0_0_10px_#25c466]"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      <span className={o.type === "delivery" ? "text-violet-soft" : "text-green"}>{TYPE_LABEL[o.type]}</span> #{o.id}
                      {o.customer_name && <span className="font-normal"> · {o.customer_name}</span>}
                    </p>
                    <p className="truncate text-sm text-mute">
                      {o.n} món · {minutesSince(o.created_at)} phút{o.address && ` · ${o.address}`}
                    </p>
                  </div>
                  <span className="display shrink-0 text-[22px] font-extrabold">{fmt(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="label text-mute">Sơ đồ bàn</h2>
          <span className="flex gap-3 text-xs text-mute">
            <span className="text-green">● Có khách</span>
            <span>○ Trống</span>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {tables.map((t) =>
            t.order_id ? (
              <Link
                key={t.id}
                href={`/order/${t.order_id}`}
                className="flex h-[100px] flex-col justify-between rounded-xl border border-green bg-gradient-to-b from-green/20 to-green/5 p-2.5 shadow-[0_0_22px_-6px_rgba(37,196,102,0.6)] active:brightness-110"
              >
                <span className="display text-2xl font-black uppercase">{t.name}</span>
                <span className="flex flex-col">
                  <b className="text-[15px]">{fmt(t.total)}</b>
                  <span className="font-mono text-[11px] uppercase text-green-soft">
                    {t.n} món · {minutesSince(t.created_at!)}′
                  </span>
                </span>
              </Link>
            ) : (
              <form key={t.id} action={openTable.bind(null, t.id)}>
                <button className="flex h-[100px] w-full flex-col items-start justify-between rounded-xl border border-line bg-panel p-2.5 text-left active:bg-white/5">
                  <span className="display text-2xl font-black uppercase">{t.name}</span>
                  <span className="label font-medium text-mute">Trống</span>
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
