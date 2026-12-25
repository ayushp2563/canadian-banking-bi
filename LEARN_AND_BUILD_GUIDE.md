# Hands-On Learning & Build Guide (2–3 Hours)
**Canadian Retail Banking Analytics: ETL, Star Schema, Advanced SQL, Excel (Pivot/Power Query/VBA) & Power BI**

This guide is designed so you don't just *have* a project—you **understand, build, and own** every piece of it and can explain it confidently in Canadian banking, healthcare, or public-sector BI/Data Analyst interviews.

---

## Part 1: Run the ETL & Inspect the Star Schema (~30 mins)

### Step 1.1 — Run the Pipeline Yourself
Open a terminal in `canadian-banking-bi-analytics/` and run:
```bash
source .venv/bin/activate
python src/generate_raw_data.py
python src/etl_pipeline.py
pytest -v
```
Open `outputs/etl_quality_report.json` and inspect what the ETL caught:
- **1,200** duplicate `txn_id` rows dropped
- **320** negative/zero amount anomalies dropped
- **438** missing `branch_id` values imputed from each customer's home city branch
- **25** duplicate customer rows dropped

### Step 1.2 — Understand Star Schema Design (Interview Core)
Open `sql/01_star_schema.sql`. Notice there are two types of tables:
1. **Fact Table (`fact_transactions`):** Stores **numeric measurements** (`amount_cad`, `fee_revenue_cad`) and **foreign keys** (`date_key`, `customer_key`, `branch_key`, `product_key`) at a single clear **grain** (1 row = 1 retail banking transaction).
2. **Dimension Tables (`dim_date`, `dim_customer`, `dim_branch`, `dim_product`):** Store descriptive attributes used for filtering, grouping, and slicing (e.g., `region`, `segment`, `category`, `quarter`).

**Why does a Star Schema beat one giant flat CSV table?**
- **No repeated text bloat:** Instead of repeating `Toronto King & Bay` and `Guaranteed Investment Certificate (GIC)` 52,500 times, the fact table stores compact integer **surrogate keys** (`branch_key = 1`, `product_key = 5`).
- **Faster BI & SQL:** Power BI's VertiPaq engine and SQL databases compress narrow integer fact tables dramatically better and evaluate filters cleanly via 1-to-many relationships.
- **Single source of truth:** Updating a branch name or product category happens in 1 row in the dimension table, not 10,000 rows in a flat table.

---

## Part 2: Master the 6 Advanced SQL Queries & Query Optimization (~45 mins)

Open `sql/02_advanced_analytics.sql` and run queries interactively with `sqlite3 data/warehouse/banking_dw.db`.

### What Each Query Teaches You
1. **Query 1 — Monthly KPIs & MoM / YoY Growth:** Uses a **CTE** (`WITH monthly_kpis AS (...)`) to aggregate monthly totals, then `LAG(total_fee_revenue_cad, 1) OVER (ORDER BY year, month)` for Month-over-Month % and `LAG(..., 12)` for Year-over-Year %.
2. **Query 2 — 3-Month Rolling Revenue & Running Total:** Uses **Window Frames** (`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` for 3-month rolling sum; `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` for cumulative total) partitioned by `region`.
3. **Query 3 — Customer RFM Segmentation:** Chains 4 CTEs to compute Recency (days since last txn), Frequency (txn count), and Monetary (total CAD), buckets each into quartiles via `NTILE(4)`, and picks the Top 10 per segment via `DENSE_RANK() OVER (PARTITION BY segment ORDER BY monetary_cad DESC)`.
4. **Query 4 — Monthly Cohort Retention:** Groups 2025 signups by `cohort_month`, calculates `months_since_signup` (0 to 6), and computes the percentage of each cohort still transacting each month.
5. **Query 5 — Branch Ranking & Product Mix Share %:** Uses `RANK() OVER (PARTITION BY branch_name ...)` and computes both branch-level share (`SUM(...) OVER (PARTITION BY branch_name)`) and bank-wide share (`SUM(...) OVER ()`) in a single pass without self-joins.
6. **Query 6 — High-Value Transaction Anomaly Detection:** Computes each customer's personal mean and standard deviation, then flags transactions with `z_score >= 3.0` (more than 3 standard deviations above that customer's normal spend).

### Query Optimization Walkthrough
Run:
```bash
python src/run_sql_benchmarks.py
```
Open `outputs/sql_benchmark_report.md`. Notice how before indexing, SQLite performed a full table scan (`SCAN f` across all 52,500 rows). After applying the composite covering indexes in `sql/03_query_optimization.sql` + `ANALYZE`, SQLite switched to `SEARCH f USING COVERING INDEX ...`, cutting single-customer lookup latency from **2.030 ms to 0.011 ms (192.2x faster)** and filtered branch/date/product rollups from **8.003 ms to 3.525 ms (2.3x faster)**.

### 3 Practice Challenges (Try Writing These Yourself!)
1. **Challenge 1 (Window Function):** Modify Query 1 to add a column showing each month's **share of its calendar year's total fee revenue** using `SUM(total_fee_revenue_cad) OVER (PARTITION BY year)`.
2. **Challenge 2 (CTE + Filtering):** Write a query finding the **top 3 customers by fee revenue in Sudbury** who used the **Mobile App** in 2026.
3. **Challenge 3 (Index Design):** Run `EXPLAIN QUERY PLAN` on a query filtering by `product_key = 3 AND channel = 'Mobile App'`. Does it use an index or `SCAN`? Design a composite index for it and re-check the plan.

---

## Part 3: Excel Hands-On Walkthrough — Pivot Tables, Power Query M & VBA (~35 mins)

Open `excel/Canadian_Banking_Executive_Report.xlsx` in Microsoft Excel on your computer.

### Step 3.1 — Inspect the Live Formulas
Click around `Executive_KPI_Dashboard`:
- KPI cards use `SUM`, division, and `INDEX/MATCH` to dynamically find the top-performing branch.
- Monthly and Branch tables use `SUMIFS`, `COUNTIFS`, and `AVERAGEIFS` referencing `Branch_Product_Summary`.

### Step 3.2 — Build an Interactive Pivot Table + Slicers (3 mins)
1. Go to the `Transactions_Sample` tab and click any cell inside `tblTransactions`.
2. Click **Insert -> PivotTable -> New Worksheet** (name the sheet `Interactive_Pivot`).
3. Drag fields:
   - **Rows:** `Branch_Name`
   - **Columns:** `Category`
   - **Values:** `Amount_CAD` (format as Currency `$#,##0`) and `Fee_Revenue_CAD`
4. Click **PivotTable Analyze -> Insert Slicer** -> check **Year**, **Region**, and **Channel**.
5. Arrange the 3 slicers at the top and test clicking `2026` + `GTA` + `Mobile App`!

### Step 3.3 — Run Power Query M on the Raw Messy CSV (10 mins)
1. Go to **Data -> Get Data -> From Other Sources -> Blank Query**.
2. In Power Query Editor, click **Home -> Advanced Editor**.
3. Copy-paste the entire contents of `excel/power_query_transform.m`.
4. Update `FilePath` on line 7 to the actual path of `data/raw/raw_transactions.csv` on your PC.
5. Click **Done**, inspect the Applied Steps on the right pane (Trimmed -> Deduplicated -> ParsedDates -> ValidAmounts -> CleanText -> ImputedBranch), then click **Close & Load To... -> Only Create Connection** (or load to a new sheet).

### Step 3.4 — Import & Run the VBA Automation Macro (10 mins)
1. Press **Alt + F11** to open the VBA Editor.
2. Click **File -> Import File...** and select `excel/vba_report_automation.bas`.
3. Close the VBA Editor and save your workbook as **Excel Macro-Enabled Workbook (`.xlsm`)**.
4. Press **Alt + F8**, select `RefreshAndExportExecutiveReport`, and click **Run**.
5. Verify that cell `H2` updates with today's timestamp and a dated PDF (`Canadian_Banking_Executive_Report_YYYYMMDD.pdf`) is exported automatically to the same folder!

---

## Part 4: Build the Power BI Desktop Report (~30–40 mins)

1. **Install Power BI Desktop** (free from Microsoft Store on Windows).
2. **Load Clean Star-Schema Tables:**
   - Click **Home -> Get Data -> Text/CSV** and load all 5 files from `data/processed/`:
     - `fact_transactions.csv`
     - `dim_date.csv`
     - `dim_customer.csv`
     - `dim_branch.csv`
     - `dim_product.csv`
   - Verify data types in Power Query (especially `dim_date[full_date]` as Date, `amount_cad` and `fee_revenue_cad` as Decimal/Currency). Click **Close & Apply**.
3. **Configure the Star Schema in Model View:**
   - Click the **Model** icon on the left sidebar.
   - Verify 4 **One-to-Many (1:*)** single-direction relationships from each dimension to `fact_transactions`:
     - `dim_date[date_key]` -> `fact_transactions[date_key]`
     - `dim_customer[customer_key]` -> `fact_transactions[customer_key]`
     - `dim_branch[branch_key]` -> `fact_transactions[branch_key]`
     - `dim_product[product_key]` -> `fact_transactions[product_key]`
   - Select `dim_date` -> **Table Tools -> Mark as Date Table** -> choose `full_date`.
4. **Apply the Corporate Banking Theme:**
   - Go to **View -> Themes dropdown -> Browse for themes** -> select `powerbi/banking_theme.json`.
5. **Add the DAX Measures Library:**
   - Click **Home -> Enter Data** -> name the table `_Measures` -> click **Load**.
   - Open `powerbi/dax_measures.dax` and add each measure to `_Measures` (**New Measure** -> paste formula -> set Currency/Percentage formatting).
   - Understand how each works:
     - `CALCULATE` modifies filter context (e.g., filtering `status = "Completed"`).
     - `DATEADD` shifts dates for MoM and YoY comparisons.
     - `DATESINPERIOD` builds the 3-month rolling window.
     - `RANKX(ALLSELECTED(...))` ranks branches dynamically while respecting slicers.
6. **Build the Executive Dashboard Page** (use `outputs/dashboard_preview.png` as your blueprint!):
   - Top row: 5 **Card** visuals (`Total Volume CAD`, `Total Fee Revenue`, `Transaction Count`, `Active Customers`, `Digital Channel Share %`) + **Slicers** for `dim_date[year]` and `dim_branch[region]`.
   - Top-Left: **Line and Clustered Column Chart** (X-axis: `dim_date[year]` & `month_name`, Column Y: `Total Volume CAD`, Line Y: `Total Fee Revenue`).
   - Top-Right: **Clustered Bar Chart** (Y-axis: `dim_branch[branch_name]`, X-axis: `Total Fee Revenue`).
   - Bottom-Left: **Clustered Column Chart** (X-axis: `dim_product[product_name]`, Y-axis: `Total Fee Revenue`).
   - Bottom-Right: **Clustered Column Chart** (X-axis: `fact_transactions[channel]`, Legend: `dim_date[year]`, Y-axis: `Transaction Count` shown as `% of column total`).
7. **Save & Showcase:**
   - Save as `powerbi/Canadian_Banking_Executive_Dashboard.pbix`.
   - Take clean screenshots of both the Report View and Model View to add to your GitHub repo and LinkedIn!

---

## Part 5: Interview Q&A Cheat Sheet & Draft Resume Bullets

### Top 5 Interview Questions You Can Now Nail
1. **"Why did you use a Star Schema instead of a single flat table?"**
   *Answer:* Separating numeric facts (`fact_transactions`) from descriptive attributes (`dim_date`, `dim_customer`, `dim_branch`, `dim_product`) eliminates text duplication, simplifies DAX/SQL aggregations, speeds up filtering via integer surrogate keys, and gives a single source of truth for dimensions.
2. **"How did you handle dirty source data in your ETL pipeline?"**
   *Answer:* I deliberately built data-quality checks into `etl_pipeline.py` and verified them with 11 `pytest` tests—removing 1,200 duplicate transaction IDs and 320 non-positive amount anomalies, parsing 4 mixed date formats into ISO-8601, standardizing casing/whitespace, imputing 438 missing branch IDs from customer home cities, and asserting zero orphan foreign keys before export.
3. **"Can you give an example of SQL query optimization you've done?"**
   *Answer:* Using `EXPLAIN QUERY PLAN` in SQLite, I identified full table scans (`SCAN fact_transactions`) on filtered date/branch/customer queries. Adding targeted composite covering indexes (`idx_fact_customer_date`, `idx_fact_status_branch_date_prod`) and running `ANALYZE` switched plans to covering index seeks, speeding up customer drilldowns by 192x (2.03 ms to 0.011 ms) and branch/product rollups by 2.3x.
4. **"What's the difference between `RANK()`, `DENSE_RANK()`, and `NTILE()`?"**
   *Answer:* `RANK()` leaves gaps after ties (1, 1, 3), `DENSE_RANK()` does not (1, 1, 2—used for my Top 10 customers per segment), and `NTILE(4)` splits ordered rows into 4 equal-sized quartile buckets (used for RFM scoring).
5. **"How do you automate recurring Excel reporting for stakeholders?"**
   *Answer:* Power Query M ingests and cleans raw CSV drops reproducibly without manual copy-paste, Pivot Tables + Slicers let business users slice interactively, and a VBA macro refreshes all connections/pivots, updates the timestamp, and exports a clean 1-page landscape PDF in one click.

---

### Draft Resume Bullets (Add ONLY After Completing Parts 1–4 Yourself!)

> **Important Truthfulness Reminder:** Do **not** paste these onto your master or tailored resumes until you have personally run the pipeline, built the Excel Pivot/Power Query/VBA workbook, and created the Power BI `.pbix` dashboard yourself!

**Canadian Retail Banking Analytics & BI Pipeline** | Python, SQL, Power BI, Excel (Power Query, VBA)
- Built an end-to-end ETL pipeline and Star Schema data warehouse (`fact_transactions` + 4 conformed dimensions across 52,500 cleaned transactions), removing 1,200 duplicate records, filtering 320 invalid amounts, imputing 438 missing branch IDs, and validating referential integrity with 11 automated `pytest` checks.
- Authored 6 advanced analytical SQL queries using CTEs and window functions (`LAG`, `RANK`, `DENSE_RANK`, `NTILE`, rolling window frames) for MoM/YoY growth, RFM segmentation, cohort retention, and z-score anomaly detection; designed composite covering indexes that cut query latency by up to 192x (verified via `EXPLAIN QUERY PLAN`).
- Built an interactive Power BI Executive Dashboard on the star-schema model with custom DAX time-intelligence measures (`CALCULATE`, `DATEADD`, `DATESINPERIOD`, `RANKX`) and a companion Excel reporting workbook using `SUMIFS`/`INDEX-MATCH`, Pivot Tables with Slicers, Power Query M transformations, and a VBA macro for one-click refresh and PDF export.
