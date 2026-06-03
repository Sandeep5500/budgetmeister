import { getDb } from "../lib/db";
import { categorizeTxn } from "../lib/categorizer";
import type { Category, TxnType } from "../lib/types";

const db = getDb();
const rows = db
  .prepare("SELECT id, merchant, description, type, amount, category, category_source FROM transactions")
  .all() as { id: string; merchant: string; description: string; type: TxnType; amount: number; category: Category; category_source: string }[];

const update = db.prepare("UPDATE transactions SET category = ? WHERE id = ?");
let changed = 0;
let kept = 0;
let overrideSkipped = 0;
const txn = db.transaction((rs: typeof rows) => {
  for (const r of rs) {
    if (r.category_source === "override") { overrideSkipped++; continue; }
    const next = categorizeTxn({ merchant: r.merchant, description: r.description, type: r.type, amount: r.amount });
    if (next !== r.category) {
      update.run(next, r.id);
      changed++;
    } else {
      kept++;
    }
  }
});
txn(rows);

console.log(`recategorized: changed=${changed} kept=${kept} overrideSkipped=${overrideSkipped}`);
