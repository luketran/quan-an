import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";
import { BackHeader } from "@/components/BackHeader";
import { StaffManager } from "@/components/StaffManager";

export default async function StaffPage() {
  const me = await requireOwner();
  const staff = await q<{ id: number; name: string; username: string; role: string; active: boolean }>(
    `SELECT id, name, username, role, active FROM staff ORDER BY active DESC, role, id`,
  );
  return (
    <main className="p-4">
      <BackHeader title="Nhân viên" />
      <StaffManager staff={staff} meId={me.id} />
    </main>
  );
}
