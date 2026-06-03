import Link from "next/link";
import { savingsOpportunities, spendByCategoryByMonth } from "@/lib/queries";
import { CATEGORY_COLORS } from "@/lib/types";

export const dynamic = "force-dynamic";

function fmt(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function ymToLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export default function TrajectoryPage() {
  const { latestMonth, opportunities, totalSaveable } = savingsOpportunities();
  const { months, series } = spendByCategoryByMonth();

  if (!latestMonth) {
    return (
      <div className="text-center py-20">
        <div className="text-5xl mb-4">☄️</div>
        <h1 className="text-2xl font-bold">No trajectory plotted</h1>
        <p className="text-white/60 mt-2">
          <Link href="/" className="underline">Upload a statement</Link>. Best with 3+ months — the comet&apos;s tail is
          where the savings hide.
        </p>
      </div>
    );
  }

  const haveBaseline = months.length >= 2;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">☄️ Trajectory</h1>
          <p className="text-white/60 text-sm">
            {haveBaseline
              ? `Where ${ymToLabel(latestMonth)} drifts off course vs. your prior average`
              : `Top spending in ${ymToLabel(latestMonth)} — upload more months for over-baseline detection`}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-widest text-white/40">Potential monthly save</div>
          <div className="text-2xl font-bold text-neon-lime">{fmt(totalSaveable)}</div>
          <div className="text-xs text-white/40">≈ {fmt(totalSaveable * 12)} per year</div>
        </div>
      </div>

      {opportunities.length === 0 && (
        <div className="glass rounded-2xl p-10 text-center">
          <div className="text-5xl mb-3">🌟</div>
          <div className="text-lg font-semibold">No categories are above your prior baseline</div>
          <div className="text-white/60 text-sm mt-1">
            You&apos;re flying steady. Either you held the line this month, or there isn&apos;t enough history yet.
          </div>
        </div>
      )}

      <div className="space-y-3">
        {opportunities.map((o, i) => {
          const color = CATEGORY_COLORS[o.category];
          const overPct = o.avgPrior > 0 ? (o.overBy / o.avgPrior) * 100 : 100;
          return (
            <div key={o.category} className="glass rounded-2xl p-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <div className="text-3xl shrink-0">{i === 0 ? "🚨" : i === 1 ? "⚠️" : "📍"}</div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded-full" style={{ background: color }} />
                      <h3 className="text-lg font-semibold">{o.category}</h3>
                    </div>
                    <div className="mt-2 text-sm">
                      {haveBaseline ? (
                        <>
                          <span className="font-mono text-white">{fmt(o.latestAmount)}</span>{" "}
                          this month
                          {" "}vs.{" "}
                          <span className="font-mono text-white/70">{fmt(o.avgPrior)}</span>{" "}
                          monthly average
                          {" — "}
                          <span style={{ color }}>{overPct.toFixed(0)}% over</span>
                        </>
                      ) : (
                        <>
                          <span className="font-mono text-white">{fmt(o.latestAmount)}</span>{" "}
                          spent — once you have a few months of history, we&apos;ll surface deviations vs. your average.
                        </>
                      )}
                    </div>
                    {haveBaseline && (
                      <div className="mt-2 text-sm text-neon-lime">
                        Returning to average saves <span className="font-bold">{fmt(o.saveIfMedian)}</span> this month
                        {" ≈ "}
                        <span className="font-bold">{fmt(o.saveIfMedian * 12)}/year</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs uppercase tracking-widest text-white/40">Over by</div>
                  <div className="text-2xl font-mono font-bold" style={{ color }}>+{fmt(o.overBy)}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
