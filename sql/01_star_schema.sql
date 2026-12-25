-- ============================================================================
-- Canadian Retail Banking Analytics - Star Schema DDL (SQLite)
-- Synthetic portfolio dataset modeled on Canadian retail banking operations.
-- ============================================================================

PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS fact_transactions;
DROP TABLE IF EXISTS dim_date;
DROP TABLE IF EXISTS dim_customer;
DROP TABLE IF EXISTS dim_branch;
DROP TABLE IF EXISTS dim_product;

-- 1. Date Dimension (2025-01-01 to 2026-12-31)
CREATE TABLE dim_date (
    date_key    INTEGER PRIMARY KEY,         -- YYYYMMDD surrogate key
    full_date   TEXT NOT NULL UNIQUE,        -- ISO-8601 YYYY-MM-DD
    year        INTEGER NOT NULL,
    quarter     TEXT NOT NULL,               -- Q1, Q2, Q3, Q4
    month       INTEGER NOT NULL,            -- 1..12
    month_name  TEXT NOT NULL,               -- January..December
    is_weekend  INTEGER NOT NULL CHECK (is_weekend IN (0, 1))
);

-- 2. Customer Dimension
CREATE TABLE dim_customer (
    customer_key INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id  TEXT NOT NULL UNIQUE,
    full_name    TEXT NOT NULL,
    city         TEXT NOT NULL,
    province     TEXT NOT NULL,
    segment      TEXT NOT NULL,              -- Mass Market, Affluent, Premier, Student / Newcomer
    signup_date  TEXT NOT NULL,              -- ISO-8601 YYYY-MM-DD
    age_band     TEXT NOT NULL               -- 18-25, 26-35, 36-50, 51-65, 65+
);

-- 3. Branch Dimension
CREATE TABLE dim_branch (
    branch_key  INTEGER PRIMARY KEY AUTOINCREMENT,
    branch_id   TEXT NOT NULL UNIQUE,
    branch_name TEXT NOT NULL,
    city        TEXT NOT NULL,
    province    TEXT NOT NULL,
    region      TEXT NOT NULL                -- GTA, Northern Ontario, Eastern Ontario, Western Canada, Quebec
);

-- 4. Product Dimension
CREATE TABLE dim_product (
    product_key  INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id   TEXT NOT NULL UNIQUE,
    product_name TEXT NOT NULL,
    category     TEXT NOT NULL,              -- Deposits, Cards, Lending, Investments
    fee_rate     REAL NOT NULL CHECK (fee_rate >= 0)
);

-- 5. Transactions Fact Table (Grain: one cleaned retail banking transaction)
CREATE TABLE fact_transactions (
    txn_key         INTEGER PRIMARY KEY AUTOINCREMENT,
    txn_id          TEXT NOT NULL UNIQUE,
    date_key        INTEGER NOT NULL,
    customer_key    INTEGER NOT NULL,
    branch_key      INTEGER NOT NULL,
    product_key     INTEGER NOT NULL,
    amount_cad      REAL NOT NULL CHECK (amount_cad > 0),
    fee_revenue_cad REAL NOT NULL CHECK (fee_revenue_cad >= 0),
    channel         TEXT NOT NULL,           -- Mobile App, Online Banking, Branch, ATM
    status          TEXT NOT NULL,           -- Completed, Pending, Reversed
    FOREIGN KEY (date_key)     REFERENCES dim_date(date_key),
    FOREIGN KEY (customer_key) REFERENCES dim_customer(customer_key),
    FOREIGN KEY (branch_key)   REFERENCES dim_branch(branch_key),
    FOREIGN KEY (product_key)  REFERENCES dim_product(product_key)
);
