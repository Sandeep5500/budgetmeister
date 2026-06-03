# Budgetmeister

A local, space-themed personal-finance dashboard for **Chase Total Checking** statements. Drop a PDF, get categorized spending, monthly trends, subscription tracking, and savings opportunities. Nothing leaves your machine.

![screenshot](docs/screenshot.png)

## What it does

- **Parses Chase checking-statement PDFs** using pdfjs positional extraction (text-only parsing kept losing the amount column on multi-line wires; this version reconstructs the true table by Y coordinate).
- **Auto-categorizes** transactions with a rule-based engine — 19 sub-categories rolled up into 6 main buckets (Food & Drink, Transport, Lifestyle, Bills & Recurring, Money Movement, Other).
- **Manual overrides persist** across re-ingestion. Re-categorizing a merchant once applies to every past + future transaction with that merchant.
- **Split-aware**: mark any transaction as split, type your real share, and the dashboards show that instead of the full charge (struck-through). Plus a heuristic — total Zelle inflows for the month are split equally and subtracted from the top 2 spending categories, since most peer Zelles are reimbursements for big-ticket items. Zelle outflows count as "Other" spending so they aren't invisible.
- **Three dashboards**:
  - **🎛️ Control Center** — spending trend chart (line / fallback bar with <3 months data) + horizontal-bar breakdown of the selected month + transactions list with sortable columns (amount/date/category-grouped). Click a bar to filter txns. Click the "Total" pill to overlay total spend.
  - **💳 Subscriptions** — active (seen ≤40 days) vs past, grouped by type (Streaming, AI & Dev Tools, Cloud & Storage, News, Fitness, Productivity, Gaming, Other). Chase-tagged + inferred (3+ months, monthly cadence, tight amount equality) with ▲/▼ price-change indicators.
  - **☄️ Trajectory** — savings opportunities: which categories spent more than the prior-month average, with $/month and $/year savings estimates.

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind · SQLite (better-sqlite3) · Recharts · pdf-parse / pdfjs.

Everything is **local-only**. SQLite database lives at `data/budgetmeister.db`. No external services, no API keys, no telemetry.

## Run it

```bash
npm install
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

## Get data in

Two ways:

**1. Drag-and-drop in the browser** — upload zone on the home page accepts multiple PDFs at once.

**2. Bulk ingest from a folder** —

```bash
npx tsx scripts/ingest.ts statements
```

Re-uploading is safe: transactions are deduped by a stable hash (date + amount + balance + description).

### Where to get the PDFs

Log into chase.com → **Statements & documents** → download the monthly PDF for your checking account. Two years of history are typically available.

## Privacy

- All data is parsed, stored, and queried locally.
- The SQLite file is in `data/` (gitignored).
- The `statements/` folder is also gitignored — your raw PDFs never get committed.

## Customizing categories

- Click any category pill in the transaction list to override the category for that merchant. The override applies retroactively to every txn with the same merchant and persists for future ingests.
- Rules live in [lib/categorizer.ts](lib/categorizer.ts). The auto-categorizer is regex-driven; adding new merchants is a one-line change.

## Architecture notes

- [lib/parser.ts](lib/parser.ts) — Chase statement PDF parser, positional extraction via pdfjs.
- [lib/db.ts](lib/db.ts) — SQLite schema + migrations. New columns are added via runtime `ALTER TABLE` checks so existing databases upgrade in place.
- [lib/queries.ts](lib/queries.ts) — aggregations: monthly category totals, recurring detection, savings opportunities, Zelle inflow redistribution.
- [lib/categorizer.ts](lib/categorizer.ts) — rule-based merchant → category mapping + subscription sub-type classifier.

## License

Personal use. No formal license.
