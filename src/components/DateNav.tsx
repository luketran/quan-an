"use client";

import { useRouter } from "next/navigation";

export function DateNav({ date, basePath }: { date: string; basePath: string }) {
  const router = useRouter();
  const go = (d: string) => router.push(`${basePath}?date=${d}`);
  const shift = (n: number) => {
    const d = new Date(date + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    go(d.toISOString().slice(0, 10));
  };
  return (
    <div className="flex items-center gap-2">
      <button className="btn-ghost px-3" onClick={() => shift(-1)} aria-label="Ngày trước">‹</button>
      <input type="date" className="field min-w-0" value={date} onChange={(e) => e.target.value && go(e.target.value)} />
      <button className="btn-ghost px-3" onClick={() => shift(1)} aria-label="Ngày sau">›</button>
    </div>
  );
}
