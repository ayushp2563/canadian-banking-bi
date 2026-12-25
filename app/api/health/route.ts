import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const facts = queryOne("SELECT COUNT(*) AS n FROM fact_transactions");
  return NextResponse.json({
    ok: true,
    factRows: Number(facts?.n ?? 0),
  });
}
