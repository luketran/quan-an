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
      className="flex aspect-square flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 text-stone-500 active:bg-stone-200"
    >
      <span className="text-3xl leading-none">+</span>
      <span className="text-sm">{pending ? "Đang thêm..." : "Thêm bàn"}</span>
    </button>
  );
}
