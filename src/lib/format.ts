export const fmt = (n: number) => new Intl.NumberFormat("vi-VN").format(Math.round(n || 0)) + "đ";

export type OrderType = "dine_in" | "takeaway" | "delivery";

export const TYPE_LABEL: Record<OrderType, string> = {
  dine_in: "Tại bàn",
  takeaway: "Mang về",
  delivery: "Giao hàng",
};

export const METHOD_LABEL: Record<string, string> = {
  cash: "Tiền mặt",
  transfer: "Chuyển khoản",
};

/** Today's date (YYYY-MM-DD) in Vietnam time. */
export function vnToday(offsetDays = 0) {
  const d = new Date(Date.now() + 7 * 3600_000 + offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
}

export function vnTime(ts: string | Date) {
  return new Date(ts).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export function vnDateTime(ts: string | Date) {
  return new Date(ts).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export function minutesSince(ts: string | Date) {
  return Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 60000));
}

export function orderTitle(o: { type: string; id: number; table_name?: string | null }) {
  if (o.type === "dine_in") return o.table_name || "Tại bàn";
  return `${TYPE_LABEL[o.type as OrderType]} #${o.id}`;
}

export const BANKS: { bin: string; name: string }[] = [
  { bin: "970436", name: "Vietcombank" },
  { bin: "970415", name: "VietinBank" },
  { bin: "970418", name: "BIDV" },
  { bin: "970405", name: "Agribank" },
  { bin: "970407", name: "Techcombank" },
  { bin: "970422", name: "MB Bank" },
  { bin: "970416", name: "ACB" },
  { bin: "970432", name: "VPBank" },
  { bin: "970423", name: "TPBank" },
  { bin: "970403", name: "Sacombank" },
  { bin: "970441", name: "VIB" },
  { bin: "970443", name: "SHB" },
  { bin: "970437", name: "HDBank" },
  { bin: "970448", name: "OCB" },
  { bin: "970426", name: "MSB" },
  { bin: "970440", name: "SeABank" },
  { bin: "970431", name: "Eximbank" },
  { bin: "970449", name: "LPBank" },
  { bin: "970428", name: "Nam A Bank" },
  { bin: "970409", name: "Bac A Bank" },
  { bin: "970454", name: "Bản Việt (Timo)" },
  { bin: "970412", name: "PVcomBank" },
  { bin: "970452", name: "KienlongBank" },
];

export function vietQrUrl(s: Record<string, string>, amount: number, info: string) {
  if (!s.bank_bin || !s.bank_account) return null;
  const p = new URLSearchParams({ amount: String(amount), addInfo: info });
  if (s.bank_account_name) p.set("accountName", s.bank_account_name);
  return `https://img.vietqr.io/image/${s.bank_bin}-${encodeURIComponent(s.bank_account)}-compact2.png?${p}`;
}

/** Time since a timestamp, short: "8′", "1g05", "2 ngày". */
export function elapsed(ts: string | Date) {
  const m = minutesSince(ts);
  if (m < 60) return `${m}′`;
  if (m < 24 * 60) return `${Math.floor(m / 60)}g${String(m % 60).padStart(2, "0")}`;
  return `${Math.floor(m / (24 * 60))} ngày`;
}
