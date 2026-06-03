import { NextResponse } from "next/server";
import { setEffectiveAmount } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { txnId, myShare } = (await req.json()) as { txnId?: string; myShare?: number | null };
  if (!txnId) {
    return NextResponse.json({ error: "txnId required" }, { status: 400 });
  }
  // myShare === null OR undefined: clear the override.
  // myShare > 0: set the override (we always store unsigned magnitude internally).
  if (myShare !== null && myShare !== undefined) {
    if (typeof myShare !== "number" || isNaN(myShare) || myShare <= 0) {
      return NextResponse.json({ error: "myShare must be a positive number or null" }, { status: 400 });
    }
  }
  setEffectiveAmount(txnId, myShare ?? null);
  return NextResponse.json({ ok: true });
}
