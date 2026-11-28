import { requireUser } from "@/lib/auth";
import { BottomNav } from "@/components/BottomNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <div className="mx-auto max-w-2xl pb-24">{children}</div>
      <BottomNav isOwner={user.role === "owner"} />
    </>
  );
}
