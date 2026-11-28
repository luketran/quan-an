"use client";

import { useTransition } from "react";
import { saveTable } from "@/app/actions";

export function AddTableTile({ nextName }: { nextName: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const name = prompt("Tên bàn mới", nextName);
        if (name?.trim()) start(() => saveTable(null, name).catch((e) => alert(e.message)));
      }}
      className="flex h-[100px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-mute active:bg-white/5"
    >
      <span className="text-2xl leading-none">+</span>
      <span className="text-sm">{pending ? "Đang thêm..." : "Thêm bàn"}</span>
    </button>
  );
}
