"use client";

import { useActionState, useRef, useTransition } from "react";
import { addStaff, resetPassword, setStaffActive, type FormState } from "@/app/actions";

type S = { id: number; name: string; username: string; role: string; active: boolean };

export function StaffManager({ staff, meId }: { staff: S[]; meId: number }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, adding] = useActionState(async (prev: FormState, f: FormData) => {
    const r = await addStaff(prev, f);
    if (r?.ok) formRef.current?.reset();
    return r;
  }, undefined);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>, ok?: string) =>
    start(async () => {
      try {
        await fn();
        if (ok) alert(ok);
      } catch (e) {
        alert(e instanceof Error ? e.message : "Có lỗi");
      }
    });

  return (
    <div className={pending ? "opacity-70" : ""}>
      <ul className="card mb-4 divide-y divide-stone-100">
        {staff.map((s) => (
          <li key={s.id} className={`p-3 ${!s.active ? "opacity-50" : ""}`}>
            <p className="font-medium">
              {s.name} {s.id === meId && <span className="text-sm text-stone-400">(bạn)</span>}
            </p>
            <p className="text-sm text-stone-500">
              {s.username} · {s.role === "owner" ? "Chủ quán" : "Nhân viên"}
              {!s.active && " · đã khóa"}
            </p>
            <div className="mt-2 flex gap-4 text-sm">
              <button
                className="text-orange-700"
                onClick={() => {
                  const p = prompt(`Mật khẩu mới cho ${s.name} (tối thiểu 6 ký tự)`);
                  if (p) run(() => resetPassword(s.id, p), "Đã đổi mật khẩu");
                }}
              >
                Đổi mật khẩu
              </button>
              {s.id !== meId && (
                <button className={s.active ? "text-red-700" : "text-green-700"} onClick={() => run(() => setStaffActive(s.id, !s.active))}>
                  {s.active ? "Khóa tài khoản" : "Mở khóa"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <form ref={formRef} action={action} className="card space-y-2 p-3">
        <h2 className="font-semibold">Thêm nhân viên</h2>
        <input name="name" className="field" placeholder="Tên (vd: Lan)" required />
        <input name="username" className="field" placeholder="Tên đăng nhập (vd: lan)" autoCapitalize="none" required />
        <input name="password" className="field" placeholder="Mật khẩu (tối thiểu 6 ký tự)" type="password" autoComplete="new-password" required />
        <select name="role" className="field" defaultValue="staff">
          <option value="staff">Nhân viên (gọi món, thanh toán)</option>
          <option value="owner">Chủ quán (xem doanh thu, sửa thực đơn)</option>
        </select>
        {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
        {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
        <button className="btn-primary w-full" disabled={adding}>
          {adding ? "Đang thêm..." : "Thêm"}
        </button>
      </form>
    </div>
  );
}
