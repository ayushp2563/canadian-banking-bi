"""
SQL Query Optimization Benchmark Runner.

Measures real wall-clock execution time and EXPLAIN QUERY PLAN output
BEFORE and AFTER adding targeted composite indexes from sql/03_query_optimization.sql.
Writes observed results to outputs/sql_benchmark_report.md and leaves the warehouse indexed.
"""

from __future__ import annotations

import sqlite3
import statistics
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
WAREHOUSE_PATH = BASE_DIR / "data" / "warehouse" / "banking_dw.db"
OPT_SQL_PATH = BASE_DIR / "sql" / "03_query_optimization.sql"
REPORT_PATH = BASE_DIR / "outputs" / "sql_benchmark_report.md"

BENCHMARK_QUERIES = [
    (
        "Q1: Filtered Branch + Date-Range + Product Aggregation",
        """
        SELECT
            b.branch_name,
            p.product_name,
            COUNT(*) AS txn_count,
            ROUND(SUM(f.amount_cad), 2) AS total_volume_cad,
            ROUND(SUM(f.fee_revenue_cad), 2) AS total_fee_revenue_cad
        FROM fact_transactions f
        JOIN dim_branch b  ON f.branch_key = b.branch_key
        JOIN dim_product p ON f.product_key = p.product_key
        WHERE f.status = 'Completed'
          AND f.branch_key IN (1, 2)
          AND f.date_key BETWEEN 20260701 AND 20261231
        GROUP BY b.branch_name, p.product_name
        ORDER BY total_fee_revenue_cad DESC;
        """,
    ),
    (
        "Q2: Single-Customer Transaction History Lookup (Drilldown)",
        """
        SELECT
            f.date_key,
            f.amount_cad,
            f.status
        FROM fact_transactions f
        WHERE f.customer_key = 42
          AND f.date_key BETWEEN 20260101 AND 20261231
        ORDER BY f.date_key DESC;
        """,
    ),
    (
        "Q3: Q4 2026 Digital Channel Performance Slice",
        """
        SELECT
            f.channel,
            COUNT(*) AS txn_count,
            ROUND(SUM(f.amount_cad), 2) AS total_volume_cad,
            ROUND(SUM(f.fee_revenue_cad), 2) AS total_fee_revenue_cad
        FROM fact_transactions f
        WHERE f.date_key BETWEEN 20261001 AND 20261231
          AND f.status = 'Completed'
        GROUP BY f.channel
        ORDER BY total_volume_cad DESC;
        """,
    ),
]

ITERATIONS = 40
TICK = chr(96)
FENCE = TICK * 3


def drop_custom_indexes(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        DROP INDEX IF EXISTS idx_fact_status_branch_date_prod;
        DROP INDEX IF EXISTS idx_fact_customer_date;
        DROP INDEX IF EXISTS idx_fact_date_status_channel;
        """
    )
    try:
        conn.execute("DELETE FROM sqlite_stat1;")
    except sqlite3.OperationalError:
        pass


def measure_query(conn: sqlite3.Connection, sql: str, iterations: int = ITERATIONS) -> dict:
    plan_rows = conn.execute(f"EXPLAIN QUERY PLAN {sql}").fetchall()
    plan_lines = [r[3] for r in plan_rows]
    rows = conn.execute(sql).fetchall()
    timings_ms = []
    for _ in range(iterations):
        t0 = time.perf_counter()
        conn.execute(sql).fetchall()
        timings_ms.append((time.perf_counter() - t0) * 1000.0)
    return {
        "row_count": len(rows),
        "plan": plan_lines,
        "median_ms": statistics.median(timings_ms),
        "mean_ms": statistics.mean(timings_ms),
        "min_ms": min(timings_ms),
    }


def main() -> None:
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    opt_sql = OPT_SQL_PATH.read_text(encoding="utf-8")

    with sqlite3.connect(WAREHOUSE_PATH) as conn:
        drop_custom_indexes(conn)
        before_results = [(t, measure_query(conn, s)) for t, s in BENCHMARK_QUERIES]

        conn.executescript(opt_sql)
        after_results = [(t, measure_query(conn, s)) for t, s in BENCHMARK_QUERIES]

    lines = [
        "# SQL Query Optimization Benchmark Report",
        "",
        f"- **Warehouse:** {TICK}data/warehouse/banking_dw.db{TICK} (52,500 fact rows)",
        f"- **Method:** {ITERATIONS} timed runs per query (after 1 warm-up run), comparing **BEFORE** vs **AFTER** composite covering indexes ({TICK}sql/03_query_optimization.sql{TICK}).",
        "",
        "## Summary Results (Median Wall-Clock Latency)",
        "",
        "| Benchmark Query | Rows | Before (ms) | After (ms) | Speedup | Plan Change |",
        "| --- | ---: | ---: | ---: | ---: | --- |",
    ]

    for (title, b), (_, a) in zip(before_results, after_results):
        speedup = b["median_ms"] / max(a["median_ms"], 1e-6)
        b_scan = next((p for p in b["plan"] if "fact_transactions" in p), b["plan"][0])
        a_scan = next((p for p in a["plan"] if "fact_transactions" in p), a["plan"][0])
        lines.append(
            f"| {title} | {a['row_count']} | {b['median_ms']:.3f} | {a['median_ms']:.3f} | **{speedup:.1f}x** | {TICK}{b_scan}{TICK} -> {TICK}{a_scan}{TICK} |"
        )

    lines.extend(["", f"## Detailed {TICK}EXPLAIN QUERY PLAN{TICK} Output", ""])
    for (title, b), (_, a) in zip(before_results, after_results):
        speedup = b["median_ms"] / max(a["median_ms"], 1e-6)
        lines.append(f"### {title}")
        lines.append(f"- **Before:** median {TICK}{b['median_ms']:.3f} ms{TICK} (mean {TICK}{b['mean_ms']:.3f} ms{TICK})")
        lines.append(f"{FENCE}text")
        lines.extend(b["plan"])
        lines.append(FENCE)
        lines.append(f"- **After:** median {TICK}{a['median_ms']:.3f} ms{TICK} (mean {TICK}{a['mean_ms']:.3f} ms{TICK}) — **{speedup:.1f}x faster**")
        lines.append(f"{FENCE}text")
        lines.extend(a["plan"])
        lines.append(FENCE)
        lines.append("")

    REPORT_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote benchmark report to {REPORT_PATH}")
    for (title, b), (_, a) in zip(before_results, after_results):
        speedup = b["median_ms"] / max(a["median_ms"], 1e-6)
        print(f"  {title}: {b['median_ms']:.3f} ms -> {a['median_ms']:.3f} ms ({speedup:.1f}x)")


if __name__ == "__main__":
    main()
