import { listTransactions, distinctMonths, type TransactionRow } from "./db";
import { SPENDING_CATEGORIES, type Category, type SubscriptionType, CATEGORY_TO_MAIN, type MainCategory } from "./types";
import { classifySubscription } from "./categorizer";

// Effective amount = user-overridden share if set, else the original Chase amount.
// This is what every spending/category total should use.
export function effectiveAmount(t: Pick<TransactionRow, "amount" | "effective_amount">): number {
  return t.effective_amount ?? t.amount;
}

const SPENDING_SET = new Set<string>(SPENDING_CATEGORIES);

export function ymRange(ym: string): { start: string; end: string } {
  const [y, m] = ym.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextM = m === 12 ? 1 : m + 1;
  const nextY = m === 12 ? y + 1 : y;
  const end = `${nextY}-${String(nextM).padStart(2, "0")}-01`;
  return { start, end };
}

export function spendByCategoryForMonth(ym: string): { category: Category; total: number; count: number; merchants: { merchant: string; total: number; count: number }[] }[] {
  const { start, end } = ymRange(ym);
  const all = listTransactions().filter((t) => t.post_date >= start && t.post_date < end);
  const byCat = new Map<Category, { total: number; count: number; merchants: Map<string, { total: number; count: number }> }>();
  for (const t of all) {
    if (!SPENDING_SET.has(t.category)) continue;
    const eff = effectiveAmount(t);
    if (eff >= 0) continue;
    const amount = -eff;
    if (!byCat.has(t.category)) byCat.set(t.category, { total: 0, count: 0, merchants: new Map() });
    const entry = byCat.get(t.category)!;
    entry.total += amount;
    entry.count += 1;
    const m = entry.merchants.get(t.merchant) ?? { total: 0, count: 0 };
    m.total += amount;
    m.count += 1;
    entry.merchants.set(t.merchant, m);
  }

  // Zelle outflows count as spending we don't have a real category for —
  // bucket them into "Other" so they aren't invisible. Done BEFORE the inflow
  // redistribution so Other can become a top-2 absorber if you sent a lot.
  for (const t of all) {
    if (t.type !== "zelle_out") continue;
    const amount = Math.abs(t.amount);
    if (!byCat.has("Other")) byCat.set("Other", { total: 0, count: 0, merchants: new Map() });
    const entry = byCat.get("Other")!;
    entry.total += amount;
    entry.count += 1;
    const m = entry.merchants.get(t.merchant) ?? { total: 0, count: 0 };
    m.total += amount;
    m.count += 1;
    entry.merchants.set(t.merchant, m);
  }

  // Zelle-inflow redistribution: hide split paybacks by deducting them from
  // the top 2 spending categories that month.
  const totalsOnly = new Map<Category, number>();
  for (const [k, v] of byCat) totalsOnly.set(k, v.total);
  redistributeInflows(totalsOnly, zelleInflowsForMonth(ym));
  for (const [k, v] of byCat) v.total = totalsOnly.get(k) ?? 0;

  return Array.from(byCat.entries())
    .map(([category, v]) => ({
      category,
      total: v.total,
      count: v.count,
      merchants: Array.from(v.merchants.entries())
        .map(([merchant, mv]) => ({ merchant, ...mv }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);
}

// Same redistribution returned as metadata for the UI — which cats got
// adjusted, how much, and the total inflow that triggered it. The Orbit page
// surfaces this so the user understands why their totals don't reconcile.
export function zelleRedistributionForMonth(ym: string): ZelleRedistribution<Category> {
  const { start, end } = ymRange(ym);
  const all = listTransactions().filter((t) => t.post_date >= start && t.post_date < end);
  const totals = new Map<Category, number>();
  for (const t of all) {
    if (!SPENDING_SET.has(t.category)) continue;
    const eff = effectiveAmount(t);
    if (eff >= 0) continue;
    totals.set(t.category, (totals.get(t.category) ?? 0) + -eff);
  }
  return redistributeInflows(totals, zelleInflowsForMonth(ym));
}

export function zelleRedistributionForMonthMain(ym: string): ZelleRedistribution<MainCategory> {
  const subDist = zelleRedistributionForMonth(ym);
  // Just report the parent main-category names of whichever subs received it.
  return {
    inflows: subDist.inflows,
    appliedTo: Array.from(new Set(subDist.appliedTo.map((c) => CATEGORY_TO_MAIN[c]))),
    perCatSubtraction: subDist.perCatSubtraction,
  };
}

export function spendByCategoryByMonth(): { months: string[]; series: Record<Category, number[]> } {
  const months = distinctMonths();
  const all = listTransactions();
  const series = {} as Record<Category, number[]>;
  for (const cat of SPENDING_CATEGORIES) series[cat] = new Array(months.length).fill(0);
  for (const t of all) {
    if (!SPENDING_SET.has(t.category)) continue;
    const eff = effectiveAmount(t);
    if (eff >= 0) continue;
    const ym = t.post_date.slice(0, 7);
    const idx = months.indexOf(ym);
    if (idx < 0) continue;
    series[t.category][idx] += -eff;
  }
  // Add Zelle outflows (you paying friends) to "Other" so they're visible —
  // they're spending you incurred, just without a known category.
  for (const t of all) {
    if (t.type !== "zelle_out") continue;
    const idx = months.indexOf(t.post_date.slice(0, 7));
    if (idx < 0) continue;
    series["Other"][idx] += Math.abs(t.amount);
  }
  // Apply Zelle-inflow redistribution to each month independently — top 2
  // categories vary by month.
  for (let i = 0; i < months.length; i++) {
    const monthTotals = new Map<Category, number>();
    for (const cat of SPENDING_CATEGORIES) {
      const v = series[cat][i];
      if (v > 0) monthTotals.set(cat, v);
    }
    redistributeInflows(monthTotals, zelleInflowsForMonth(months[i]));
    for (const cat of SPENDING_CATEGORIES) {
      series[cat][i] = monthTotals.get(cat) ?? series[cat][i];
    }
  }
  return { months, series };
}

// Per-month peer Zelle net flow: Σ Zelle in - Σ Zelle out. Surfaced as its own
// neutral line where useful (home page); the per-month spending views use the
// inflow-only redistribution below instead.
export function peerZelleNetByMonth(): { months: string[]; net: number[] } {
  const months = distinctMonths();
  const all = listTransactions();
  const net = new Array(months.length).fill(0);
  for (const t of all) {
    if (t.type !== "zelle_in" && t.type !== "zelle_out") continue;
    const idx = months.indexOf(t.post_date.slice(0, 7));
    if (idx < 0) continue;
    net[idx] += t.amount; // signed: zelle_in positive, zelle_out negative
  }
  return { months, net };
}

export function peerZelleNetForMonth(ym: string): number {
  const { start, end } = ymRange(ym);
  const all = listTransactions();
  let net = 0;
  for (const t of all) {
    if (t.type !== "zelle_in" && t.type !== "zelle_out") continue;
    if (t.post_date < start || t.post_date >= end) continue;
    net += t.amount;
  }
  return net;
}

// Heuristic for hidden Splitwise-style reimbursements: assume Zelle inflows
// are paybacks for big-ticket items that landed in the user's top spending
// categories that month. Split the inflow total equally across the top 2
// categories (by pre-adjustment spend) and subtract; never go below 0.
//
// Returns:
//   adjusted: the per-category totals after subtraction
//   inflows: the total Zelle inflows for the month
//   appliedTo: which categories received the subtraction
//   perCatSubtraction: the absolute $ taken from each
function zelleInflowsForMonth(ym: string): number {
  const { start, end } = ymRange(ym);
  const all = listTransactions();
  let s = 0;
  for (const t of all) {
    if (t.type !== "zelle_in") continue;
    if (t.post_date < start || t.post_date >= end) continue;
    if (t.amount > 0) s += t.amount;
  }
  return s;
}

export interface ZelleRedistribution<Key extends string> {
  inflows: number;
  appliedTo: Key[];
  perCatSubtraction: number;
}

function redistributeInflows<Key extends string>(
  totals: Map<Key, number>,
  inflows: number,
): ZelleRedistribution<Key> {
  if (inflows <= 0 || totals.size === 0) {
    return { inflows, appliedTo: [], perCatSubtraction: 0 };
  }
  const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, Math.min(2, sorted.length));
  // Split the inflow equally; if a top cat is smaller than half the inflow,
  // it absorbs only what it can and the rest is lost (we don't cascade — keeps
  // the model simple and the heuristic transparent).
  const half = inflows / top.length;
  for (const [k] of top) {
    totals.set(k, Math.max(0, (totals.get(k) ?? 0) - half));
  }
  return {
    inflows,
    appliedTo: top.map(([k]) => k),
    perCatSubtraction: half,
  };
}

// Recurring detection: group by merchant, find ones where:
//  - Chase already flagged it (type === recurring_card), OR
//  - The merchant appears in >= 2 different months with similar amounts
//    (within 10% or $2 of each other), at roughly monthly cadence.
export interface RecurringHit {
  merchant: string;
  category: Category;
  subscriptionType: SubscriptionType;
  monthlyAmount: number;
  occurrences: { date: string; amount: number; balance: number }[];
  source: "chase-tagged" | "inferred";
  amountTrend: "stable" | "rising" | "falling";
  priorAmount?: number;
  latestAmount: number;
  lastSeen: string;        // ISO date of most recent occurrence
  daysSinceLastSeen: number; // computed against the latest txn date in the DB
  isActive: boolean;       // true if seen in the last ACTIVE_WINDOW_DAYS
}

// A subscription is "still active" if its most recent charge fell within this
// many days of the latest transaction in the DB. ~40 days is a hair over a
// monthly cadence, so a service that bills on the 1st and the latest stmt
// ends mid-month still reads as active; one that hasn't billed in 2+ months
// has very likely been cancelled.
export const ACTIVE_WINDOW_DAYS = 40;

export function detectRecurring(): RecurringHit[] {
  const all = listTransactions();
  if (all.length === 0) return [];

  // Anchor "active" on the most recent transaction date we have data for (not
  // today), so a user uploading older statements still gets sensible labels.
  const latestTxnDate = all.reduce((mx, t) => (t.post_date > mx ? t.post_date : mx), all[0].post_date);
  const latestTime = new Date(latestTxnDate).getTime();

  const byMerchant = new Map<string, TransactionRow[]>();
  for (const t of all) {
    if (t.amount >= 0) continue; // recurring charges are debits
    if (!byMerchant.has(t.merchant)) byMerchant.set(t.merchant, []);
    byMerchant.get(t.merchant)!.push(t);
  }
  const hits: RecurringHit[] = [];
  for (const [merchant, rows] of byMerchant) {
    const tagged = rows.some((r) => r.type === "recurring_card");
    const months = new Set(rows.map((r) => r.post_date.slice(0, 7)));

    let inferred = false;
    if (!tagged && months.size >= 3 && rows.length >= 3) {
      // Subscriptions look distinct from "frequent visits at the same price":
      //  - tight amount equality (within $0.50 or 1% — Netflix is $9.62 every month
      //    on the dot; a chipotle bowl just happens to be the same price twice).
      //  - monthly-ish cadence (avg spacing between charges ~25–35 days). This
      //    prunes things like "I went to this coffee shop 5 times in May" from
      //    looking like a subscription.
      const amounts = rows.map((r) => Math.abs(r.amount));
      const min = Math.min(...amounts);
      const max = Math.max(...amounts);
      const amountsTight = max - min <= Math.max(0.5, 0.01 * min);

      const sorted = [...rows].sort((a, b) => (a.post_date < b.post_date ? -1 : 1));
      const spacings: number[] = [];
      for (let i = 1; i < sorted.length; i++) {
        const d1 = new Date(sorted[i - 1].post_date);
        const d2 = new Date(sorted[i].post_date);
        spacings.push((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
      }
      const avgSpacing = spacings.reduce((s, v) => s + v, 0) / spacings.length;
      const monthlyCadence = avgSpacing >= 25 && avgSpacing <= 35;

      if (amountsTight && monthlyCadence) inferred = true;
    }
    if (!tagged && !inferred) continue;

    rows.sort((a, b) => (a.post_date < b.post_date ? -1 : 1));
    const occurrences = rows.map((r) => ({ date: r.post_date, amount: Math.abs(r.amount), balance: r.balance }));
    const latestAmount = occurrences[occurrences.length - 1].amount;
    const priorAmount = occurrences.length >= 2 ? occurrences[occurrences.length - 2].amount : undefined;
    const monthlyAmount = occurrences.reduce((s, o) => s + o.amount, 0) / Math.max(1, months.size);
    let trend: RecurringHit["amountTrend"] = "stable";
    if (priorAmount != null) {
      if (latestAmount > priorAmount * 1.02) trend = "rising";
      else if (latestAmount < priorAmount * 0.98) trend = "falling";
    }
    const lastSeen = occurrences[occurrences.length - 1].date;
    const daysSinceLastSeen = Math.round((latestTime - new Date(lastSeen).getTime()) / (1000 * 60 * 60 * 24));
    const isActive = daysSinceLastSeen <= ACTIVE_WINDOW_DAYS;

    hits.push({
      merchant,
      category: rows[0].category,
      subscriptionType: classifySubscription(merchant, rows[0].description),
      monthlyAmount,
      occurrences,
      source: tagged ? "chase-tagged" : "inferred",
      amountTrend: trend,
      priorAmount,
      latestAmount,
      lastSeen,
      daysSinceLastSeen,
      isActive,
    });
  }
  return hits.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
}

export interface RecurringByType {
  type: SubscriptionType;
  monthlyTotal: number;
  hits: RecurringHit[];
}

function groupByType(hits: RecurringHit[]): RecurringByType[] {
  const byType = new Map<SubscriptionType, RecurringHit[]>();
  for (const h of hits) {
    if (!byType.has(h.subscriptionType)) byType.set(h.subscriptionType, []);
    byType.get(h.subscriptionType)!.push(h);
  }
  const groups: RecurringByType[] = Array.from(byType.entries()).map(([type, hs]) => ({
    type,
    monthlyTotal: hs.reduce((s, h) => s + h.monthlyAmount, 0),
    hits: hs.sort((a, b) => b.monthlyAmount - a.monthlyAmount),
  }));
  groups.sort((a, b) => b.monthlyTotal - a.monthlyTotal);
  return groups;
}

export function detectRecurringGrouped(): {
  activeGroups: RecurringByType[];
  pastHits: RecurringHit[];
  monthlyTotalActive: number;
  monthlyTotalPast: number;
  latestTxnDate: string;
} {
  const hits = detectRecurring();
  const active = hits.filter((h) => h.isActive);
  const past = hits.filter((h) => !h.isActive).sort((a, b) => (a.daysSinceLastSeen - b.daysSinceLastSeen));
  const all = listTransactions();
  const latestTxnDate = all.length ? all.reduce((mx, t) => (t.post_date > mx ? t.post_date : mx), all[0].post_date) : "";
  return {
    activeGroups: groupByType(active),
    pastHits: past,
    monthlyTotalActive: active.reduce((s, h) => s + h.monthlyAmount, 0),
    monthlyTotalPast: past.reduce((s, h) => s + h.monthlyAmount, 0),
    latestTxnDate,
  };
}

// Main-category aggregation: roll up the leaf categories into top-level
// buckets (Food & Drink, Transport, etc.) so dashboards can show overview
// without overwhelming visuals.
export function spendByMainCategoryForMonth(ym: string): { main: MainCategory; total: number; count: number; subs: { category: Category; total: number; count: number }[] }[] {
  const cats = spendByCategoryForMonth(ym);
  const byMain = new Map<MainCategory, { total: number; count: number; subs: Map<Category, { total: number; count: number }> }>();
  for (const c of cats) {
    const main = CATEGORY_TO_MAIN[c.category];
    if (!byMain.has(main)) byMain.set(main, { total: 0, count: 0, subs: new Map() });
    const entry = byMain.get(main)!;
    entry.total += c.total;
    entry.count += c.count;
    entry.subs.set(c.category, { total: c.total, count: c.count });
  }
  return Array.from(byMain.entries())
    .map(([main, v]) => ({
      main,
      total: v.total,
      count: v.count,
      subs: Array.from(v.subs.entries()).map(([category, sv]) => ({ category, ...sv })).sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);
}

export function spendByMainCategoryByMonth(): { months: string[]; series: Record<MainCategory, number[]> } {
  const { months, series: catSeries } = spendByCategoryByMonth();
  const out = {} as Record<MainCategory, number[]>;
  for (const main of ["Food & Drink", "Transport", "Lifestyle", "Bills & Recurring", "Money Movement", "Other"] as MainCategory[]) {
    out[main] = new Array(months.length).fill(0);
  }
  for (const [cat, vals] of Object.entries(catSeries) as [Category, number[]][]) {
    const main = CATEGORY_TO_MAIN[cat];
    for (let i = 0; i < vals.length; i++) out[main][i] += vals[i];
  }
  return { months, series: out };
}

// Savings opportunities: compare latest month per-category spending against
// the average of prior months. If above average, surface as opportunity.
export interface SavingsOpp {
  category: Category;
  latestMonth: string;
  latestAmount: number;
  avgPrior: number;
  overBy: number;
  saveIfMedian: number; // $/month saved if returned to median (here, prior avg)
}

export function savingsOpportunities(): { latestMonth: string; opportunities: SavingsOpp[]; totalSaveable: number } {
  const { months, series } = spendByCategoryByMonth();
  if (months.length === 0) return { latestMonth: "", opportunities: [], totalSaveable: 0 };
  const latestIdx = months.length - 1;
  const latestMonth = months[latestIdx];
  const opps: SavingsOpp[] = [];
  for (const [cat, vals] of Object.entries(series) as [Category, number[]][]) {
    const latest = vals[latestIdx];
    const prior = vals.slice(0, latestIdx);
    if (prior.length === 0 && latest > 0) {
      // single month — flag the top categories so the page has content
      opps.push({ category: cat, latestMonth, latestAmount: latest, avgPrior: 0, overBy: latest, saveIfMedian: latest * 0.2 });
      continue;
    }
    const avg = prior.length ? prior.reduce((s, v) => s + v, 0) / prior.length : 0;
    if (latest > avg + 5 && latest > 20) {
      opps.push({
        category: cat,
        latestMonth,
        latestAmount: latest,
        avgPrior: avg,
        overBy: latest - avg,
        saveIfMedian: latest - avg,
      });
    }
  }
  opps.sort((a, b) => b.overBy - a.overBy);
  const totalSaveable = opps.reduce((s, o) => s + o.saveIfMedian, 0);
  return { latestMonth, opportunities: opps, totalSaveable };
}
