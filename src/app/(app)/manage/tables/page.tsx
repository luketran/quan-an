import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { BackHeader } from "@/components/BackHeader";
import { TablesManager } from "@/components/TablesManager";

export default async function TablesPage() {
  await requireUser();
  const tables = await q<{ id: number; name: string; busy: boolean }>(
    `SELECT t.id, t.name, EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') AS busy
     FROM tables t WHERE NOT t.archived ORDER BY t.sort, t.id`,
  );
  return (
    <main className="p-4">
      <BackHeader title="Bàn" />
      <TablesManager tables={tables} />
    </main>
  );
}
