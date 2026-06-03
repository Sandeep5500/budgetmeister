import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import type { Category, ParsedStatement, ParsedTransaction, StoredTransaction, TxnType } from "./types";

const DATA_DIR = process.env.BUDGET_DATA_DIR || join(process.cwd(), "data");
const DB_PATH = join(DATA_DIR, "budgetmeister.db");

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  _db = new Database(DB_PATH);
  _db.pragma("journal_mode = WAL");
  _db.pragma("foreign_keys = ON");
  migrate(_db);
  return _db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS statements (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      beginning_balance REAL NOT NULL,
      ending_balance REAL NOT NULL,
      ingested_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      statement_id TEXT NOT NULL REFERENCES statements(id) ON DELETE CASCADE,
      post_date TEXT NOT NULL,
      tx_date TEXT NOT NULL,
      description TEXT NOT NULL,
      raw_description TEXT NOT NULL,
      merchant TEXT NOT NULL,
      amount REAL NOT NULL,
      balance REAL NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      category_source TEXT NOT NULL DEFAULT 'auto'
    );

    CREATE INDEX IF NOT EXISTS idx_txn_post_date ON transactions(post_date);
    CREATE INDEX IF NOT EXISTS idx_txn_merchant ON transactions(merchant);
    CREATE INDEX IF NOT EXISTS idx_txn_category ON transactions(category);

    -- Merchant→Category overrides. Applies to any transaction whose normalized
    -- merchant matches (case-insensitive). When the user re-categorizes a row,
    -- we save the merchant→category mapping here AND apply to all existing
    -- transactions with that merchant.
    CREATE TABLE IF NOT EXISTS merchant_overrides (
      merchant_lc TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Backwards-compatible column adds. sqlite has no IF NOT EXISTS for ADD
  // COLUMN, so we introspect first.
  const cols = db.prepare("PRAGMA table_info(transactions)").all() as { name: string }[];
  const colNames = new Set(cols.map((c) => c.name));
  // effective_amount: NULL means "use the original amount". When set, this is
  // the user's share after a split adjustment (e.g. $500 Airbnb where their
  // share is $125 → effective_amount = -125 with amount = -500).
  if (!colNames.has("effective_amount")) {
    db.exec("ALTER TABLE transactions ADD COLUMN effective_amount REAL");
  }
}

function stableId(t: ParsedTransaction): string {
  // Hash on the immutable invariants of a row: post date, amount (to cent),
  // balance (to cent), and raw description. Balance is included so that two
  // legitimately-identical same-day same-amount transactions (e.g. two $1.64
  // Rivan Coffee charges on the same day) don't collide.
  const h = createHash("sha1");
  h.update(`${t.postDate}|${t.amount.toFixed(2)}|${t.balance.toFixed(2)}|${t.rawDescription}`);
  return h.digest("hex").slice(0, 16);
}

function stableStatementId(filename: string, period: ParsedStatement["period"], beginningBalance: number): string {
  const h = createHash("sha1");
  h.update(`${filename}|${period.start}|${period.end}|${beginningBalance.toFixed(2)}`);
  return h.digest("hex").slice(0, 16);
}

export interface IngestResult {
  statementId: string;
  insertedTxns: number;
  skippedTxns: number;
  alreadyIngestedStatement: boolean;
}

export function ingestStatement(
  filename: string,
  stmt: ParsedStatement,
  categorize: (t: ParsedTransaction) => Category
): IngestResult {
  const db = getDb();
  const statementId = stableStatementId(filename, stmt.period, stmt.beginningBalance);

  const existingStmt = db.prepare("SELECT id FROM statements WHERE id = ?").get(statementId);
  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO statements (id, filename, period_start, period_end, beginning_balance, ending_balance)
     VALUES (@id, @filename, @period_start, @period_end, @beginning_balance, @ending_balance)`
  );

  insertStmt.run({
    id: statementId,
    filename,
    period_start: stmt.period.start,
    period_end: stmt.period.end,
    beginning_balance: stmt.beginningBalance,
    ending_balance: stmt.endingBalance,
  });

  const overrideMap = new Map<string, Category>();
  for (const row of db.prepare("SELECT merchant_lc, category FROM merchant_overrides").all() as { merchant_lc: string; category: Category }[]) {
    overrideMap.set(row.merchant_lc, row.category);
  }

  const insertTxn = db.prepare(
    `INSERT OR IGNORE INTO transactions
     (id, statement_id, post_date, tx_date, description, raw_description, merchant, amount, balance, type, category, category_source)
     VALUES (@id, @statement_id, @post_date, @tx_date, @description, @raw_description, @merchant, @amount, @balance, @type, @category, @category_source)`
  );

  let inserted = 0;
  let skipped = 0;

  const txn = db.transaction((rows: ParsedTransaction[]) => {
    for (const t of rows) {
      const id = stableId(t);
      const lc = t.merchant.toLowerCase();
      const overridden = overrideMap.get(lc);
      const category = overridden ?? categorize(t);
      const source = overridden ? "override" : "auto";
      const res = insertTxn.run({
        id,
        statement_id: statementId,
        post_date: t.postDate,
        tx_date: t.txDate,
        description: t.description,
        raw_description: t.rawDescription,
        merchant: t.merchant,
        amount: t.amount,
        balance: t.balance,
        type: t.type,
        category,
        category_source: source,
      });
      if (res.changes > 0) inserted++;
      else skipped++;
    }
  });

  txn(stmt.transactions);

  return {
    statementId,
    insertedTxns: inserted,
    skippedTxns: skipped,
    alreadyIngestedStatement: !!existingStmt,
  };
}

export function overrideCategory(merchant: string, category: Category) {
  const db = getDb();
  const lc = merchant.toLowerCase();
  db.prepare(
    `INSERT INTO merchant_overrides (merchant_lc, category, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(merchant_lc) DO UPDATE SET category = excluded.category, updated_at = datetime('now')`
  ).run(lc, category);

  db.prepare(
    `UPDATE transactions SET category = ?, category_source = 'override'
     WHERE LOWER(merchant) = ?`
  ).run(category, lc);
}

export function clearOverride(merchant: string, recategorize: (merchant: string) => Category) {
  const db = getDb();
  const lc = merchant.toLowerCase();
  db.prepare("DELETE FROM merchant_overrides WHERE merchant_lc = ?").run(lc);
  // Re-derive automatic category for all affected rows.
  const cat = recategorize(merchant);
  db.prepare(
    `UPDATE transactions SET category = ?, category_source = 'auto'
     WHERE LOWER(merchant) = ?`
  ).run(cat, lc);
}

export interface TransactionRow {
  id: string;
  statement_id: string;
  post_date: string;
  tx_date: string;
  description: string;
  raw_description: string;
  merchant: string;
  amount: number;
  balance: number;
  type: TxnType;
  category: Category;
  category_source: "auto" | "override";
  effective_amount: number | null;
}

export function setEffectiveAmount(txnId: string, myShare: number | null) {
  const db = getDb();
  // myShare is positive (e.g. 125 means "I owe $125"). We store it as a signed
  // value matching the original sign of the txn (debits stay negative).
  if (myShare === null) {
    db.prepare("UPDATE transactions SET effective_amount = NULL WHERE id = ?").run(txnId);
    return;
  }
  const row = db.prepare("SELECT amount FROM transactions WHERE id = ?").get(txnId) as { amount: number } | undefined;
  if (!row) throw new Error(`txn ${txnId} not found`);
  const sign = row.amount < 0 ? -1 : 1;
  const signed = sign * Math.abs(myShare);
  db.prepare("UPDATE transactions SET effective_amount = ? WHERE id = ?").run(signed, txnId);
}

export function listTransactions(opts: { monthStart?: string; monthEnd?: string } = {}): TransactionRow[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: Record<string, string> = {};
  if (opts.monthStart) { clauses.push("post_date >= @start"); params.start = opts.monthStart; }
  if (opts.monthEnd) { clauses.push("post_date <= @end"); params.end = opts.monthEnd; }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM transactions ${where} ORDER BY post_date ASC, id ASC`)
    .all(params) as TransactionRow[];
}

export function listStatements(): { id: string; filename: string; period_start: string; period_end: string; beginning_balance: number; ending_balance: number; ingested_at: string; txn_count: number }[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM transactions t WHERE t.statement_id = s.id) AS txn_count
       FROM statements s ORDER BY period_end DESC`
    )
    .all() as ReturnType<typeof listStatements>;
}

export function distinctMonths(): string[] {
  // Return YYYY-MM strings for each month that has any transactions.
  const db = getDb();
  const rows = db
    .prepare("SELECT DISTINCT substr(post_date, 1, 7) AS ym FROM transactions ORDER BY ym ASC")
    .all() as { ym: string }[];
  return rows.map((r) => r.ym);
}
