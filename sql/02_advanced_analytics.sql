-- ============================================================================
-- Canadian Retail Banking Analytics - Advanced SQL Queries (SQLite 3.35+)
-- Demonstrates: CTEs, Window Functions (LAG, SUM OVER, RANK, DENSE_RANK, NTILE),
-- Window Frames, Cohort Retention, RFM Segmentation, and Statistical Anomaly Detection.
-- ============================================================================

-- >>> QUERY 1: Monthly KPIs & MoM / YoY Growth (CTEs + LAG)
WITH monthly_kpis AS (
    SELECT
        d.year,
        d.month,
        printf('%04d-%02d', d.year, d.month) AS year_month,
        COUNT(*)                             AS txn_count,
        COUNT(DISTINCT f.customer_key)       AS active_customers,
        ROUND(SUM(f.amount_cad), 2)          AS total_volume_cad,
        ROUND(SUM(f.fee_revenue_cad), 2)     AS total_fee_revenue_cad,
        ROUND(AVG(f.amount_cad), 2)          AS avg_txn_cad
    FROM fact_transactions f
    JOIN dim_date d ON f.date_key = d.date_key
    WHERE f.status = 'Completed'
    GROUP BY d.year, d.month
)
SELECT
    year_month,
    txn_count,
    active_customers,
    total_volume_cad,
    total_fee_revenue_cad,
    avg_txn_cad,
    ROUND(
        100.0 * (total_fee_revenue_cad - LAG(total_fee_revenue_cad, 1) OVER (ORDER BY year, month))
        / NULLIF(LAG(total_fee_revenue_cad, 1) OVER (ORDER BY year, month), 0),
        2
    ) AS mom_fee_growth_pct,
    ROUND(
        100.0 * (total_fee_revenue_cad - LAG(total_fee_revenue_cad, 12) OVER (ORDER BY year, month))
        / NULLIF(LAG(total_fee_revenue_cad, 12) OVER (ORDER BY year, month), 0),
        2
    ) AS yoy_fee_growth_pct
FROM monthly_kpis
ORDER BY year, month;


-- >>> QUERY 2: 3-Month Rolling Revenue & Running Total by Region (Window Frames)
WITH regional_monthly AS (
    SELECT
        b.region,
        d.year,
        d.month,
        printf('%04d-%02d', d.year, d.month) AS year_month,
        ROUND(SUM(f.fee_revenue_cad), 2)     AS monthly_fee_revenue
    FROM fact_transactions f
    JOIN dim_date d   ON f.date_key = d.date_key
    JOIN dim_branch b ON f.branch_key = b.branch_key
    WHERE f.status = 'Completed'
    GROUP BY b.region, d.year, d.month
)
SELECT
    region,
    year_month,
    monthly_fee_revenue,
    ROUND(
        SUM(monthly_fee_revenue) OVER (
            PARTITION BY region
            ORDER BY year, month
            ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
        ),
        2
    ) AS rolling_3m_fee_revenue,
    ROUND(
        SUM(monthly_fee_revenue) OVER (
            PARTITION BY region
            ORDER BY year, month
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ),
        2
    ) AS cumulative_fee_revenue
FROM regional_monthly
ORDER BY region, year, month;


-- >>> QUERY 3: Customer RFM Segmentation & Top 10 Customers per Segment (Multi-CTE + NTILE + DENSE_RANK)
WITH max_dt AS (
    SELECT MAX(full_date) AS ref_date FROM dim_date
),
customer_rfm AS (
    SELECT
        c.customer_id,
        c.full_name,
        c.segment,
        c.city,
        CAST(julianday((SELECT ref_date FROM max_dt)) - julianday(MAX(d.full_date)) AS INTEGER) AS recency_days,
        COUNT(*)                         AS frequency,
        ROUND(SUM(f.amount_cad), 2)      AS monetary_cad,
        ROUND(SUM(f.fee_revenue_cad), 2) AS fee_revenue_cad
    FROM fact_transactions f
    JOIN dim_customer c ON f.customer_key = c.customer_key
    JOIN dim_date d     ON f.date_key = d.date_key
    WHERE f.status = 'Completed'
    GROUP BY c.customer_id, c.full_name, c.segment, c.city
),
scored_rfm AS (
    SELECT
        *,
        NTILE(4) OVER (ORDER BY recency_days DESC) AS r_score,
        NTILE(4) OVER (ORDER BY frequency ASC)     AS f_score,
        NTILE(4) OVER (ORDER BY monetary_cad ASC)  AS m_score
    FROM customer_rfm
),
ranked_in_segment AS (
    SELECT
        segment,
        customer_id,
        full_name,
        city,
        recency_days,
        frequency,
        monetary_cad,
        fee_revenue_cad,
        (r_score + f_score + m_score) AS rfm_total_score,
        DENSE_RANK() OVER (
            PARTITION BY segment
            ORDER BY monetary_cad DESC
        ) AS segment_rank
    FROM scored_rfm
)
SELECT *
FROM ranked_in_segment
WHERE segment_rank <= 10
ORDER BY segment, segment_rank;


-- >>> QUERY 4: Monthly Cohort Retention Analysis (CTEs + Cohort Month + Retention %)
WITH customer_cohorts AS (
    SELECT
        c.customer_key,
        substr(c.signup_date, 1, 7) AS cohort_month,
        CAST(substr(c.signup_date, 1, 4) AS INTEGER) * 12 + CAST(substr(c.signup_date, 6, 2) AS INTEGER) AS cohort_idx
    FROM dim_customer c
    WHERE c.signup_date >= '2025-01-01' AND c.signup_date <= '2025-12-31'
),
cohort_sizes AS (
    SELECT
        cohort_month,
        COUNT(*) AS cohort_size
    FROM customer_cohorts
    GROUP BY cohort_month
),
customer_activity AS (
    SELECT DISTINCT
        cc.cohort_month,
        cc.customer_key,
        (d.year * 12 + d.month) - cc.cohort_idx AS months_since_signup
    FROM customer_cohorts cc
    JOIN fact_transactions f ON cc.customer_key = f.customer_key
    JOIN dim_date d          ON f.date_key = d.date_key
    WHERE f.status = 'Completed'
      AND (d.year * 12 + d.month) - cc.cohort_idx BETWEEN 0 AND 6
)
SELECT
    a.cohort_month,
    cs.cohort_size,
    a.months_since_signup,
    COUNT(DISTINCT a.customer_key) AS active_customers,
    ROUND(100.0 * COUNT(DISTINCT a.customer_key) / cs.cohort_size, 1) AS retention_pct
FROM customer_activity a
JOIN cohort_sizes cs ON a.cohort_month = cs.cohort_month
GROUP BY a.cohort_month, cs.cohort_size, a.months_since_signup
ORDER BY a.cohort_month, a.months_since_signup;


-- >>> QUERY 5: Branch Ranking & Product Mix Share % (RANK + SUM OVER)
WITH branch_product AS (
    SELECT
        b.branch_name,
        b.region,
        p.product_name,
        p.category,
        COUNT(*)                         AS txn_count,
        ROUND(SUM(f.amount_cad), 2)      AS total_volume_cad,
        ROUND(SUM(f.fee_revenue_cad), 2) AS total_fee_revenue_cad
    FROM fact_transactions f
    JOIN dim_branch b  ON f.branch_key = b.branch_key
    JOIN dim_product p ON f.product_key = p.product_key
    WHERE f.status = 'Completed'
    GROUP BY b.branch_name, b.region, p.product_name, p.category
)
SELECT
    branch_name,
    region,
    product_name,
    category,
    txn_count,
    total_volume_cad,
    total_fee_revenue_cad,
    RANK() OVER (
        PARTITION BY branch_name
        ORDER BY total_fee_revenue_cad DESC
    ) AS product_rank_in_branch,
    ROUND(
        100.0 * total_fee_revenue_cad / SUM(total_fee_revenue_cad) OVER (PARTITION BY branch_name),
        2
    ) AS branch_fee_share_pct,
    ROUND(
        100.0 * total_fee_revenue_cad / SUM(total_fee_revenue_cad) OVER (),
        2
    ) AS bankwide_fee_share_pct
FROM branch_product
ORDER BY branch_name, product_rank_in_branch;


-- >>> QUERY 6: High-Value Transaction Anomaly Detection (CTEs + Per-Customer Avg/StdDev Z-Score)
WITH customer_stats AS (
    SELECT
        customer_key,
        COUNT(*) AS txn_count,
        AVG(amount_cad) AS avg_amount,
        SQRT(MAX(0.0, AVG(amount_cad * amount_cad) - AVG(amount_cad) * AVG(amount_cad))) AS std_amount
    FROM fact_transactions
    WHERE status = 'Completed'
    GROUP BY customer_key
    HAVING COUNT(*) >= 10
),
scored_txns AS (
    SELECT
        f.txn_id,
        d.full_date,
        c.customer_id,
        c.full_name,
        c.segment,
        b.branch_name,
        p.product_name,
        f.amount_cad,
        ROUND(cs.avg_amount, 2) AS customer_avg_cad,
        ROUND(cs.std_amount, 2) AS customer_std_cad,
        ROUND((f.amount_cad - cs.avg_amount) / NULLIF(cs.std_amount, 0), 2) AS z_score
    FROM fact_transactions f
    JOIN customer_stats cs ON f.customer_key = cs.customer_key
    JOIN dim_customer c    ON f.customer_key = c.customer_key
    JOIN dim_date d        ON f.date_key = d.date_key
    JOIN dim_branch b      ON f.branch_key = b.branch_key
    JOIN dim_product p     ON f.product_key = p.product_key
    WHERE f.status = 'Completed'
      AND cs.std_amount > 0
)
SELECT *
FROM scored_txns
WHERE z_score >= 3.0
ORDER BY z_score DESC
LIMIT 25;
