"use client";

import { useEffect, useState } from "react";
import { formatInt } from "@/lib/format";
import type { SchemaTable } from "@/lib/types";

type SchemaPayload = {
  tables: SchemaTable[];
  quality: {
    raw_counts: { transactions: number; customers: number };
    customers_duplicates_dropped: number;
    transactions_duplicates_dropped: number;
    transactions_invalid_amounts_dropped: number;
    transactions_missing_branch_imputed: number;
    loaded_counts: { fact_transactions: number };
    data_quality_checks: Record<string, number>;
    data_quality_passed: boolean;
  };
  liveChecks: Record<string, number>;
};

export function SchemaView() {
  const [payload, setPayload] = useState<SchemaPayload | null>(null);
  const [active, setActive] = useState("fact_transactions");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/schema")
      .then((response) => response.json())
      .then(setPayload)
      .catch(() => setError("Could not load the star schema from the warehouse."));
  }, []);

  const table = payload?.tables.find((item) => item.name === active) ?? payload?.tables[0];

  if (error) return <div className="error">{error}</div>;
  if (!payload || !table) return <p className="muted">Loading star schema…</p>;

  const dimensions = payload.tables.filter((item) => item.kind === "dimension");
  const fact = payload.tables.find((item) => item.kind === "fact");

  return (
    <div className="stack">
      <section className="panel panel-pad">
        <h2 className="section-title">Star Schema Model</h2>
        <p className="muted">
          fact_transactions sits at the grain of one cleaned retail transaction and joins 1:N to four conformed dimensions.
        </p>
        <div className="star" style={{ marginTop: 16 }}>
          <div className="stack">
            {dimensions.slice(0, 2).map((item) => (
              <button key={item.name} className={`star-card ${active === item.name ? "active" : ""}`} onClick={() => setActive(item.name)}>
                <strong>{item.name}</strong>
                <div className="muted">{formatInt(item.rowCount)} rows</div>
              </button>
            ))}
          </div>
          {fact && (
            <button className={`star-card fact ${active === fact.name ? "active" : ""}`} onClick={() => setActive(fact.name)}>
              <div className="brand-kicker" style={{ color: "#0f766e" }}>Fact table</div>
              <strong>{fact.name}</strong>
              <div className="muted">{formatInt(fact.rowCount)} cleaned rows</div>
              <div className="muted">1:N from dim_date, dim_customer, dim_branch, dim_product</div>
            </button>
          )}
          <div className="stack">
            {dimensions.slice(2).map((item) => (
              <button key={item.name} className={`star-card ${active === item.name ? "active" : ""}`} onClick={() => setActive(item.name)}>
                <strong>{item.name}</strong>
                <div className="muted">{formatInt(item.rowCount)} rows</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="schema-layout">
        <aside className="panel panel-pad">
          <h2 className="section-title">Tables</h2>
          <div className="stack">
            {payload.tables.map((item) => (
              <button
                key={item.name}
                className={`preset-btn ${active === item.name ? "active" : ""}`}
                onClick={() => setActive(item.name)}
              >
                {item.name} · {formatInt(item.rowCount)}
              </button>
            ))}
          </div>
        </aside>
        <article className="panel panel-pad">
          <h2 className="section-title">{table.name}</h2>
          <p className="muted">{table.grain}</p>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Column</th>
                  <th>Type</th>
                  <th>Key</th>
                </tr>
              </thead>
              <tbody>
                {table.columns.map((column) => {
                  const fk = table.foreignKeys.find((item) => item.from === column.name);
                  return (
                    <tr key={column.name}>
                      <td>{column.name}</td>
                      <td>{column.type}</td>
                      <td>{column.pk ? "Primary key" : fk ? `FK → ${fk.table}.${fk.to}` : column.notnull ? "Required" : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <h3 className="section-title" style={{ marginTop: 16 }}>Sample rows</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {table.columns.map((column) => (
                    <th key={column.name}>{column.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.sample.map((row, index) => (
                  <tr key={index}>
                    {table.columns.map((column) => (
                      <td key={column.name}>{String(row[column.name] ?? "")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="panel panel-pad">
        <h2 className="section-title">ETL Data Quality Scorecard</h2>
        <p className="muted">
          Raw transactions {formatInt(payload.quality.raw_counts.transactions)} → clean fact rows {formatInt(payload.quality.loaded_counts.fact_transactions)}.
        </p>
        <div className="score-grid" style={{ marginTop: 12 }}>
          <div className="score"><span className="muted">Duplicate txns removed</span><strong>{formatInt(payload.quality.transactions_duplicates_dropped)}</strong></div>
          <div className="score"><span className="muted">Invalid amounts dropped</span><strong>{formatInt(payload.quality.transactions_invalid_amounts_dropped)}</strong></div>
          <div className="score"><span className="muted">Missing branches imputed</span><strong>{formatInt(payload.quality.transactions_missing_branch_imputed)}</strong></div>
          <div className="score"><span className="muted">Duplicate customers removed</span><strong>{formatInt(payload.quality.customers_duplicates_dropped)}</strong></div>
          <div className="score"><span className="muted">Orphan date keys</span><strong>{payload.liveChecks.orphan_date_keys}</strong></div>
          <div className="score"><span className="muted">Orphan customer keys</span><strong>{payload.liveChecks.orphan_customer_keys}</strong></div>
          <div className="score"><span className="muted">Orphan branch keys</span><strong>{payload.liveChecks.orphan_branch_keys}</strong></div>
          <div className="score"><span className="muted">Orphan product keys</span><strong>{payload.liveChecks.orphan_product_keys}</strong></div>
        </div>
        <p style={{ marginBottom: 0 }}>
          Live warehouse checks: {payload.quality.data_quality_passed && Object.values(payload.liveChecks).every((value) => value === 0) ? "all quality gates passed, including 0 orphan foreign keys." : "review the scorecard before using this warehouse."}
        </p>
      </section>
    </div>
  );
}
