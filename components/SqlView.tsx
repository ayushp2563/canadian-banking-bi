"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCell } from "@/lib/format";
import type { OptimizationQuery, SqlResult } from "@/lib/types";

type Preset = { id: string; title: string; sql: string };

export function SqlView() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePreset, setActivePreset] = useState<string>("q1");
  const [sql, setSql] = useState("");
  const [result, setResult] = useState<SqlResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [lab, setLab] = useState<OptimizationQuery[] | null>(null);
  const [labError, setLabError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/sql/presets")
      .then((response) => response.json())
      .then((payload: { presets: Preset[] }) => {
        setPresets(payload.presets);
        if (payload.presets[0]) {
          setActivePreset(payload.presets[0].id);
          setSql(payload.presets[0].sql);
        }
      })
      .catch(() => setError("Could not load the advanced SQL presets."));

    fetch("/api/optimization")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Optimization lab failed");
        setLab(payload.queries);
      })
      .catch(() => setLabError("Could not run the live index optimization lab."));
  }, []);

  async function runQuery(nextSql = sql) {
    setRunning(true);
    setError(null);
    try {
      const response = await fetch("/api/sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: nextSql }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Query failed");
      setResult(payload);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Query failed");
    } finally {
      setRunning(false);
    }
  }

  const maxMs = useMemo(() => {
    if (!lab?.length) return 1;
    return Math.max(...lab.flatMap((query) => [query.beforeMs, query.afterMs]), 0.01);
  }, [lab]);

  return (
    <div className="stack">
      <section className="sql-layout">
        <aside className="panel panel-pad">
          <h2 className="section-title">Advanced SQL presets</h2>
          <div className="stack">
            {presets.map((preset) => (
              <button
                key={preset.id}
                className={`preset-btn ${activePreset === preset.id ? "active" : ""}`}
                onClick={() => {
                  setActivePreset(preset.id);
                  setSql(preset.sql);
                  void runQuery(preset.sql);
                }}
              >
                {preset.id.toUpperCase()} · {preset.title}
              </button>
            ))}
          </div>
        </aside>
        <article className="panel panel-pad stack">
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <h2 className="section-title" style={{ margin: 0 }}>Read-only SQL editor</h2>
            <button className="primary-btn" style={{ width: "auto" }} onClick={() => void runQuery()} disabled={running}>
              {running ? "Running…" : "Run SELECT / WITH"}
            </button>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            Queries run against the live banking_dw.db warehouse. Only a single SELECT or WITH statement is accepted.
          </p>
          <textarea className="sql-editor" value={sql} onChange={(event) => setSql(event.target.value)} spellCheck={false} />
          {error && <div className="error">{error}</div>}
          {result && (
            <>
              <div className="muted">
                {result.rowCount.toLocaleString("en-CA")} rows · {result.elapsedMs.toFixed(2)} ms
                {result.truncated ? " · showing the first 500 rows" : ""}
              </div>
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      {result.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, index) => (
                      <tr key={index}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex}>{formatCell(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </article>
      </section>

      <section className="panel panel-pad">
        <h2 className="section-title">Composite Index Optimization Lab</h2>
        <p className="muted">
          Live before/after timings on a temporary copy of the warehouse. Composite covering indexes turn full scans into
          SEARCH USING COVERING INDEX plans.
        </p>
        {labError && <div className="error">{labError}</div>}
        {!lab && !labError && <p className="muted">Measuring query plans…</p>}
        <div className="stack" style={{ marginTop: 12 }}>
          {lab?.map((query) => (
            <article key={query.id} className="panel panel-pad">
              <div className="toolbar" style={{ justifyContent: "space-between" }}>
                <strong>{query.title}</strong>
                <span className="badge" style={{ color: "#0f766e", background: "#ecfeff", borderColor: "#99f6e4" }}>
                  {query.speedup.toFixed(1)}x faster
                </span>
              </div>
              <div className="speed-row">
                <span>Before {query.beforeMs.toFixed(3)} ms</span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${(query.beforeMs / maxMs) * 100}%`, background: "#94A3B8" }} /></div>
                <span />
              </div>
              <div className="speed-row">
                <span>After {query.afterMs.toFixed(3)} ms</span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${(query.afterMs / maxMs) * 100}%`, background: "#0D9488" }} /></div>
                <span />
              </div>
              <div className="chart-grid" style={{ marginTop: 10 }}>
                <div>
                  <div className="muted">Before EXPLAIN QUERY PLAN</div>
                  <pre className="plan">{query.beforePlan.join("\n")}</pre>
                </div>
                <div>
                  <div className="muted">After EXPLAIN QUERY PLAN</div>
                  <pre className="plan">{query.afterPlan.join("\n")}</pre>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
