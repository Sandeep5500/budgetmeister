import Link from "next/link";
import { detectRecurringGrouped, ACTIVE_WINDOW_DAYS, type RecurringHit } from "@/lib/queries";
import { CATEGORY_COLORS, SUBSCRIPTION_TYPE_COLORS } from "@/lib/types";

export const dynamic = "force-dynamic";

function fmt(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function Hit({ h, dim = false }: { h: RecurringHit; dim?: boolean }) {
  const trendIcon = h.amountTrend === "rising" ? "▲" : h.amountTrend === "falling" ? "▼" : "▸";
  const trendColor = h.amountTrend === "rising" ? "#ff6b8a" : h.amountTrend === "falling" ? "#9fff5b" : "#a0a0c0";
  const catColor = CATEGORY_COLORS[h.category];
  const subColor = SUBSCRIPTION_TYPE_COLORS[h.subscriptionType];
  return (
    <div className={`glass rounded-2xl p-4 hover:bg-white/5 transition-colors ${dim ? "opacity-70" : ""}`}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg font-semibold truncate">{h.merchant}</h3>
            <span
              className="pill"
              style={{ backgroundColor: `${catColor}22`, borderColor: `${catColor}55`, color: catColor }}
            >
              {h.category}
            </span>
            <span
              className="pill"
              style={{
                backgroundColor: h.source === "chase-tagged" ? "rgba(79,227,255,0.15)" : "rgba(167,128,255,0.15)",
                borderColor: h.source === "chase-tagged" ? "rgba(79,227,255,0.55)" : "rgba(167,128,255,0.55)",
                color: h.source === "chase-tagged" ? "#4fe3ff" : "#a780ff",
              }}
            >
              {h.source === "chase-tagged" ? "Chase-tagged" : "Inferred"}
            </span>
            {!h.isActive && (
              <span className="pill" style={{ backgroundColor: "rgba(160,160,192,0.15)", borderColor: "rgba(160,160,192,0.4)", color: "#a0a0c0" }}>
                Last seen {h.daysSinceLastSeen}d ago
              </span>
            )}
          </div>
          <div className="mt-2 text-xs text-white/50 font-mono">
            {h.occurrences.length} occurrence{h.occurrences.length === 1 ? "" : "s"} ·
            {" "}{h.occurrences[0].date} → {h.lastSeen}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-mono font-bold" style={{ color: subColor }}>
            {fmt(h.monthlyAmount)}<span className="text-white/40 text-sm font-normal">/mo</span>
          </div>
          <div className="text-xs" style={{ color: trendColor }}>
            {trendIcon} {h.amountTrend === "stable" ? "stable" : h.amountTrend === "rising" ? "rising" : "falling"}
            {h.priorAmount && h.amountTrend !== "stable" && (
              <> · {fmt(h.priorAmount)} → {fmt(h.latestAmount)}</>
            )}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {h.occurrences.map((o, i) => (
          <span key={i} className="text-xs font-mono px-2 py-0.5 rounded bg-white/5 text-white/70">
            {o.date.slice(5)} · {fmt(o.amount)}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SignalsPage() {
  const { activeGroups, pastHits, monthlyTotalActive, monthlyTotalPast, latestTxnDate } = detectRecurringGrouped();
  const yearlyTotal = monthlyTotalActive * 12;

  if (activeGroups.length === 0 && pastHits.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="text-5xl mb-4">💳</div>
        <h1 className="text-2xl font-bold">No subscriptions detected</h1>
        <p className="text-white/60 mt-2">
          <Link href="/" className="underline">Upload at least one statement</Link>. Recurring detection improves
          dramatically with 2+ months of data.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">💳 Subscriptions</h1>
          <p className="text-white/60 text-sm">
            Active subscriptions first · &ldquo;active&rdquo; = seen within {ACTIVE_WINDOW_DAYS}d of {latestTxnDate}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-widest text-white/40">Currently subscribed</div>
          <div className="text-2xl font-bold text-neon-cyan">
            {fmt(monthlyTotalActive)}<span className="text-white/40 text-sm font-normal"> / mo</span>
          </div>
          <div className="text-xs text-white/40">≈ {fmt(yearlyTotal)} / year</div>
        </div>
      </div>

      {/* Active subscription-type summary strip */}
      {activeGroups.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {activeGroups.map((g) => {
            const color = SUBSCRIPTION_TYPE_COLORS[g.type];
            return (
              <a
                key={g.type}
                href={`#sub-${encodeURIComponent(g.type)}`}
                className="glass rounded-lg p-3 hover:bg-white/5 transition-colors"
                style={{ borderLeft: `3px solid ${color}` }}
              >
                <div className="text-xs uppercase tracking-widest" style={{ color }}>{g.type}</div>
                <div className="mt-1 text-lg font-mono font-bold">{fmt(g.monthlyTotal)}<span className="text-white/40 text-xs font-normal">/mo</span></div>
                <div className="text-xs text-white/50">{g.hits.length} merchant{g.hits.length === 1 ? "" : "s"}</div>
              </a>
            );
          })}
        </div>
      )}

      {/* Active per-type sections */}
      {activeGroups.map((g) => {
        const color = SUBSCRIPTION_TYPE_COLORS[g.type];
        return (
          <section key={g.type} id={`sub-${encodeURIComponent(g.type)}`} className="space-y-3 pt-2">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <span className="inline-block w-3 h-3 rounded-full" style={{ background: color }} />
                {g.type}
              </h2>
              <div className="text-sm text-white/60 font-mono">
                {fmt(g.monthlyTotal)}<span className="text-white/40">/mo</span>
              </div>
            </div>
            {g.hits.map((h) => <Hit key={h.merchant} h={h} />)}
          </section>
        );
      })}

      {/* Past / likely-cancelled section */}
      {pastHits.length > 0 && (
        <details className="space-y-3 pt-6">
          <summary className="cursor-pointer list-none">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h2 className="text-xl font-semibold flex items-center gap-2 text-white/70">
                <span className="text-xl">💤</span>
                Past / likely cancelled
                <span className="text-xs text-white/40 font-normal">— click to expand</span>
              </h2>
              <div className="text-sm text-white/50 font-mono">
                {pastHits.length} merchant{pastHits.length === 1 ? "" : "s"} · was {fmt(monthlyTotalPast)}/mo
              </div>
            </div>
          </summary>
          <div className="mt-3 space-y-3">
            {pastHits.map((h) => <Hit key={h.merchant} h={h} dim />)}
          </div>
        </details>
      )}
    </div>
  );
}
