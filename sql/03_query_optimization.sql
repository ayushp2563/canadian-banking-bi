-- ============================================================================
-- Canadian Retail Banking Analytics - Query Optimization & Composite Indexing
-- Run via src/run_sql_benchmarks.py to measure BEFORE vs AFTER execution plans
-- and real wall-clock query latency.
-- ============================================================================

-- 1. Branch + Status + Date range + Product rollups (covers executive dashboard slices)
CREATE INDEX IF NOT EXISTS idx_fact_status_branch_date_prod
    ON fact_transactions (status, branch_key, date_key, product_key, amount_cad, fee_revenue_cad);

-- 2. Customer + Date lookups (covers RFM, cohort retention, and customer drilldowns)
CREATE INDEX IF NOT EXISTS idx_fact_customer_date
    ON fact_transactions (customer_key, date_key, status, amount_cad);

-- 3. Date + Channel + Status slice (covers time-series & digital adoption trends)
CREATE INDEX IF NOT EXISTS idx_fact_date_status_channel
    ON fact_transactions (date_key, status, channel, amount_cad, fee_revenue_cad);

-- Update SQLite query planner statistics
ANALYZE;
