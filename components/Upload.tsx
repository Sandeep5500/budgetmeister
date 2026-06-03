"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";

type Result = {
  filename: string;
  period?: string;
  parsed?: number;
  inserted?: number;
  dup?: number;
  alreadyIngested?: boolean;
  error?: string;
};

export function Upload() {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function upload(files: FileList | File[]) {
    if (!files || (files as FileList).length === 0) return;
    setBusy(true);
    setResults([]);
    const form = new FormData();
    for (const f of Array.from(files)) form.append("files", f);
    const res = await fetch("/api/ingest", { method: "POST", body: form });
    const data = await res.json();
    setResults(data.results || [{ filename: "(server)", error: data.error }]);
    setBusy(false);
    router.refresh();
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={`glass glow-border rounded-2xl p-10 text-center cursor-pointer transition-all ${
          drag ? "scale-[1.01] shadow-glow" : ""
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          hidden
          onChange={(e) => e.target.files && upload(e.target.files)}
        />
        <div className="text-5xl mb-3">{busy ? "🛰️" : "📡"}</div>
        <div className="text-lg font-medium">
          {busy ? "Decoding signal..." : "Drop Chase statement PDFs here"}
        </div>
        <div className="mt-1 text-sm text-white/60">
          or click to browse — multiple files supported
        </div>
      </div>

      {results.length > 0 && (
        <ul className="mt-4 space-y-2 text-sm">
          {results.map((r, i) => (
            <li key={i} className="glass rounded-lg px-4 py-3 flex items-center justify-between">
              <div className="font-mono text-white/80 truncate">{r.filename}</div>
              <div className="text-right">
                {r.error ? (
                  <span className="text-neon-rose">⚠ {r.error}</span>
                ) : (
                  <span className="text-neon-lime">
                    {r.alreadyIngested ? "♻︎ " : "✓ "}
                    {r.period} · parsed {r.parsed} · new {r.inserted}
                    {(r.dup ?? 0) > 0 ? ` · dup ${r.dup}` : ""}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
