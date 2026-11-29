import Link from "next/link";
import { authDisabled, requireUser } from "@/lib/auth";
import { logout } from "@/app/actions";

export default async function Manage() {
  const user = await requireUser();
  const owner = user.role === "owner";
  const links = [
    { href: "/manage/menu", title: "Thực đơn", desc: owner ? "Thêm, sửa món và giá, báo hết món" : "Báo hết món / còn món" },
    { href: "/manage/tables", title: "Bàn", desc: "Thêm, đổi tên, xóa bàn" },
    ...(owner
      ? [
          { href: "/manage/staff", title: "Nhân viên", desc: "Tài khoản đăng nhập cho nhân viên" },
          { href: "/manage/settings", title: "Thông tin quán", desc: "Tên quán, tài khoản ngân hàng cho mã QR" },
        ]
      : []),
  ];
  return (
    <main className="p-4">
      <h1 className="display mb-4 text-[34px] font-black uppercase">Quản lý</h1>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="card flex items-center justify-between p-4 active:bg-white/5">
              <div>
                <p className="font-semibold">{l.title}</p>
                <p className="text-sm text-mute">{l.desc}</p>
              </div>
              <span className="text-2xl text-mute">›</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-sm text-mute">
        {authDisabled()
          ? "Đăng nhập đang tắt tạm thời: ai mở app cũng dùng quyền chủ quán."
          : `Đang đăng nhập: ${user.name} (${owner ? "chủ quán" : "nhân viên"})`}
      </p>
      {!authDisabled() && (
      <form action={logout} className="mt-2 text-center">
        <button className="btn-ghost">Đăng xuất</button>
      </form>
      )}
    </main>
  );
}
