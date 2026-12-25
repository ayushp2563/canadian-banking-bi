"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCadCompact, formatDelta, formatInt, formatPct } from "@/lib/format";
import type { DashboardPayload, FilterOptions } from "@/lib/types";

type UiFilters = {
  year: string;
  dateFrom: string;
  dateTo: string;
  branch: string;
  region: string;
  product: string;
  channel: string;
  status: string;
};

const DEFAULT_FILTERS: UiFilters = {
  year: "",
  dateFrom: "",
  dateTo: "",
  branch: "",
  region: "",
  product: "",
  channel: "",
  status: "Completed",
};

const PRODUCT_COLORS = ["#0F2744", "#0D9488", "#D97706", "#2563EB", "#64748B", "#0891B2"];
const BRANCH_COLORS = ["#0F2744", "#0F2744", "#0D9488", "#0D9488", "#0D9488", "#64748B", "#64748B", "#64748B"];
const PRODUCT_SHORT: Record<string, string> = {
  "Everyday Chequing": "Chequing",
  "High-Interest Savings": "Savings",
  "Cashback Credit Card": "Credit Card",
  "Residential Mortgage": "Mortgage",
  "Guaranteed Investment Certificate (GIC)": "GIC",
  "Personal Line of Credit": "Line of Credit",
};

function toQuery(filters: UiFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return params.toString();
}

function Delta({ label, value }: { label: string; value: number | null }) {
  const tone = value === null ? "" : value >= 0 ? "delta-up" : "delta-down";
  return (
    <div className="kpi-delta">
      {label} <span className={tone}>{formatDelta(value)}</span>
    </div>
  );
}

export function DashboardView() {
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [filters, setFilters] = useState<UiFilters>(DEFAULT_FILTERS);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/filters")
      .then((response) => response.json())
      .then(setOptions)
      .catch(() => setError("Could not load filter values from the warehouse."));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/dashboard?${toQuery(filters)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Dashboard query failed");
        return response.json();
      })
      .then((payload: DashboardPayload) => {
        setData(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Could not refresh the executive dashboard.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [filters]);

  const monthlyChart = useMemo(
    () =>
      (data?.monthly ?? []).map((row) => ({
        ...row,
        volumeM: row.volume / 1_000_000,
        feeK: row.fee / 1_000,
      })),
    [data],
  );

  const channelChart = useMemo(() => {
    const channels = ["Mobile App", "Online Banking", "Branch", "ATM"];
    return channels.map((channel) => {
      const row: Record<string, string | number> = { channel };
      for (const item of data?.channels ?? []) {
        if (item.channel === channel) row[String(item.year)] = Number(item.sharePct.toFixed(1));
      }
      return row;
    });
  }, [data]);

  function update<K extends keyof UiFilters>(key: K, value: string) {
    setFilters((current) => {
      const next = { ...current, [key]: value };
      if (key === "region" && next.branch && options) {
        const selected = options.branches.find((branch) => String(branch.branch_key) === next.branch);
        if (value && selected && selected.region !== value) next.branch = "";
      }
      return next;
    });
  }

  const visibleBranches = (options?.branches ?? []).filter(
    (branch) => !filters.region || branch.region === filters.region,
  );

  return (
    <div className="stack">
      <section className="panel panel-pad">
        <div className="toolbar" style={{ justifyContent: "space-between", marginBottom: 12 }}>
          <h2 className="section-title" style={{ margin: 0 }}>Cross-filters</h2>
          <button className="ghost-btn" style={{ width: "auto" }} onClick={() => setFilters(DEFAULT_FILTERS)}>
            Reset filters
          </button>
        </div>
        <div className="filters">
          <div className="filter">
            <label htmlFor="year">Year</label>
            <select id="year" value={filters.year} onChange={(event) => update("year", event.target.value)}>
              <option value="">2025–2026</option>
              {options?.years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
          <div className="filter">
            <label htmlFor="dateFrom">From</label>
            <input id="dateFrom" type="date" min={options?.minDate} max={options?.maxDate} value={filters.dateFrom} onChange={(event) => update("dateFrom", event.target.value)} />
          </div>
          <div className="filter">
            <label htmlFor="dateTo">To</label>
            <input id="dateTo" type="date" min={options?.minDate} max={options?.maxDate} value={filters.dateTo} onChange={(event) => update("dateTo", event.target.value)} />
          </div>
          <div className="filter">
            <label htmlFor="region">Region</label>
            <select id="region" value={filters.region} onChange={(event) => update("region", event.target.value)}>
              <option value="">All regions</option>
              {options?.regions.map((region) => (
                <option key={region} value={region}>{region}</option>
              ))}
            </select>
          </div>
          <div className="filter">
            <label htmlFor="branch">Branch</label>
            <select id="branch" value={filters.branch} onChange={(event) => update("branch", event.target.value)}>
              <option value="">All branches</option>
              {visibleBranches.map((branch) => (
                <option key={branch.branch_key} value={branch.branch_key}>{branch.branch_name}</option>
              ))}
            </select>
          </div>
          <div className="filter">
            <label htmlFor="product">Product</label>
            <select id="product" value={filters.product} onChange={(event) => update("product", event.target.value)}>
              <option value="">All products</option>
              {options?.products.map((product) => (
                <option key={product.product_key} value={product.product_key}>{product.product_name}</option>
              ))}
            </select>
          </div>
          <div className="filter">
            <label htmlFor="channel">Channel</label>
            <select id="channel" value={filters.channel} onChange={(event) => update("channel", event.target.value)}>
              <option value="">All channels</option>
              {options?.channels.map((channel) => (
                <option key={channel} value={channel}>{channel}</option>
              ))}
            </select>
          </div>
          <div className="filter">
            <label htmlFor="status">Status</label>
            <select id="status" value={filters.status} onChange={(event) => update("status", event.target.value)}>
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="Reversed">Reversed</option>
              <option value="All">All statuses</option>
            </select>
          </div>
        </div>
      </section>

      {error && <div className="error">{error}</div>}

      <section className="kpi-grid">
        <article className="panel kpi">
          <div className="kpi-label">Total Volume (CAD)</div>
          <div className="kpi-value">{data ? formatCadCompact(data.kpis.volume) : "—"}</div>
          <Delta label="MoM volume" value={data?.kpis.momVolumePct ?? null} />
          <Delta label="YoY volume" value={data?.kpis.yoyVolumePct ?? null} />
        </article>
        <article className="panel kpi">
          <div className="kpi-label">Total Fee Revenue</div>
          <div className="kpi-value">{data ? formatCadCompact(data.kpis.fee) : "—"}</div>
          <Delta label="MoM fee" value={data?.kpis.momFeePct ?? null} />
          <Delta label="YoY fee" value={data?.kpis.yoyFeePct ?? null} />
        </article>
        <article className="panel kpi">
          <div className="kpi-label">Completed Txns</div>
          <div className="kpi-value">{data ? formatInt(data.kpis.txns) : "—"}</div>
          <div className="kpi-delta">{filters.status === "All" ? "All statuses" : filters.status}</div>
        </article>
        <article className="panel kpi">
          <div className="kpi-label">Active Customers</div>
          <div className="kpi-value">{data ? formatInt(data.kpis.customers) : "—"}</div>
          <div className="kpi-delta">Distinct customers in the current slice</div>
        </article>
        <article className="panel kpi">
          <div className="kpi-label">Digital Channel Share</div>
          <div className="kpi-value">{data ? formatPct(data.kpis.digitalShare) : "—"}</div>
          <div className="kpi-delta">Mobile App + Online Banking</div>
        </article>
      </section>

      <section className="chart-grid">
        <article className="panel panel-pad">
          <h2 className="section-title">Monthly Volume (CAD $M) & Fee Revenue (CAD $K)</h2>
          <div className="chart-box">
            <ResponsiveContainer>
              <ComposedChart data={monthlyChart}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="yearMonth" tick={{ fontSize: 11 }} interval={2} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="volumeM" name="Volume ($M CAD)" fill="#93C5FD" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" dataKey="feeK" name="Fee Revenue ($K CAD)" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel panel-pad">
          <h2 className="section-title">Fee Revenue Performance by Canadian Branch</h2>
          <div className="chart-box">
            <ResponsiveContainer>
              <BarChart data={data?.branches ?? []} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}K`} />
                <YAxis type="category" dataKey="branchName" width={150} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => formatCadCompact(Number(value))} />
                <Bar
                  dataKey="fee"
                  name="Fee Revenue"
                  radius={[0, 4, 4, 0]}
                  onClick={(entry) => {
                    const key = (entry as { branchKey?: number }).branchKey;
                    if (key) update("branch", String(key));
                  }}
                >
                  {(data?.branches ?? []).map((branch, index) => (
                    <Cell key={branch.branchKey} fill={BRANCH_COLORS[index] ?? "#64748B"} cursor="pointer" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel panel-pad">
          <h2 className="section-title">Product Mix — Total Fee Revenue Contribution</h2>
          <div className="chart-box">
            <ResponsiveContainer>
              <BarChart data={(data?.products ?? []).map((product) => ({
                ...product,
                shortName: PRODUCT_SHORT[product.productName] ?? product.productName,
              }))}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fontSize: 11 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}K`} />
                <Tooltip
                  formatter={(value, _name, item) => {
                    const share = (item?.payload as { sharePct?: number } | undefined)?.sharePct ?? 0;
                    return [`${formatCadCompact(Number(value))} (${share.toFixed(1)}%)`, "Fee Revenue"];
                  }}
                />
                <Bar
                  dataKey="fee"
                  name="Fee Revenue"
                  radius={[4, 4, 0, 0]}
                  onClick={(entry) => {
                    const key = (entry as { productKey?: number }).productKey;
                    if (key) update("product", String(key));
                  }}
                >
                  {(data?.products ?? []).map((product, index) => (
                    <Cell key={product.productKey} fill={PRODUCT_COLORS[index] ?? "#64748B"} cursor="pointer" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel panel-pad">
          <h2 className="section-title">Channel Adoption Shift (2025 vs 2026)</h2>
          <div className="chart-box">
            <ResponsiveContainer>
              <BarChart data={channelChart}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="channel" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} unit="%" />
                <Tooltip formatter={(value) => `${Number(value).toFixed(1)}%`} />
                <Legend />
                <Bar dataKey="2025" name="2025" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="2026" name="2026" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <p className="muted" style={{ margin: 0 }}>
        {loading ? "Refreshing warehouse slice…" : "Click a branch or product bar to cross-filter the dashboard. Default KPIs use completed transactions, matching the Power BI executive view."}
      </p>
    </div>
  );
}
