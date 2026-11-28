import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { getSettings, q, q1 } from "@/lib/db";
import { OrderEditor, type MenuData, type OrderData, type ItemData } from "@/components/OrderEditor";

export default async function OrderPage({ params }: PageProps<"/order/[id]">) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId)) notFound();
  const user = (await getUser())!;

  const order = await q1<OrderData>(
    `SELECT o.*, t.name AS table_name, cs.name AS created_by_name, ps.name AS paid_by_name
     FROM orders o
     LEFT JOIN tables t ON t.id = o.table_id
     LEFT JOIN staff cs ON cs.id = o.created_by
     LEFT JOIN staff ps ON ps.id = o.paid_by
     WHERE o.id = $1`,
    [orderId],
  );
  if (!order) notFound();

  const [items, categories, menu, freeTables, settings] = await Promise.all([
    q<ItemData>(`SELECT id, name, price, qty, note FROM order_items WHERE order_id = $1 ORDER BY id`, [orderId]),
    q<MenuData["categories"][number]>(`SELECT id, name FROM categories WHERE NOT archived ORDER BY sort, id`),
    q<MenuData["items"][number]>(
      `SELECT id, name, price, category_id, available FROM menu_items WHERE NOT archived ORDER BY sort, id`,
    ),
    q<{ id: number; name: string }>(
      `SELECT t.id, t.name FROM tables t WHERE NOT t.archived
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') ORDER BY t.sort, t.id`,
    ),
    getSettings(),
  ]);

  return (
    <OrderEditor
      key={orderId}
      order={order}
      items={items}
      menu={{ categories, items: menu }}
      freeTables={freeTables}
      settings={settings}
      isOwner={user.role === "owner"}
    />
  );
}
