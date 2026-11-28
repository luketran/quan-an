import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { BackHeader } from "@/components/BackHeader";
import { MenuManager } from "@/components/MenuManager";

export default async function MenuPage() {
  const user = await requireUser();
  const [categories, items] = await Promise.all([
    q<{ id: number; name: string }>(`SELECT id, name FROM categories WHERE NOT archived ORDER BY sort, id`),
    q<{ id: number; name: string; price: number; category_id: number | null; available: boolean }>(
      `SELECT id, name, price, category_id, available FROM menu_items WHERE NOT archived ORDER BY sort, id`,
    ),
  ]);
  return (
    <main className="p-4">
      <BackHeader title="Thực đơn" />
      <MenuManager categories={categories} items={items} isOwner={user.role === "owner"} />
    </main>
  );
}
