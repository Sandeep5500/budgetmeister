import Link from "next/link";
import { Upload } from "@/components/Upload";
import { listStatements, listTransactions, distinctMonths } from "@/lib/db";
import { SPENDING_CATEGORIES } from "@/lib/types";
import { spendByCategoryByMonth } from "@/lib/queries";

export const dynamic = "force-dynamic";

function fmtMoney(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export default function Home() {
  const statements = listStatements();
  const months = distinctMonths();
  const txns = listTransactions();

  // Sum the *redistributed* per-month per-category totals so the home tile
  // matches what Orbit shows (Zelle-inflow paybacks already deducted from the
  // top 2 categories of each month).
  const { months: spendMonths, series: spendSeries } = spendByCategoryByMonth();
  let totalSpending = 0;
  for (const cat of SPENDING_CATEGORIES) {
    for (let i = 0; i < spendMonths.length; i++) totalSpending += spendSeries[cat][i] ?? 0;
  }
  const totalIncome = txns
    .filter((t) => t.category === "Income")
    .reduce((s, t) => s + t.amount, 0);
  // "Real" inflows exclude peer Zelles (which net out as reimbursements).
  // Non-Zelle transfers in (e.g. inbound wires) still count.
  const totalTransfersIn = txns
    .filter((t) => t.category === "Transfers" && t.amount > 0 && t.type !== "zelle_in")
    .reduce((s, t) => s + t.amount, 0);
  const peerZelleNet = txns
    .filter((t) => t.type === "zelle_in" || t.type === "zelle_out")
    .reduce((s, t) => s + t.amount, 0);

  const planets = [
    { href: "/control-center", emoji: "🎛️", label: "Control Center", desc: "Spending trends + monthly breakdown", color: "from-violet-500/30 to-indigo-700/20" },
    { href: "/subscriptions", emoji: "💳", label: "Subscriptions", desc: "Active + past recurring charges", color: "from-cyan-500/30 to-blue-700/20" },
    { href: "/trajectory", emoji: "☄️", label: "Trajectory", desc: "Savings opportunities", color: "from-amber-500/30 to-rose-700/20" },
  ];

  return (
    <div className="space-y-10">
      <section className="text-center pt-8 pb-4">
        <h1 className="text-5xl md:text-6xl font-bold tracking-tight">
          <span className="text-gradient">Plot the trajectory</span>
          <br />
          <span className="text-white">of your finances</span>
        </h1>
        <p className="mt-4 text-white/60 text-lg max-w-2xl mx-auto">
          Drop a Chase statement PDF. We&apos;ll chart where your money orbits, where it leaks, and what
          gravitational pull is keeping you from saving.
        </p>
      </section>

      <section className="max-w-2xl mx-auto">
        <Upload />
      </section>

      {months.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
          <div className="glass rounded-xl p-5">
            <div className="text-xs uppercase tracking-widest text-white/50">Months on record</div>
            <div className="mt-2 text-3xl font-bold text-gradient">{months.length}</div>
            <div className="mt-1 text-xs text-white/40">{months[0]} → {months[months.length - 1]}</div>
          </div>
          <div className="glass rounded-xl p-5">
            <div className="text-xs uppercase tracking-widest text-white/50">Total spending</div>
            <div className="mt-2 text-3xl font-bold text-neon-pink">{fmtMoney(totalSpending)}</div>
            <div className="mt-1 text-xs text-white/40">across {txns.filter((t) => t.amount < 0 && (SPENDING_CATEGORIES as readonly string[]).includes(t.category)).length} purchases</div>
          </div>
          <div className="glass rounded-xl p-5">
            <div className="text-xs uppercase tracking-widest text-white/50">Inflows</div>
            <div className="mt-2 text-3xl font-bold text-neon-lime">{fmtMoney(totalIncome + totalTransfersIn)}</div>
            <div className="mt-1 text-xs text-white/40">income + wires (peer Zelles excluded)</div>
            {peerZelleNet !== 0 && (
              <div className="mt-2 text-xs text-neon-cyan font-mono" title="Σ Zelle in - Σ Zelle out across all months. Reimbursements net out here instead of inflating income.">
                Peer Zelle net: {peerZelleNet > 0 ? "+" : ""}{fmtMoney(peerZelleNet)}
              </div>
            )}
          </div>
        </section>
      )}

      {months.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl mx-auto">
          {planets.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className={`glass glow-border rounded-2xl p-6 group hover:-translate-y-1 transition-all bg-gradient-to-br ${p.color}`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-3xl mb-2">{p.emoji}</div>
                  <div className="text-2xl font-bold">{p.label}</div>
                  <div className="text-white/60 text-sm mt-1">{p.desc}</div>
                </div>
                <div className="text-white/40 group-hover:text-white group-hover:translate-x-1 transition-all">→</div>
              </div>
            </Link>
          ))}
        </section>
      )}

      {statements.length > 0 && (
        <section className="max-w-4xl mx-auto">
          <h2 className="text-sm uppercase tracking-widest text-white/40 mb-3">Statements decoded</h2>
          <ul className="space-y-2">
            {statements.map((s) => (
              <li key={s.id} className="glass rounded-lg px-4 py-3 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium">{s.period_start} → {s.period_end}</div>
                  <div className="text-xs text-white/50 font-mono">{s.filename}</div>
                </div>
                <div className="text-right">
                  <div className="text-white/60">{s.txn_count} txns</div>
                  <div className="text-xs text-white/40">end balance {fmtMoney(s.ending_balance)}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
