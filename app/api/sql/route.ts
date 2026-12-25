import { NextRequest, NextResponse } from "next/server";
import { getWarehouse } from "@/lib/db";
import { assertReadOnlySql, SqlGuardError } from "@/lib/sql-guard";
import type { SqlResult } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ROWS = 500;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body with a sql field." }, { status: 400 });
  }

  const sqlInput = typeof body === "object" && body && "sql" in body ? String((body as { sql: unknown }).sql) : "";

  try {
    const sql = assertReadOnlySql(sqlInput);
    const started = performance.now();
    const stmt = getWarehouse().prepare(sql);
    const records = stmt.all() as Record<string, unknown>[];
    const elapsedMs = performance.now() - started;
    const truncated = records.length > MAX_ROWS;
    const sliced = truncated ? records.slice(0, MAX_ROWS) : records;
    const columns = sliced.length ? Object.keys(sliced[0]) : stmt.columns().map((column) => column.name);
    const rows = sliced.map((record) => columns.map((column) => record[column] ?? null));

    const payload: SqlResult = {
      columns,
      rows,
      rowCount: records.length,
      truncated,
      elapsedMs,
    };
    return NextResponse.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Query failed.";
    const status = error instanceof SqlGuardError ? 400 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
