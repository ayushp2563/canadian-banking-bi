import { NextResponse } from "next/server";
import fs from "node:fs";
import { queryAll, queryOne } from "@/lib/db";
import { QUALITY_REPORT_PATH } from "@/lib/paths";
import type { SchemaTable } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TABLES: { name: string; kind: "fact" | "dimension"; grain: string }[] = [
  { name: "fact_transactions", kind: "fact", grain: "1 row = 1 cleaned retail banking transaction" },
  { name: "dim_date", kind: "dimension", grain: "1 row = 1 calendar day from 2025-01-01 to 2026-12-31" },
  { name: "dim_customer", kind: "dimension", grain: "1 row = 1 synthetic retail customer" },
  { name: "dim_branch", kind: "dimension", grain: "1 row = 1 Canadian retail branch" },
  { name: "dim_product", kind: "dimension", grain: "1 row = 1 retail product" },
];

export function GET() {
  const tables: SchemaTable[] = TABLES.map((table) => {
    const columns = queryAll(`PRAGMA table_info(${table.name})`).map((row) => ({
      name: String(row.name),
      type: String(row.type),
      pk: Number(row.pk) > 0,
      notnull: Number(row.notnull) > 0,
    }));
    const foreignKeys = queryAll(`PRAGMA foreign_key_list(${table.name})`).map((row) => ({
      from: String(row.from),
      table: String(row.table),
      to: String(row.to),
    }));
    const countRow = queryOne(`SELECT COUNT(*) AS n FROM ${table.name}`);
    const sample = queryAll(`SELECT * FROM ${table.name} LIMIT 8`);
    return {
      ...table,
      rowCount: Number(countRow?.n ?? 0),
      columns,
      foreignKeys,
      sample,
    };
  });

  const quality = JSON.parse(fs.readFileSync(QUALITY_REPORT_PATH, "utf8"));
  const liveChecks = {
    duplicate_txn_ids: Number(
      queryOne(
        "SELECT COUNT(*) AS n FROM (SELECT txn_id FROM fact_transactions GROUP BY txn_id HAVING COUNT(*) > 1)",
      )?.n ?? 0,
    ),
    orphan_date_keys: Number(
      queryOne(
        "SELECT COUNT(*) AS n FROM fact_transactions f LEFT JOIN dim_date d ON f.date_key = d.date_key WHERE d.date_key IS NULL",
      )?.n ?? 0,
    ),
    orphan_customer_keys: Number(
      queryOne(
        "SELECT COUNT(*) AS n FROM fact_transactions f LEFT JOIN dim_customer c ON f.customer_key = c.customer_key WHERE c.customer_key IS NULL",
      )?.n ?? 0,
    ),
    orphan_branch_keys: Number(
      queryOne(
        "SELECT COUNT(*) AS n FROM fact_transactions f LEFT JOIN dim_branch b ON f.branch_key = b.branch_key WHERE b.branch_key IS NULL",
      )?.n ?? 0,
    ),
    orphan_product_keys: Number(
      queryOne(
        "SELECT COUNT(*) AS n FROM fact_transactions f LEFT JOIN dim_product p ON f.product_key = p.product_key WHERE p.product_key IS NULL",
      )?.n ?? 0,
    ),
  };

  return NextResponse.json({ tables, quality, liveChecks });
}
