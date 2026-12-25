export const REGIONS = [
  "GTA",
  "Northern Ontario",
  "Eastern Ontario",
  "Western Canada",
  "Quebec",
] as const;

export const CHANNELS = ["Mobile App", "Online Banking", "Branch", "ATM"] as const;
export const STATUSES = ["Completed", "Pending", "Reversed"] as const;

export type DashboardFilters = {
  year?: number;
  dateFrom?: string;
  dateTo?: string;
  branchKey?: number;
  region?: string;
  productKey?: number;
  channel?: string;
  status: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function asInt(value: string | null, min: number, max: number): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return undefined;
  return parsed;
}

export function parseFilters(searchParams: URLSearchParams): DashboardFilters {
  const year = asInt(searchParams.get("year"), 2025, 2026);
  const branchKey = asInt(searchParams.get("branch"), 1, 8);
  const productKey = asInt(searchParams.get("product"), 1, 6);
  const regionRaw = searchParams.get("region") ?? "";
  const channelRaw = searchParams.get("channel") ?? "";
  const statusRaw = searchParams.get("status") ?? "Completed";
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";

  return {
    year,
    dateFrom: DATE_RE.test(dateFrom) ? dateFrom : undefined,
    dateTo: DATE_RE.test(dateTo) ? dateTo : undefined,
    branchKey,
    region: REGIONS.includes(regionRaw as (typeof REGIONS)[number]) ? regionRaw : undefined,
    productKey,
    channel: CHANNELS.includes(channelRaw as (typeof CHANNELS)[number]) ? channelRaw : undefined,
    status:
      statusRaw === "All" || STATUSES.includes(statusRaw as (typeof STATUSES)[number])
        ? statusRaw
        : "Completed",
  };
}

export function dateToKey(isoDate: string): number {
  return Number(isoDate.replaceAll("-", ""));
}

export function buildFactWhere(filters: DashboardFilters): { sql: string; params: (string | number)[] } {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filters.status !== "All") {
    clauses.push("f.status = ?");
    params.push(filters.status);
  }
  if (filters.year) {
    clauses.push("d.year = ?");
    params.push(filters.year);
  }
  if (filters.dateFrom) {
    clauses.push("f.date_key >= ?");
    params.push(dateToKey(filters.dateFrom));
  }
  if (filters.dateTo) {
    clauses.push("f.date_key <= ?");
    params.push(dateToKey(filters.dateTo));
  }
  if (filters.branchKey) {
    clauses.push("f.branch_key = ?");
    params.push(filters.branchKey);
  }
  if (filters.region) {
    clauses.push("b.region = ?");
    params.push(filters.region);
  }
  if (filters.productKey) {
    clauses.push("f.product_key = ?");
    params.push(filters.productKey);
  }
  if (filters.channel) {
    clauses.push("f.channel = ?");
    params.push(filters.channel);
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

export const FACT_JOINS = `
  FROM fact_transactions f
  JOIN dim_date d ON f.date_key = d.date_key
  JOIN dim_branch b ON f.branch_key = b.branch_key
  JOIN dim_product p ON f.product_key = p.product_key
  JOIN dim_customer c ON f.customer_key = c.customer_key
`;
