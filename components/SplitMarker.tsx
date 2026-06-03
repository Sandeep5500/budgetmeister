"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  txnId: string;
  fullAmount: number;       // absolute, positive
  effectiveAmount: number | null; // absolute share if overridden, else null
}

function fmt2(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

export function SplitMarker({ txnId, fullAmount, effectiveAmount }: Props) {
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState<string>(effectiveAmount != null ? effectiveAmount.toFixed(2) : "");
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  const isSplit = effectiveAmount != null;

  async function save() {
    const n = parseFloat(share);
    if (isNaN(n) || n <= 0) return;
    setSaving(true);
    await fetch("/api/split", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txnId, myShare: n }),
    });
    setSaving(false);
    setOpen(false);
    router.refresh();
  }

  async function clear() {
    setSaving(true);
    await fetch("/api/split", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txnId, myShare: null }),
    });
    setSaving(false);
    setOpen(false);
    setShare("");
    router.refresh();
  }

  return (
    <div className="relative inline-flex items-center gap-2">
      {isSplit ? (
        <>
          <span className="text-xs text-white/40 line-through font-mono">{fmt2(fullAmount)}</span>
          <span className="text-sm text-neon-violet font-mono font-semibold">{fmt2(effectiveAmount!)}</span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="pill"
            style={{ backgroundColor: "rgba(167, 128, 255, 0.18)", borderColor: "rgba(167, 128, 255, 0.6)", color: "#a780ff" }}
            title="Click to edit your share"
          >
            ◐ Split
          </button>
        </>
      ) : (
        <>
          <span className="font-mono text-sm text-white/90">{fmt2(fullAmount)}</span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-white/30 hover:text-white/80 transition-colors text-xs"
            title="Mark as split"
          >
            ◐
          </button>
        </>
      )}

      {open && (
        <div className="absolute z-30 right-0 top-full mt-1 glass rounded-lg p-3 shadow-2xl w-56 text-xs">
          <div className="text-white/60 mb-2">
            Full charge: <span className="font-mono">{fmt2(fullAmount)}</span>
          </div>
          <label className="block">
            <span className="text-white/80">Your share ($)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={share}
              onChange={(e) => setShare(e.target.value)}
              placeholder="125.00"
              autoFocus
              className="mt-1 w-full bg-white/5 rounded px-2 py-1 font-mono text-sm border border-white/10 focus:border-neon-violet focus:outline-none"
            />
          </label>
          <div className="mt-2 flex items-center justify-between gap-2">
            {isSplit ? (
              <button onClick={clear} disabled={saving} className="text-neon-rose hover:underline text-xs">
                Clear override
              </button>
            ) : (
              <button onClick={() => setOpen(false)} className="text-white/50 hover:text-white text-xs">Cancel</button>
            )}
            <button
              onClick={save}
              disabled={saving || !share}
              className="btn text-xs px-3 py-1"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
