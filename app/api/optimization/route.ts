import { NextResponse } from "next/server";
import { runOptimizationLab } from "@/lib/optimization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    return NextResponse.json({ queries: runOptimizationLab() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Optimization lab failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
