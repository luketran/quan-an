import { authDisabled, getUser } from "@/lib/auth";
import { getSettings, q } from "@/lib/db";
import { logout } from "@/app/actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { FloorPlan, type FloorOrder, type FloorTable } from "@/components/FloorPlan";
import type { MenuData } from "@/components/OrderEditor";

export default async function Home() {
  const user = (await getUser())!;
  const [s, tables, orders, items, categories, menu] = await Promise.all([
    getSettings(),
    q<FloorTable>(`SELECT id, name FROM tables WHERE NOT archived ORDER BY sort, id`),
    q<Omit<FloorOrder, "items">>(
      `SELECT o.id, o.type, o.table_id, o.total, o.discount, o.ship_fee, o.customer_name, o.created_at, t.name AS table_name
       FROM orders o LEFT JOIN tables t ON t.id = o.table_id
       WHERE o.status = 'open' ORDER BY o.created_at`,
    ),
    q<FloorOrder["items"][number] & { order_id: number }>(
      `SELECT i.order_id, i.id, i.name, i.price, i.qty, i.note
       FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.status = 'open' ORDER BY i.id`,
    ),
    q<MenuData["categories"][number]>(`SELECT id, name FROM categories WHERE NOT archived ORDER BY sort, id`),
    q<MenuData["items"][number]>(
      `SELECT id, name, price, category_id, available FROM menu_items WHERE NOT archived ORDER BY sort, id`,
    ),
  ]);
  const open: FloorOrder[] = orders.map((o) => ({ ...o, items: items.filter((i) => i.order_id === o.id) }));
  const busy = open.filter((o) => o.table_id).length;
  const takeaway = open.filter((o) => !o.table_id).length;

  return (
    <main className="p-4">
      <AutoRefresh />
      <FloorPlan
        header={
          <div className="flex flex-col gap-1">
            <span className="label text-green">Xin chào {user.name}</span>
            <h1 className="display truncate text-[34px] font-black uppercase">{s.shop_name || "Quán"}</h1>
            <p className="text-sm text-mute">
              <b className="font-semibold text-ink">
                {busy}/{tables.length}
              </b>{" "}
              bàn có khách
              {takeaway > 0 && (
                <>
                  {" · "}
                  <b className="font-semibold text-ink">{takeaway}</b> mang về
                </>
              )}
            </p>
          </div>
        }
        logout={
          authDisabled() ? undefined : (
            <form action={logout}>
              <button aria-label="Đăng xuất" className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-panel text-mute">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
              </button>
            </form>
          )
        }
        tables={tables} orders={open} menu={{ categories, items: menu }} settings={s} />
    </main>
  );
}
