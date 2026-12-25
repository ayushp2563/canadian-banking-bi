import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { OPTIMIZATION_SQL_PATH, WAREHOUSE_PATH } from "@/lib/paths";
import type { OptimizationQuery } from "@/lib/types";

const BENCHMARKS = [
  {
    id: "q1",
    title: "Filtered Branch + Date-Range + Product Aggregation",
    sql: `
      SELECT
        b.branch_name,
        p.product_name,
        COUNT(*) AS txn_count,
        ROUND(SUM(f.amount_cad), 2) AS total_volume_cad,
        ROUND(SUM(f.fee_revenue_cad), 2) AS total_fee_revenue_cad
      FROM fact_transactions f
      JOIN dim_branch b ON f.branch_key = b.branch_key
      JOIN dim_product p ON f.product_key = p.product_key
      WHERE f.status = 'Completed'
        AND f.branch_key IN (1, 2)
        AND f.date_key BETWEEN 20260701 AND 20261231
      GROUP BY b.branch_name, p.product_name
      ORDER BY total_fee_revenue_cad DESC
    `,
  },
  {
    id: "q2",
    title: "Single-Customer Transaction History Lookup",
    sql: `
      SELECT f.date_key, f.amount_cad, f.status
      FROM fact_transactions f
      WHERE f.customer_key = 42
        AND f.date_key BETWEEN 20260101 AND 20261231
      ORDER BY f.date_key DESC
    `,
  },
  {
    id: "q3",
    title: "Q4 2026 Digital Channel Performance Slice",
    sql: `
      SELECT
        f.channel,
        COUNT(*) AS txn_count,
        ROUND(SUM(f.amount_cad), 2) AS total_volume_cad,
        ROUND(SUM(f.fee_revenue_cad), 2) AS total_fee_revenue_cad
      FROM fact_transactions f
      WHERE f.date_key BETWEEN 20261001 AND 20261231
        AND f.status = 'Completed'
      GROUP BY f.channel
      ORDER BY total_volume_cad DESC
    `,
  },
] as const;

const ITERATIONS = 12;

function planLines(db: DatabaseSync, sql: string): string[] {
  const rows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as Record<string, unknown>[];
  return rows.map((row) => String(row.detail ?? Object.values(row).at(-1) ?? ""));
}

function medianMs(db: DatabaseSync, sql: string): number {
  const stmt = db.prepare(sql);
  stmt.all();
  const timings: number[] = [];
  for (let i = 0; i < ITERATIONS; i += 1) {
    const start = performance.now();
    stmt.all();
    timings.push(performance.now() - start);
  }
  timings.sort((a, b) => a - b);
  return timings[Math.floor(timings.length / 2)];
}

function measure(db: DatabaseSync, sql: string) {
  return {
    plan: planLines(db, sql),
    medianMs: medianMs(db, sql),
  };
}

let cached: OptimizationQuery[] | null = null;

export function runOptimizationLab(): OptimizationQuery[] {
  if (cached) return cached;

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "banking-opt-"));
  const tempDb = path.join(tempDir, "banking_dw.db");
  fs.copyFileSync(WAREHOUSE_PATH, tempDb);

  const db = new DatabaseSync(tempDb);
  try {
    db.exec(`
      DROP INDEX IF EXISTS idx_fact_status_branch_date_prod;
      DROP INDEX IF EXISTS idx_fact_customer_date;
      DROP INDEX IF EXISTS idx_fact_date_status_channel;
    `);
    try {
      db.exec("DELETE FROM sqlite_stat1;");
    } catch {
      // sqlite_stat1 may not exist before the first ANALYZE.
    }

    const before = BENCHMARKS.map((query) => ({
      ...query,
      ...measure(db, query.sql),
    }));

    db.exec(fs.readFileSync(OPTIMIZATION_SQL_PATH, "utf8"));

    const after = BENCHMARKS.map((query) => ({
      ...query,
      ...measure(db, query.sql),
    }));

    cached = before.map((item, index) => {
      const next = after[index];
      return {
        id: item.id,
        title: item.title,
        sql: item.sql.trim(),
        beforeMs: item.medianMs,
        afterMs: next.medianMs,
        speedup: item.medianMs / Math.max(next.medianMs, 1e-6),
        beforePlan: item.plan,
        afterPlan: next.plan,
      };
    });
    return cached;
  } finally {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
