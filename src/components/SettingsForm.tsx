"use client";

import { useActionState } from "react";
import { saveSettings } from "@/app/actions";
import { BANKS, vietQrUrl } from "@/lib/format";

export function SettingsForm({ settings }: { settings: Record<string, string> }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  const qr = vietQrUrl(settings, 10000, "Thu QR");
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm text-stone-600">
        Tên quán
        <input name="shop_name" className="field mt-1" defaultValue={settings.shop_name} />
      </label>
      <div className="card space-y-3 p-3">
        <p className="font-semibold">Tài khoản nhận chuyển khoản</p>
        <p className="text-sm text-stone-500">Dùng để tạo mã QR có sẵn số tiền khi khách chuyển khoản.</p>
        <label className="block text-sm text-stone-600">
          Ngân hàng
          <select name="bank_bin" className="field mt-1" defaultValue={settings.bank_bin ?? ""}>
            <option value="">Chọn ngân hàng</option>
            {BANKS.map((b) => (
              <option key={b.bin} value={b.bin}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-stone-600">
          Số tài khoản
          <input name="bank_account" className="field mt-1" inputMode="numeric" defaultValue={settings.bank_account} />
        </label>
        <label className="block text-sm text-stone-600">
          Tên chủ tài khoản (không dấu)
          <input name="bank_account_name" className="field mt-1 uppercase" defaultValue={settings.bank_account_name} />
        </label>
      </div>
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Đang lưu..." : "Lưu"}
      </button>
      {qr && (
        <div className="card p-3 text-center">
          <p className="mb-2 text-sm text-stone-600">
            Mã QR thử (10.000đ). Quét bằng app ngân hàng để kiểm tra đúng tên và số tài khoản, không cần chuyển.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Mã QR thử" className="mx-auto w-full max-w-xs" />
        </div>
      )}
    </form>
  );
}
