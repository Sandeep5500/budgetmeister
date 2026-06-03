import Link from "next/link";
import {
  spendByCategoryByMonth, spendByMainCategoryByMonth,
  spendByCategoryForMonth, spendByMainCategoryForMonth, ymRange,
  zelleRedistributionForMonth,
} from "@/lib/queries";
import { listTransactions, distinctMonths } from "@/lib/db";
import { SPENDING_CATEGORIES } from "@/lib/types";
import { ControlCenterClient } from "./ControlCenterClient";

export const dynamic = "force-dynamic";

const SPENDING_SET = new Set<string>(SPENDING_CATEGORIES);

export default function ControlCenterPage() {
  const { months, series } = spendByCategoryByMonth();
  const { series: mainSeries } = spendByMainCategoryByMonth();
  if (months.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="text-5xl mb-4">🎛️</div>
        <h1 className="text-2xl font-bold">No data yet</h1>
        <p className="text-white/60 mt-2">
          <Link href="/" className="underline">Upload at least one statement</Link>; upload more for true month-over-month trends.
        </p>
      </div>
    );
  }
  const allTxns = listTransactions();
  const monthData: Record<string, ReturnType<typeof buildMonthData>> = {};
  for (const ym of months) monthData[ym] = buildMonthData(ym, allTxns);
  return <ControlCenterClient months={months} series={series} mainSeries={mainSeries} monthData={monthData} />;
}

function buildMonthData(ym: string, allTxns: ReturnType<typeof listTransactions>) {
  const { start, end } = ymRange(ym);
  const categories = spendByCategoryForMonth(ym);
  const mainCategories = spendByMainCategoryForMonth(ym);
  const totalSpend = categories.reduce((s, c) => s + c.total, 0);
  const zelleRedist = zelleRedistributionForMonth(ym);
  const txns = allTxns
    .filter((t) => t.post_date >= start && t.post_date < end && t.amount < 0 && SPENDING_SET.has(t.category))
    .map((t) => ({
      id: t.id,
      post_date: t.post_date,
      merchant: t.merchant,
      amount: t.amount,
      effective_amount: t.effective_amount,
      category: t.category,
    }));
  return { categories, mainCategories, totalSpend, zelleRedist, txns };
}
