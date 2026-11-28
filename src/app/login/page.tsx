import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { getSettings, q1 } from "@/lib/db";
import { LoginForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const count = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM staff`);
  if (!count || count.n === 0) redirect("/setup");
  if (await getUser()) redirect("/");
  const s = await getSettings();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <img src="/icon.svg" alt="" className="mx-auto mb-4 h-16 w-16" />
      <h1 className="display mb-2 text-center text-[40px] font-black uppercase">{s.shop_name || "Quản lý quán"}</h1>
      <p className="mb-6 text-center text-mute">Đăng nhập để bắt đầu</p>
      <LoginForm />
    </main>
  );
}
