import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { DOWNLOADS, ROOT_DIR, type DownloadId } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!(id in DOWNLOADS)) {
    return NextResponse.json({ error: "Unknown download." }, { status: 404 });
  }

  const file = DOWNLOADS[id as DownloadId];
  const absolute = path.join(ROOT_DIR, file.relativePath);
  const resolvedRoot = path.resolve(ROOT_DIR);
  const resolvedFile = path.resolve(absolute);
  if (!resolvedFile.startsWith(resolvedRoot + path.sep)) {
    return NextResponse.json({ error: "Invalid download path." }, { status: 400 });
  }
  if (!fs.existsSync(resolvedFile)) {
    return NextResponse.json({ error: "File is missing." }, { status: 404 });
  }

  const buffer = fs.readFileSync(resolvedFile);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
