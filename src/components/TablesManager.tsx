"use client";

import { useTransition } from "react";
import { deleteTable, saveTable } from "@/app/actions";

export function TablesManager({ tables }: { tables: { id: number; name: string; busy: boolean }[] }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      try {
        await fn();
      } catch (e) {
        alert(e instanceof Error ? e.message : "Có lỗi");
      }
    });
  return (
    <div className={pending ? "opacity-70" : ""}>
      <button
        className="btn-primary mb-3 w-full"
        onClick={() => {
          const n = prompt("Tên bàn mới", `Bàn ${tables.length + 1}`);
          if (n?.trim()) run(() => saveTable(null, n));
        }}
      >
        + Thêm bàn
      </button>
      <ul className="card divide-y divide-stone-100">
        {tables.length === 0 && <li className="p-4 text-center text-stone-500">Chưa có bàn</li>}
        {tables.map((t) => (
          <li key={t.id} className="flex items-center gap-3 p-3">
            <span className="flex-1 font-medium">
              {t.name} {t.busy && <span className="text-sm font-normal text-orange-700">· đang có khách</span>}
            </span>
            <button
              className="text-sm text-orange-700"
              onClick={() => {
                const n = prompt("Đổi tên bàn", t.name);
                if (n?.trim()) run(() => saveTable(t.id, n));
              }}
            >
              Đổi tên
            </button>
            <button
              className="text-sm text-red-700 disabled:opacity-40"
              disabled={t.busy}
              onClick={() => confirm(`Xóa ${t.name}?`) && run(() => deleteTable(t.id))}
            >
              Xóa
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
