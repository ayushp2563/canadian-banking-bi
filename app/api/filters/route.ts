import { NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import type { FilterOptions } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const years = queryAll("SELECT DISTINCT year FROM dim_date ORDER BY year").map((row) => Number(row.year));
  const branches = queryAll(
    "SELECT branch_key, branch_name, region FROM dim_branch ORDER BY branch_key",
  ).map((row) => ({
    branch_key: Number(row.branch_key),
    branch_name: String(row.branch_name),
    region: String(row.region),
  }));
  const regions = [...new Set(branches.map((branch) => branch.region))];
  const products = queryAll(
    "SELECT product_key, product_name, category FROM dim_product ORDER BY product_key",
  ).map((row) => ({
    product_key: Number(row.product_key),
    product_name: String(row.product_name),
    category: String(row.category),
  }));
  const channels = queryAll(
    "SELECT DISTINCT channel FROM fact_transactions ORDER BY channel",
  ).map((row) => String(row.channel));
  const statuses = queryAll(
    "SELECT DISTINCT status FROM fact_transactions ORDER BY status",
  ).map((row) => String(row.status));
  const bounds = queryOne("SELECT MIN(full_date) AS min_date, MAX(full_date) AS max_date FROM dim_date");

  const payload: FilterOptions = {
    years,
    branches,
    regions,
    products,
    channels,
    statuses,
    minDate: String(bounds?.min_date ?? "2025-01-01"),
    maxDate: String(bounds?.max_date ?? "2026-12-31"),
  };

  return NextResponse.json(payload);
}
