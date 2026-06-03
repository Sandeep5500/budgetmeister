import { NextResponse } from "next/server";
import { parseChaseStatement } from "@/lib/parser";
import { ingestStatement } from "@/lib/db";
import { categorizeTxn } from "@/lib/categorizer";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const files = form.getAll("files");
    if (files.length === 0) {
      return NextResponse.json({ error: "No files uploaded" }, { status: 400 });
    }
    const results = [];
    for (const f of files) {
      if (!(f instanceof File)) continue;
      if (!f.name.toLowerCase().endsWith(".pdf")) {
        results.push({ filename: f.name, error: "Not a PDF" });
        continue;
      }
      const buf = Buffer.from(await f.arrayBuffer());
      try {
        const stmt = await parseChaseStatement(buf);
        const res = ingestStatement(f.name, stmt, categorizeTxn);
        results.push({
          filename: f.name,
          period: `${stmt.period.start} → ${stmt.period.end}`,
          parsed: stmt.transactions.length,
          inserted: res.insertedTxns,
          dup: res.skippedTxns,
          alreadyIngested: res.alreadyIngestedStatement,
        });
      } catch (e: unknown) {
        results.push({ filename: f.name, error: (e as Error).message });
      }
    }
    return NextResponse.json({ results });
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
