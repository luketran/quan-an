import { redirect } from "next/navigation";
import { q1 } from "@/lib/db";
import { SetupForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const count = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM staff`);
  if (count && count.n > 0) redirect("/login");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <img src="/icon.svg" alt="" className="mx-auto mb-4 h-16 w-16" />
      <h1 className="display mb-2 text-center text-[40px] font-black uppercase">Thiết lập quán</h1>
      <p className="mb-6 text-center text-mute">Tạo tài khoản chủ quán. Sau đó bạn thêm nhân viên trong mục Quản lý.</p>
      <SetupForm />
    </main>
  );
}
