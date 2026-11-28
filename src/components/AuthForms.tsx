"use client";

import { useActionState } from "react";
import { login, setupOwner } from "@/app/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-3">
      <input name="username" className="field" placeholder="Tên đăng nhập" autoCapitalize="none" autoComplete="username" required />
      <input name="password" type="password" className="field" placeholder="Mật khẩu" autoComplete="current-password" required />
      {state?.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Đang vào..." : "Đăng nhập"}</button>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState(setupOwner, undefined);
  return (
    <form action={action} className="space-y-3">
      <input name="shop_name" className="field" placeholder="Tên quán (vd: Quán Cơm Bà Ba)" required />
      <input name="name" className="field" placeholder="Tên của bạn" required />
      <input name="username" className="field" placeholder="Tên đăng nhập (vd: chuquan)" autoCapitalize="none" required />
      <input name="password" type="password" className="field" placeholder="Mật khẩu (tối thiểu 6 ký tự)" autoComplete="new-password" required />
      {state?.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Đang tạo..." : "Tạo quán"}</button>
    </form>
  );
}
