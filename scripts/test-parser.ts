import { readFile } from "node:fs/promises";
import { parseChaseStatement } from "../lib/parser";

async function main() {
const buf = await readFile("./20260527-statements-8162-.pdf");
const stmt = await parseChaseStatement(buf);

console.log("Period:", stmt.period.start, "→", stmt.period.end);
console.log("Beginning balance:", stmt.beginningBalance);
console.log("Ending balance:", stmt.endingBalance);
console.log("Transactions parsed:", stmt.transactions.length);
console.log();

// Show all transactions
for (const t of stmt.transactions) {
  const amt = t.amount.toFixed(2).padStart(10);
  const bal = t.balance.toFixed(2).padStart(10);
  console.log(`${t.postDate}  ${amt}  ${bal}  ${t.type.padEnd(15)} ${t.merchant.slice(0, 50)}`);
}

console.log();

// Reconcile: sum of all amounts + beginning should equal ending.
const sum = stmt.transactions.reduce((a, t) => a + t.amount, 0);
const expected = Number((stmt.beginningBalance + sum).toFixed(2));
console.log(`Reconcile: beginning ${stmt.beginningBalance} + sum ${sum.toFixed(2)} = ${expected}; ending ${stmt.endingBalance}`);
console.log(expected === stmt.endingBalance ? "OK ✓" : `MISMATCH off by ${(expected - stmt.endingBalance).toFixed(2)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
