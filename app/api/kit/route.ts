import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { DOWNLOADS, KIT_FILES, ROOT_DIR } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const files = Object.entries(KIT_FILES).map(([id, file]) => ({
    id,
    title: file.title,
    language: file.language,
    filename: path.basename(file.relativePath),
    content: fs.readFileSync(path.join(ROOT_DIR, file.relativePath), "utf8"),
  }));

  const downloads = Object.entries(DOWNLOADS).map(([id, file]) => {
    const absolute = path.join(ROOT_DIR, file.relativePath);
    const stats = fs.statSync(absolute);
    return {
      id,
      filename: file.filename,
      bytes: stats.size,
    };
  });

  return NextResponse.json({ files, downloads });
}
