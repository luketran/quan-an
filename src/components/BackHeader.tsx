import Link from "next/link";

export function BackHeader({ title, href = "/manage" }: { title: string; href?: string }) {
  return (
    <header className="mb-3 flex items-center gap-2">
      <Link href={href} className="rounded-lg px-2 py-1 text-2xl leading-none" aria-label="Quay lại">‹</Link>
      <h1 className="display text-[30px] font-black uppercase">{title}</h1>
    </header>
  );
}
