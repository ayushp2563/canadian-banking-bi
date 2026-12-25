import { NextResponse } from "next/server";
import { loadSqlPresets } from "@/lib/presets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ presets: loadSqlPresets() });
}
