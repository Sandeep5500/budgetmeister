"use client";
import { useState } from "react";
import { ALL_CATEGORIES, CATEGORY_COLORS, type Category } from "@/lib/types";
import { useRouter } from "next/navigation";

export function CategoryPill({ merchant, category, editable = true }: { merchant: string; category: Category; editable?: boolean }) {
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState<Category>(category);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const color = CATEGORY_COLORS[cur];

  async function pick(c: Category) {
    if (c === cur) { setOpen(false); return; }
    setSaving(true);
    setCur(c);
    setOpen(false);
    await fetch("/api/category", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ merchant, category: c }),
    });
    setSaving(false);
    router.refresh();
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        disabled={!editable || saving}
        onClick={() => setOpen((v) => !v)}
        className="pill text-white/90"
        style={{ backgroundColor: `${color}22`, borderColor: `${color}55` }}
      >
        <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: color }} />
        {cur}
        {editable && <span className="ml-1 text-white/40">▾</span>}
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-44 max-h-72 overflow-auto glass rounded-lg p-1 text-xs shadow-2xl">
          {ALL_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => pick(c)}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-white/10 text-left"
            >
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: CATEGORY_COLORS[c] }} />
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
