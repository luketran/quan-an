"use client";

import { useState, useTransition } from "react";
import { deleteCategory, deleteMenuItem, saveCategory, saveMenuItem, toggleAvailable } from "@/app/actions";
import { fmt } from "@/lib/format";

type Cat = { id: number; name: string };
type Item = { id: number; name: string; price: number; category_id: number | null; available: boolean };

export function MenuManager({ categories, items, isOwner }: { categories: Cat[]; items: Item[]; isOwner: boolean }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const run = (fn: () => Promise<unknown>) => start(async () => { try { await fn(); } catch (e) { alert(e instanceof Error ? e.message : "Có lỗi"); } });

  const groups: { cat: Cat | null; items: Item[] }[] = [
    ...categories.map((c) => ({ cat: c, items: items.filter((i) => i.category_id === c.id) })),
    { cat: null, items: items.filter((i) => !i.category_id || !categories.some((c) => c.id === i.category_id)) },
  ].filter((g) => g.cat || g.items.length);

  return (
    <div className={pending ? "opacity-70" : ""}>
      {isOwner && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button className="btn-primary" onClick={() => setEditing("new")}>+ Thêm món</button>
          <button
            className="btn-ghost"
            onClick={() => {
              const n = prompt("Tên nhóm món mới (vd: Cơm, Bún, Nước uống)");
              if (n?.trim()) run(() => saveCategory(null, n));
            }}
          >
            + Thêm nhóm
          </button>
        </div>
      )}

      {items.length === 0 && (
        <p className="card p-4 text-center text-stone-500">
          Chưa có món nào. {isOwner ? "Bấm “Thêm món” để bắt đầu." : "Nhờ chủ quán thêm món."}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.cat?.id ?? "none"} className="mb-4">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="font-semibold text-stone-600">{g.cat?.name ?? "Chưa có nhóm"}</h2>
            {isOwner && g.cat && (
              <div className="flex gap-3 text-sm">
                <button
                  className="text-orange-700"
                  onClick={() => {
                    const n = prompt("Đổi tên nhóm", g.cat!.name);
                    if (n?.trim()) run(() => saveCategory(g.cat!.id, n));
                  }}
                >
                  Đổi tên
                </button>
                <button
                  className="text-red-700"
                  onClick={() => confirm(`Xóa nhóm “${g.cat!.name}”? Các món trong nhóm vẫn giữ lại.`) && run(() => deleteCategory(g.cat!.id))}
                >
                  Xóa
                </button>
              </div>
            )}
          </div>
          {g.items.length === 0 ? (
            <p className="text-sm text-stone-400">Chưa có món</p>
          ) : (
            <ul className="card divide-y divide-stone-100">
              {g.items.map((it) => (
                <li key={it.id} className="flex items-center gap-2 p-3">
                  <button className="min-w-0 flex-1 text-left" disabled={!isOwner} onClick={() => setEditing(it)}>
                    <p className={`font-medium ${!it.available ? "text-stone-400 line-through" : ""}`}>{it.name}</p>
                    <p className="text-sm text-stone-500">{fmt(it.price)}</p>
                  </button>
                  <button
                    onClick={() => run(() => toggleAvailable(it.id))}
                    className={`rounded-full px-3 py-1 text-sm font-medium ${it.available ? "bg-green-100 text-green-800" : "bg-stone-200 text-stone-600"}`}
                  >
                    {it.available ? "Còn" : "Hết"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {editing && (
        <ItemForm
          item={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSave={(data) => {
            const id = editing === "new" ? null : editing.id;
            setEditing(null);
            run(() => saveMenuItem(id, data));
          }}
          onDelete={
            editing === "new"
              ? undefined
              : () => {
                  const id = editing.id;
                  if (!confirm(`Xóa món “${editing.name}”?`)) return;
                  setEditing(null);
                  run(() => deleteMenuItem(id));
                }
          }
        />
      )}
    </div>
  );
}

function ItemForm({
  item,
  categories,
  onClose,
  onSave,
  onDelete,
}: {
  item: Item | null;
  categories: Cat[];
  onClose: () => void;
  onSave: (d: { name: string; price: number; category_id: number | null }) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item?.price ?? 0);
  const [cat, setCat] = useState<number | null>(item?.category_id ?? categories[0]?.id ?? null);
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={onClose}>
      <form
        className="mx-auto w-full max-w-2xl space-y-3 rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave({ name, price, category_id: cat });
        }}
      >
        <h2 className="text-lg font-bold">{item ? "Sửa món" : "Thêm món"}</h2>
        <input className="field" placeholder="Tên món" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        <label className="block text-sm text-stone-600">
          Giá (đ)
          <input
            className="field mt-1"
            inputMode="numeric"
            placeholder="vd: 35000"
            value={price ? new Intl.NumberFormat("vi-VN").format(price) : ""}
            onChange={(e) => setPrice(Number(e.target.value.replace(/\D/g, "")))}
          />
        </label>
        {categories.length > 0 && (
          <label className="block text-sm text-stone-600">
            Nhóm
            <select className="field mt-1" value={cat ?? ""} onChange={(e) => setCat(e.target.value ? Number(e.target.value) : null)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
              <option value="">Không có nhóm</option>
            </select>
          </label>
        )}
        <div className="flex gap-2">
          {onDelete && <button type="button" className="btn-danger" onClick={onDelete}>Xóa</button>}
          <button type="button" className="btn-ghost flex-1" onClick={onClose}>Hủy</button>
          <button className="btn-primary flex-1">Lưu</button>
        </div>
      </form>
    </div>
  );
}
