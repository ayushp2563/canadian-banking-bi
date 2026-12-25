import { NextRequest, NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { buildFactWhere, FACT_JOINS, parseFilters } from "@/lib/filters";
import type { DashboardPayload } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function pctChange(current: number, previous: number | undefined): number | null {
  if (previous === undefined || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export function GET(request: NextRequest) {
  const filters = parseFilters(request.nextUrl.searchParams);
  const where = buildFactWhere(filters);

  const kpiRow = queryOne(
    `
    SELECT
      ROUND(COALESCE(SUM(f.amount_cad), 0), 2) AS volume,
      ROUND(COALESCE(SUM(f.fee_revenue_cad), 0), 2) AS fee,
      COUNT(*) AS txns,
      COUNT(DISTINCT f.customer_key) AS customers,
      ROUND(
        100.0 * SUM(CASE WHEN f.channel IN ('Mobile App', 'Online Banking') THEN 1 ELSE 0 END)
        / NULLIF(COUNT(*), 0),
        1
      ) AS digital_share
    ${FACT_JOINS}
    ${where.sql}
    `,
    where.params,
  );

  const monthly = queryAll(
    `
    SELECT
      printf('%04d-%02d', d.year, d.month) AS year_month,
      d.year AS year,
      d.month AS month,
      ROUND(SUM(f.amount_cad), 2) AS volume,
      ROUND(SUM(f.fee_revenue_cad), 2) AS fee,
      COUNT(*) AS txns
    ${FACT_JOINS}
    ${where.sql}
    GROUP BY d.year, d.month
    ORDER BY d.year, d.month
    `,
    where.params,
  );

  const last = monthly.at(-1);
  const prev = monthly.at(-2);
  const yoyMatch = last
    ? monthly.find(
        (row) => Number(row.year) === Number(last.year) - 1 && Number(row.month) === Number(last.month),
      )
    : undefined;

  const branches = queryAll(
    `
    SELECT
      b.branch_key,
      b.branch_name,
      b.region,
      ROUND(SUM(f.fee_revenue_cad), 2) AS fee,
      ROUND(SUM(f.amount_cad), 2) AS volume
    ${FACT_JOINS}
    ${where.sql}
    GROUP BY b.branch_key, b.branch_name, b.region
    ORDER BY fee DESC
    `,
    where.params,
  );

  const products = queryAll(
    `
    SELECT
      p.product_key,
      p.product_name,
      ROUND(SUM(f.fee_revenue_cad), 2) AS fee
    ${FACT_JOINS}
    ${where.sql}
    GROUP BY p.product_key, p.product_name
    ORDER BY fee DESC
    `,
    where.params,
  );
  const productFeeTotal = products.reduce((sum, row) => sum + Number(row.fee ?? 0), 0);

  const channelRows = queryAll(
    `
    SELECT
      f.channel,
      d.year,
      COUNT(*) AS txns
    ${FACT_JOINS}
    ${where.sql}
    GROUP BY f.channel, d.year
    ORDER BY d.year, f.channel
    `,
    where.params,
  );
  const yearTotals = new Map<number, number>();
  for (const row of channelRows) {
    const year = Number(row.year);
    yearTotals.set(year, (yearTotals.get(year) ?? 0) + Number(row.txns));
  }

  const payload: DashboardPayload = {
    kpis: {
      volume: Number(kpiRow?.volume ?? 0),
      fee: Number(kpiRow?.fee ?? 0),
      txns: Number(kpiRow?.txns ?? 0),
      customers: Number(kpiRow?.customers ?? 0),
      digitalShare: Number(kpiRow?.digital_share ?? 0),
      momFeePct: last && prev ? pctChange(Number(last.fee), Number(prev.fee)) : null,
      yoyFeePct: last && yoyMatch ? pctChange(Number(last.fee), Number(yoyMatch.fee)) : null,
      momVolumePct: last && prev ? pctChange(Number(last.volume), Number(prev.volume)) : null,
      yoyVolumePct: last && yoyMatch ? pctChange(Number(last.volume), Number(yoyMatch.volume)) : null,
    },
    monthly: monthly.map((row) => ({
      yearMonth: String(row.year_month),
      volume: Number(row.volume),
      fee: Number(row.fee),
      txns: Number(row.txns),
    })),
    branches: branches.map((row) => ({
      branchKey: Number(row.branch_key),
      branchName: String(row.branch_name),
      region: String(row.region),
      fee: Number(row.fee),
      volume: Number(row.volume),
    })),
    products: products.map((row) => ({
      productKey: Number(row.product_key),
      productName: String(row.product_name),
      fee: Number(row.fee),
      sharePct: productFeeTotal ? (Number(row.fee) / productFeeTotal) * 100 : 0,
    })),
    channels: channelRows.map((row) => {
      const year = Number(row.year);
      const txns = Number(row.txns);
      const total = yearTotals.get(year) ?? 0;
      return {
        channel: String(row.channel),
        year,
        txns,
        sharePct: total ? (txns / total) * 100 : 0,
      };
    }),
  };

  return NextResponse.json(payload);
}
