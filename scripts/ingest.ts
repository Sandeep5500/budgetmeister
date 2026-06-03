import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { parseChaseStatement } from "../lib/parser";
import { ingestStatement } from "../lib/db";
import { categorizeTxn } from "../lib/categorizer";

async function main() {
  const folder = process.argv[2] || ".";
  const entries = await readdir(folder, { withFileTypes: true });
  const pdfs = entries.filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".pdf")).map((e) => e.name);
  if (pdfs.length === 0) {
    console.log(`No PDFs found in ${folder}`);
    return;
  }
  for (const name of pdfs) {
    const path = join(folder, name);
    const buf = await readFile(path);
    try {
      const stmt = await parseChaseStatement(buf);
      const res = ingestStatement(name, stmt, categorizeTxn);
      console.log(
        `${name}  ${stmt.period.start}→${stmt.period.end}  parsed=${stmt.transactions.length}  inserted=${res.insertedTxns}  dup=${res.skippedTxns}${res.alreadyIngestedStatement ? " (statement existed)" : ""}`
      );
    } catch (e: unknown) {
      console.error(`${name}  ERROR: ${(e as Error).message}`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
