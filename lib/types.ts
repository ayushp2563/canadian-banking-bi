export type FilterOptions = {
  years: number[];
  branches: { branch_key: number; branch_name: string; region: string }[];
  regions: string[];
  products: { product_key: number; product_name: string; category: string }[];
  channels: string[];
  statuses: string[];
  minDate: string;
  maxDate: string;
};

export type DashboardPayload = {
  kpis: {
    volume: number;
    fee: number;
    txns: number;
    customers: number;
    digitalShare: number;
    momFeePct: number | null;
    yoyFeePct: number | null;
    momVolumePct: number | null;
    yoyVolumePct: number | null;
  };
  monthly: {
    yearMonth: string;
    volume: number;
    fee: number;
    txns: number;
  }[];
  branches: {
    branchKey: number;
    branchName: string;
    region: string;
    fee: number;
    volume: number;
  }[];
  products: {
    productKey: number;
    productName: string;
    fee: number;
    sharePct: number;
  }[];
  channels: {
    channel: string;
    year: number;
    txns: number;
    sharePct: number;
  }[];
};

export type SchemaTable = {
  name: string;
  kind: "fact" | "dimension";
  grain: string;
  rowCount: number;
  columns: { name: string; type: string; pk: boolean; notnull: boolean }[];
  foreignKeys: { from: string; table: string; to: string }[];
  sample: Record<string, unknown>[];
};

export type SqlResult = {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
  elapsedMs: number;
};

export type OptimizationQuery = {
  id: string;
  title: string;
  sql: string;
  beforeMs: number;
  afterMs: number;
  speedup: number;
  beforePlan: string[];
  afterPlan: string[];
};
