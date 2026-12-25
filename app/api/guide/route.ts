import { NextResponse } from "next/server";
import fs from "node:fs";
import { GUIDE_PATH } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const markdown = fs.readFileSync(GUIDE_PATH, "utf8");
  return NextResponse.json({ markdown });
}
