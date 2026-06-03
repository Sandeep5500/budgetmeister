import { NextResponse } from "next/server";
import { overrideCategory } from "@/lib/db";
import { ALL_CATEGORIES, type Category } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { merchant, category } = (await req.json()) as { merchant?: string; category?: Category };
  if (!merchant || !category) {
    return NextResponse.json({ error: "merchant and category required" }, { status: 400 });
  }
  if (!ALL_CATEGORIES.includes(category)) {
    return NextResponse.json({ error: `unknown category: ${category}` }, { status: 400 });
  }
  overrideCategory(merchant, category);
  return NextResponse.json({ ok: true });
}
