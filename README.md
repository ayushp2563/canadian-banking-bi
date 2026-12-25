# Canadian Retail Banking Analytics & Executive BI Pipeline

An end-to-end Business Intelligence, SQL Data Modeling, ETL, Excel Reporting, and Power BI analytics portfolio project modeled on Canadian retail banking operations across 8 major branches (Toronto, North York, Mississauga, Sudbury, Ottawa, Vancouver, Calgary, Montreal) over 24 months (Jan 2025 – Dec 2026).

> **Note on Data:** All records in this repository are **100% synthetic** and deterministically generated (`src/generate_raw_data.py`) for portfolio demonstration and hands-on analytics learning.

![Executive BI Dashboard Preview](outputs/dashboard_preview.png)

---

## Live Web Application

This repository also ships a recruiter-ready Next.js app backed by the real SQLite star schema (`data/warehouse/banking_dw.db`).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app has five views:

1. **Executive BI Dashboard** — live KPI cards, MoM/YoY deltas, and cross-filters for year, date range, region, branch, product, channel, and status.
2. **Star Schema & ETL Quality** — table diagram, live row counts, sample rows, and the cleaning scorecard (54,020 raw → 52,500 clean).
3. **SQL Explorer & Index Lab** — the 6 advanced queries, a read-only `SELECT`/`WITH` editor, and before/after covering-index plans.
4. **Excel, Power Query, VBA & Power BI Kit** — syntax-highlighted source plus one-click downloads.
5. **Learn & Build Guide** — the hands-on walkthrough with checklist progress saved in the browser.

The header and footer mark the dataset as 100% synthetic Canadian retail banking portfolio data.

---

## Architecture Overview

```mermaid
flowchart LR
    A[Messy Raw CSVs<br/>54,020 txns, 2,525 custs] --> B[Python ETL Pipeline<br/>src/etl_pipeline.py]
    B --> C[(SQLite Star Schema DW<br/>data/warehouse/banking_dw.db)]
    B --> D[Clean Star CSV Exports<br/>data/processed/*.csv]
    C --> E[Advanced SQL & Index Benchmarks<br/>sql/02 & sql/03]
    C --> F[Excel Executive Workbook<br/>openpyxl + Power Query M + VBA]
    D --> G[Power BI Desktop Model<br/>DAX Measures + Banking Theme]
    C --> H[Automated DQ & SQL Tests<br/>pytest 11/11 passing]
    C --> I[Live Next.js BI App<br/>Dashboard, SQL Lab, Downloads]
```

---

## Star Schema Data Model (`sql/01_star_schema.sql`)

- **`fact_transactions` (52,500 cleaned rows):** Grain = 1 retail banking transaction (`txn_key`, `txn_id`, `date_key`, `customer_key`, `branch_key`, `product_key`, `amount_cad`, `fee_revenue_cad`, `channel`, `status`).
- **`dim_date` (730 rows):** Calendar dimension from `2025-01-01` to `2026-12-31` with `YYYYMMDD` surrogate key, year, quarter, month, month name, and weekend flag.
- **`dim_customer` (2,500 rows):** Customer profile with city, province, segment (`Mass Market`, `Affluent`, `Premier`, `Student / Newcomer`), signup date, and age band.
- **`dim_branch` (8 rows):** Canadian retail branches across GTA, Northern Ontario, Eastern Ontario, Western Canada, and Quebec.
- **`dim_product` (6 rows):** Everyday Chequing, High-Interest Savings, Cashback Credit Card, Residential Mortgage, GIC, and Personal Line of Credit.

### Data Quality Cleaning Summary (`outputs/etl_quality_report.json`)
- **1,200** duplicate `txn_id` records removed
- **25** duplicate customer records removed
- **320** invalid negative/zero amount anomalies dropped
- **438** missing `branch_id` values imputed from each customer's home city branch
- Mixed date formats (`YYYY-MM-DD`, `DD/MM/YYYY`, `Mon DD, YYYY`, `YYYY/MM/DD`) and inconsistent casing/whitespace standardized
- **0** orphan foreign keys, **0** null required fields, **11/11** `pytest` checks passing

---

## SQL Query Optimization Results (`outputs/sql_benchmark_report.md`)

Adding targeted composite covering indexes (`sql/03_query_optimization.sql`) + `ANALYZE` eliminated full table scans (`SCAN f`) in favor of covering index seeks (`SEARCH f USING COVERING INDEX ...`):

| Benchmark Query (40 timed runs, median) | Before (ms) | After (ms) | Speedup |
| --- | ---: | ---: | ---: |
| Q1: Filtered Branch + Date-Range + Product Aggregation | 8.003 | 3.525 | **2.3x** |
| Q2: Single-Customer Transaction History Lookup (Drilldown) | 2.030 | 0.011 | **192.2x** |
| Q3: Q4 2026 Digital Channel Performance Slice | 5.088 | 2.822 | **1.8x** |

---

## Key Portfolio Metrics (2025–2026 Completed Transactions)

- **Total Transaction Volume:** $82.84M CAD across 49,629 completed transactions
- **Total Fee Revenue:** $594.1K CAD (Cashback Credit Card leads at 38.9% of fee revenue)
- **Active Customers:** 2,500 across 8 Canadian branches (Toronto King & Bay #1 at $137.0K fee revenue)
- **Digital Adoption:** 71.7% overall digital share; Mobile App grew from **40.0% (2025)** to **46.0% (2026)**

---

## Quick Start

```bash
# 1. Create virtual environment and install dependencies
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Generate synthetic messy raw data & run ETL into SQLite Star Schema
python src/generate_raw_data.py
python src/etl_pipeline.py

# 3. Run SQL index optimization benchmarks & automated test suite
python src/run_sql_benchmarks.py
pytest -v

# 4. Build the formatted Excel Executive Workbook & Power BI Preview PNG
python src/build_excel_report.py
python src/render_dashboard_preview.py

# 5. Launch the live web application
npm install
npm run dev
```

---

## Project Structure

```text
canadian-banking-bi-analytics/
├── data/
│   ├── raw/                     # Messy synthetic source CSVs
│   ├── processed/               # Clean star-schema CSVs ready for Power BI & Excel
│   └── warehouse/banking_dw.db  # Indexed SQLite star-schema warehouse
├── sql/
│   ├── 01_star_schema.sql       # Star schema DDL (PKs, FKs, constraints)
│   ├── 02_advanced_analytics.sql# 6 advanced queries (CTEs, window functions, RFM, cohorts, anomalies)
│   └── 03_query_optimization.sql# Composite covering indexes + ANALYZE
├── src/
│   ├── generate_raw_data.py     # Deterministic synthetic data generator with injected DQ issues
│   ├── etl_pipeline.py          # Extract -> Clean -> Validate -> Load -> Export
│   ├── run_sql_benchmarks.py    # Before/After EXPLAIN QUERY PLAN & latency benchmark
│   ├── build_excel_report.py    # Multi-tab openpyxl workbook with formulas & native charts
│   └── render_dashboard_preview.py # Publication-grade dashboard preview PNG
├── excel/
│   ├── Canadian_Banking_Executive_Report.xlsx
│   ├── power_query_transform.m  # Power Query M script for raw CSV cleaning
│   └── vba_report_automation.bas# One-click VBA refresh + dated PDF export macro
├── powerbi/
│   ├── dax_measures.dax         # Complete DAX library (MoM, YoY, Rolling 3M, RANKX)
│   └── banking_theme.json       # Corporate banking Power BI JSON color theme
├── tests/
│   └── test_etl_and_sql.py      # 11 pytest data-quality & analytical SQL tests
├── outputs/
│   ├── dashboard_preview.png
│   ├── etl_quality_report.json
│   └── sql_benchmark_report.md
├── LEARN_AND_BUILD_GUIDE.md     # Step-by-step 2–3 hour hands-on learning & interview guide
├── app/                         # Next.js routes and warehouse-backed API
├── components/                  # Executive dashboard and lab views
├── lib/                         # SQLite access, SQL guard, and formatters
├── package.json
└── README.md
```
