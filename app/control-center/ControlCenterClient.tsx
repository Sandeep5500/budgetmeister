"use client";
import { useMemo, useState, useEffect } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  BarChart, Bar, Cell, LabelList,
} from "recharts";
import {
  CATEGORY_COLORS, MAIN_CATEGORY_COLORS, ALL_MAIN_CATEGORIES, CATEGORY_TO_MAIN,
  type Category, type MainCategory, SPENDING_CATEGORIES,
} from "@/lib/types";
import { CategoryPill } from "@/components/CategoryPill";
import { SplitMarker } from "@/components/SplitMarker";

export interface MerchantSummary { merchant: string; total: number; count: number }
export interface CategorySummary { category: Category; total: number; count: number; merchants: MerchantSummary[] }
export interface MainCategorySummary { main: MainCategory; total: number; count: number; subs: { category: Category; total: number; count: number }[] }
export interface TxnLite {
  id: string; post_date: string; merchant: string;
  amount: number;                  // original signed Chase amount
  effective_amount: number | null; // signed override if user marked as split
  category: Category;
}

interface Props {
  months: string[];
  series: Record<Category, number[]>;
  mainSeries: Record<MainCategory, number[]>;
  monthData: Record<string, {
    categories: CategorySummary[];
    mainCategories: MainCategorySummary[];
    totalSpend: number;
    zelleRedist: { inflows: number; appliedTo: Category[]; perCatSubtraction: number };
    txns: TxnLite[];
  }>;
}

function fmt(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
function fmt2(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}
function ymToLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}
function ymToFullLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
// "2026-05-11" → "11 May"
function dateToDayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// Recharts tooltip styling shared across charts so the contents are readable
// against our dark theme (default item text is black).
const tooltipContentStyle = {
  background: "rgba(13,8,32,0.95)",
  border: "1px solid rgba(167,128,255,0.4)",
  borderRadius: 8,
  color: "rgba(255,255,255,0.92)",
} as const;
const tooltipItemStyle = { color: "rgba(255,255,255,0.92)" } as const;
const tooltipLabelStyle = { color: "rgba(255,255,255,0.65)" } as const;

// Custom tooltip for the multi-series trend chart: sorts the payload items by
// value descending so the dominant category for that month surfaces at the
// top, instead of always rendering in the fixed series-declaration order
// (which is misleading when one category dwarfs another for a specific point).
function SortedTrendTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; dataKey?: string }[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const items = payload
    .filter((p) => typeof p.value === "number" && p.value > 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  if (items.length === 0) return null;
  return (
    <div style={tooltipContentStyle} className="px-3 py-2 text-xs">
      {label && <div style={tooltipLabelStyle} className="font-semibold mb-1">{label}</div>}
      <div className="space-y-0.5">
        {items.map((p, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: p.color }} />
              <span style={{ color: "rgba(255,255,255,0.92)" }}>{p.name}</span>
            </span>
            <span className="font-mono" style={{ color: "rgba(255,255,255,0.92)" }}>
              {(p.value as number).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

type ViewMode = "main" | "sub";
type SortMode = "date_desc" | "date_asc" | "amount_desc" | "amount_asc" | "category";
type ActiveFilter =
  | { kind: "cat"; value: Category; label: string; color: string }
  | { kind: "main"; value: MainCategory; label: string; color: string }
  | null;

export function ControlCenterClient({ months, series, mainSeries, monthData }: Props) {
  const [view, setView] = useState<ViewMode>("main");
  const [selectedMonth, setSelectedMonth] = useState<string>(months[months.length - 1]);
  const [filter, setFilter] = useState<ActiveFilter>(null);
  const [sort, setSort] = useState<SortMode>("date_desc");

  // Bar click handler — filters the txn list to the clicked bucket AND switches
  // sort to amount-desc (always surface the biggest charges first).
  function onBarClick(d: { name: string; color: string; leaf: Category | null }) {
    if (d.leaf) {
      setFilter({ kind: "cat", value: d.leaf, label: d.leaf, color: d.color });
    } else {
      const main = d.name as MainCategory;
      setFilter({ kind: "main", value: main, label: main, color: d.color });
    }
    setSort("amount_desc");
  }

  const subTotals = useMemo(() => {
    return SPENDING_CATEGORIES.map((cat) => ({
      key: cat as string,
      color: CATEGORY_COLORS[cat],
      total: series[cat].reduce((s, v) => s + v, 0),
      latest: series[cat][series[cat].length - 1] ?? 0,
      prior: series[cat].length >= 2 ? series[cat][series[cat].length - 2] : 0,
    })).filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
  }, [series]);

  const mainTotals = useMemo(() => {
    return ALL_MAIN_CATEGORIES
      .filter((m) => m !== "Money Movement" && m !== "Other")
      .map((cat) => ({
        key: cat as string,
        color: MAIN_CATEGORY_COLORS[cat],
        total: mainSeries[cat].reduce((s, v) => s + v, 0),
        latest: mainSeries[cat][mainSeries[cat].length - 1] ?? 0,
        prior: mainSeries[cat].length >= 2 ? mainSeries[cat][mainSeries[cat].length - 2] : 0,
      })).filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
  }, [mainSeries]);

  const activeTotals = view === "main" ? mainTotals : subTotals;
  const [enabled, setEnabled] = useState<Set<string>>(() => new Set(activeTotals.slice(0, 6).map((t) => t.key)));
  const [showTotal, setShowTotal] = useState<boolean>(false);
  useEffect(() => {
    setEnabled(new Set(activeTotals.slice(0, 6).map((t) => t.key)));
  }, [view, activeTotals]);

  const TOTAL_KEY = "__total__";
  const TOTAL_COLOR = "#ffffff";
  // Total = sum of *all* spending categories regardless of view. The same value
  // both ways ensures rent (could be in Rent & Housing OR in Other if you pay
  // via Zelle) and Zelle outflows aren't accidentally dropped from the Total.
  const trendData = months.map((ym, i) => {
    const row: Record<string, number | string> = { month: ymToLabel(ym), _ym: ym };
    if (view === "main") {
      for (const cat of ALL_MAIN_CATEGORIES) row[cat] = mainSeries[cat][i] ?? 0;
    } else {
      for (const cat of SPENDING_CATEGORIES) row[cat] = series[cat][i] ?? 0;
    }
    let total = 0;
    for (const cat of SPENDING_CATEGORIES) total += series[cat][i] ?? 0;
    row[TOTAL_KEY] = total;
    return row;
  });

  const deltas = activeTotals.map((t) => ({
    ...t,
    delta: t.latest - t.prior,
    pct: t.prior > 0 ? (t.latest - t.prior) / t.prior : 0,
  }));
  const latestMonth = months[months.length - 1];
  const priorMonth = months.length >= 2 ? months[months.length - 2] : null;

  // Current-month breakdown (horizontal bar chart — much more readable than treemap).
  const md = monthData[selectedMonth];
  const breakdownData = (view === "main" ? md.mainCategories : md.categories).map((c) => ({
    name: ("main" in c ? c.main : c.category) as string,
    value: c.total,
    color: ("main" in c) ? MAIN_CATEGORY_COLORS[c.main] : CATEGORY_COLORS[c.category],
    leaf: "category" in c ? c.category : null,
  })).filter((c) => c.value > 0);

  // Transactions list — filter + sort. We always rank by the *effective* amount
  // (user's share if split, else full charge) so big real-cost items surface
  // first. Date-only sorts ignore amount.
  const eff = (t: TxnLite) => Math.abs(t.effective_amount ?? t.amount);
  const visibleTxns = useMemo(() => {
    let xs = md.txns.slice();
    if (filter?.kind === "cat") xs = xs.filter((t) => t.category === filter.value);
    else if (filter?.kind === "main") xs = xs.filter((t) => CATEGORY_TO_MAIN[t.category] === filter.value);
    switch (sort) {
      case "date_desc": xs.sort((a, b) => b.post_date.localeCompare(a.post_date)); break;
      case "date_asc": xs.sort((a, b) => a.post_date.localeCompare(b.post_date)); break;
      case "amount_desc": xs.sort((a, b) => eff(b) - eff(a)); break;
      case "amount_asc": xs.sort((a, b) => eff(a) - eff(b)); break;
      case "category":
        // Sort by category, then biggest-effective-amount-first within each.
        xs.sort((a, b) => a.category.localeCompare(b.category) || eff(b) - eff(a));
        break;
    }
    return xs;
  }, [md.txns, filter, sort]);

  // Per-category totals for the "Category (grouped)" view header rows.
  const categoryTotals = useMemo(() => {
    const m = new Map<Category, number>();
    for (const t of visibleTxns) m.set(t.category, (m.get(t.category) ?? 0) + eff(t));
    return m;
  }, [visibleTxns]);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">🎛️ Control Center</h1>
          <p className="text-white/60 text-sm">Spending trends + monthly breakdown</p>
        </div>
        <div className="inline-flex bg-white/5 rounded-full p-0.5 text-xs">
          <button
            onClick={() => setView("main")}
            className={`px-3 py-1.5 rounded-full transition-colors ${view === "main" ? "bg-space-aurora/40 text-white" : "text-white/60 hover:text-white"}`}
          >
            Main categories
          </button>
          <button
            onClick={() => setView("sub")}
            className={`px-3 py-1.5 rounded-full transition-colors ${view === "sub" ? "bg-space-aurora/40 text-white" : "text-white/60 hover:text-white"}`}
          >
            Sub-categories
          </button>
        </div>
      </div>

      {/* === WHAT'S COUNTED — explainer panel === */}
      <details className="glass rounded-2xl p-4 text-sm group">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-base">📊</span>
            <span className="font-medium text-white/90">What&apos;s counted in these totals</span>
          </div>
          <span className="text-xs text-white/40 group-open:hidden">click to expand</span>
          <span className="text-xs text-white/40 hidden group-open:inline">click to collapse</span>
        </summary>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-neon-lime uppercase tracking-widest font-semibold mb-1.5">✓ Included as spending</div>
            <ul className="space-y-0.5 text-white/75">
              <li>• <span className="text-white">Food &amp; Drink</span> — dining, coffee, groceries, alcohol</li>
              <li>• <span className="text-white">Transport</span> — rideshare, transit, gas, travel</li>
              <li>• <span className="text-white">Lifestyle</span> — shopping, entertainment, personal care, health</li>
              <li>• <span className="text-white">Bills &amp; Recurring</span> — subscriptions, utilities, <span className="text-white font-semibold">rent</span></li>
              <li>• <span className="text-white">Money Movement</span> — ATM cash, bank fees</li>
              <li>• <span className="text-white">Other</span> — uncategorized + <span className="italic">Zelle outflows</span> (you paying friends)</li>
            </ul>
          </div>
          <div>
            <div className="text-neon-cyan uppercase tracking-widest font-semibold mb-1.5">↻ Adjusted</div>
            <ul className="space-y-0.5 text-white/75">
              <li>• <span className="text-white">Zelle inflows</span> are split equally and subtracted from the top 2 spending categories each month — heuristic for Splitwise reimbursements.</li>
              <li>• <span className="text-white">Split transactions</span> use your share (the ◐ pill) instead of the full charge.</li>
            </ul>
          </div>
          <div>
            <div className="text-neon-rose uppercase tracking-widest font-semibold mb-1.5">✗ Excluded</div>
            <ul className="space-y-0.5 text-white/75">
              <li>• <span className="text-white">Education</span> — tuition would dominate every chart. Still visible in the transaction list, just not in totals.</li>
              <li>• <span className="text-white">Income</span> — incoming wires, paychecks.</li>
              <li>• <span className="text-white">Transfers in</span> from yourself (savings, etc.).</li>
            </ul>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t border-white/10 text-xs text-white/50">
          The <span className="text-white">Total</span> overlay on the chart sums every &ldquo;included&rdquo; bucket, so rent and Zelle-paid spending are both in there.
        </div>
      </details>

      {/* === TREND CHART (across all months) === */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass rounded-2xl p-4">
          <div className="text-xs uppercase tracking-widest text-white/40 mb-2">
            Spending over time · {months.length} month{months.length === 1 ? "" : "s"}
          </div>
          <div className="h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              {months.length >= 3 ? (
                <LineChart data={trendData} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="month" stroke="rgba(255,255,255,0.5)" fontSize={12} />
                  <YAxis stroke="rgba(255,255,255,0.5)" fontSize={12} tickFormatter={(v) => `$${v}`} />
                  <Tooltip content={<SortedTrendTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, color: "rgba(255,255,255,0.7)" }} />
                  {activeTotals.filter((t) => enabled.has(t.key)).map((t) => (
                    <Line key={t.key} type="monotone" dataKey={t.key} stroke={t.color} strokeWidth={2.5}
                      dot={{ r: 3 }} activeDot={{ r: 6 }} />
                  ))}
                  {showTotal && (
                    <Line
                      key={TOTAL_KEY}
                      type="monotone"
                      dataKey={TOTAL_KEY}
                      name="Total"
                      stroke={TOTAL_COLOR}
                      strokeWidth={3.5}
                      strokeDasharray="6 3"
                      dot={{ r: 4, fill: TOTAL_COLOR }}
                      activeDot={{ r: 7 }}
                    />
                  )}
                </LineChart>
              ) : (
                <BarChart data={trendData} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="month" stroke="rgba(255,255,255,0.5)" fontSize={12} />
                  <YAxis stroke="rgba(255,255,255,0.5)" fontSize={12} tickFormatter={(v) => `$${v}`} />
                  <Tooltip content={<SortedTrendTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, color: "rgba(255,255,255,0.7)" }} />
                  {activeTotals.filter((t) => enabled.has(t.key)).map((t) => (
                    <Bar key={t.key} dataKey={t.key} fill={t.color} />
                  ))}
                  {showTotal && <Bar key={TOTAL_KEY} dataKey={TOTAL_KEY} name="Total" fill="rgba(255,255,255,0.85)" />}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              onClick={() => setShowTotal((v) => !v)}
              className="pill"
              style={{
                backgroundColor: showTotal ? "rgba(255,255,255,0.18)" : "transparent",
                borderColor: "rgba(255,255,255,0.6)",
                color: showTotal ? "white" : "rgba(255,255,255,0.55)",
              }}
            >
              <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: TOTAL_COLOR }} />
              Total
            </button>
            {activeTotals.map((t) => {
              const on = enabled.has(t.key);
              return (
                <button
                  key={t.key}
                  onClick={() => {
                    const next = new Set(enabled);
                    if (on) next.delete(t.key);
                    else next.add(t.key);
                    setEnabled(next);
                  }}
                  className="pill"
                  style={{
                    backgroundColor: on ? `${t.color}33` : "transparent",
                    borderColor: `${t.color}77`,
                    color: on ? "white" : "rgba(255,255,255,0.55)",
                  }}
                >
                  <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: t.color }} />
                  {t.key}
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass rounded-2xl p-4">
          <div className="text-xs uppercase tracking-widest text-white/40 mb-2">
            {priorMonth ? `${ymToLabel(priorMonth)} → ${ymToLabel(latestMonth)}` : ymToLabel(latestMonth)}
          </div>
          <div className="space-y-1.5 text-sm">
            {deltas.map((d) => {
              const up = d.delta > 0;
              const color = up ? "#ff6b8a" : "#9fff5b";
              return (
                <div key={d.key} className="flex items-center justify-between bg-white/5 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2 truncate">
                    <span className="inline-block w-2 h-2 rounded-full" style={{ background: d.color }} />
                    <span className="truncate">{d.key}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono">{fmt(d.latest)}</div>
                    {priorMonth && (
                      <div className="text-xs font-mono" style={{ color }}>
                        {up ? "▲" : "▼"} {Math.abs(d.pct * 100).toFixed(0)}% · {up ? "+" : "-"}{fmt(Math.abs(d.delta))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === SINGLE-MONTH BREAKDOWN === */}
      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-xl font-semibold">{ymToFullLabel(selectedMonth)}</h2>
            <p className="text-sm text-white/50">
              {fmt(md.totalSpend)} total · {md.txns.length} transaction{md.txns.length === 1 ? "" : "s"}
              {md.zelleRedist.inflows > 0 && (
                <>
                  {" · "}
                  <span
                    className="text-neon-cyan"
                    title={`${fmt2(md.zelleRedist.inflows)} of Zelle inflows split equally and subtracted from the top 2 spending categories of this month (heuristic for Splitwise paybacks).`}
                  >
                    Zelle redistributed −{fmt(md.zelleRedist.perCatSubtraction)} each from{" "}
                    {md.zelleRedist.appliedTo.join(" + ")}
                  </span>
                </>
              )}
            </p>
          </div>
          <select
            value={selectedMonth}
            onChange={(e) => { setSelectedMonth(e.target.value); setFilter(null); }}
            className="glass rounded-full px-3 py-1.5 text-sm bg-transparent border border-white/10"
          >
            {months.map((ym) => (
              <option key={ym} value={ym} className="bg-space-deep">{ymToFullLabel(ym)}</option>
            ))}
          </select>
        </div>

        <div className="glass rounded-2xl p-4">
          <div className="text-xs uppercase tracking-widest text-white/40 mb-3">Where it went</div>
          <div style={{ height: Math.max(220, breakdownData.length * 32) + "px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={breakdownData} layout="vertical" margin={{ top: 4, right: 60, bottom: 4, left: 8 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="rgba(255,255,255,0.7)"
                  fontSize={12}
                  width={140}
                  tick={{ fill: "rgba(255,255,255,0.85)" }}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.05)" }}
                  contentStyle={tooltipContentStyle}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(v: number) => fmt2(v)}
                />
                <Bar
                  dataKey="value"
                  radius={[0, 6, 6, 0]}
                  onClick={(d: { name: string; color: string; leaf: Category | null }) => onBarClick(d)}
                  style={{ cursor: "pointer" }}
                >
                  {breakdownData.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                  <LabelList
                    dataKey="value"
                    position="right"
                    formatter={(v: number) => fmt(v)}
                    style={{ fill: "rgba(255,255,255,0.85)", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="text-xs text-white/40 mt-2">
            Click a bar to filter the transactions below and surface the biggest items first.
          </div>
        </div>
      </section>

      {/* === TRANSACTION LIST === */}
      <section className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <div className="text-sm uppercase tracking-widest text-white/40 flex items-center gap-2">
            Transactions
            {filter && (
              <span
                className="pill normal-case text-xs"
                style={{
                  backgroundColor: `${filter.color}22`,
                  borderColor: `${filter.color}66`,
                  color: filter.color,
                }}
              >
                {filter.kind === "main" ? "🪣 " : ""}{filter.label}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {filter && (
              <button className="btn btn-ghost text-xs" onClick={() => setFilter(null)}>Clear filter</button>
            )}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              className="glass rounded-full px-3 py-1.5 text-xs bg-transparent border border-white/10"
            >
              <option value="amount_desc" className="bg-space-deep">Amount · high to low</option>
              <option value="amount_asc" className="bg-space-deep">Amount · low to high</option>
              <option value="date_desc" className="bg-space-deep">Date · newest first</option>
              <option value="date_asc" className="bg-space-deep">Date · oldest first</option>
              <option value="category" className="bg-space-deep">Category (grouped)</option>
            </select>
          </div>
        </div>
        <div className="divide-y divide-white/5">
          {visibleTxns.length === 0 && (
            <div className="text-white/40 text-sm py-6 text-center">No transactions match.</div>
          )}
          {visibleTxns.map((t, i) => {
            // For category-grouped sort, show a category header (with running
            // total for that category) the first time the category changes.
            const prev = i > 0 ? visibleTxns[i - 1] : null;
            const showCatHeader = sort === "category" && (!prev || prev.category !== t.category);
            return (
              <div key={t.id}>
                {showCatHeader && (
                  <div
                    className="flex items-center justify-between pt-4 pb-1 border-b border-white/10"
                    style={{ color: CATEGORY_COLORS[t.category] }}
                  >
                    <span className="text-xs uppercase tracking-widest font-semibold">{t.category}</span>
                    <span className="text-sm font-mono font-bold">{fmt2(categoryTotals.get(t.category) ?? 0)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between py-2 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs text-white/55 font-mono w-16 shrink-0">{dateToDayMonth(t.post_date)}</span>
                    <span className="truncate text-sm">{t.merchant}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <CategoryPill merchant={t.merchant} category={t.category} />
                    {t.amount < 0 ? (
                      <SplitMarker
                        txnId={t.id}
                        fullAmount={Math.abs(t.amount)}
                        effectiveAmount={t.effective_amount != null ? Math.abs(t.effective_amount) : null}
                      />
                    ) : (
                      <span className="font-mono text-sm text-neon-lime">+{fmt2(t.amount)}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
