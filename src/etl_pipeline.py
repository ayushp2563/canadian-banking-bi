"""
End-to-End ETL Pipeline: Raw Messy CSVs -> Star Schema SQLite Warehouse + Clean CSV Exports.

Stages:
  1. Extract raw CSVs from data/raw/
  2. Clean & Standardize (dates, casing/whitespace, deduplication, invalid amount filtering,
     missing branch imputation from customer home city)
  3. Build conformed Star Schema dimensions (dim_date, dim_customer, dim_branch, dim_product)
     and fact_transactions with calculated fee_revenue_cad
  4. Load into SQLite warehouse (data/warehouse/banking_dw.db) using sql/01_star_schema.sql
  5. Run automated Data Quality (DQ) checks and save outputs/etl_quality_report.json
  6. Export clean CSVs to data/processed/ for direct Power BI Desktop & Excel ingestion
"""

from __future__ import annotations

import datetime as dt
import json
import sqlite3
from pathlib import Path

import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
WAREHOUSE_PATH = BASE_DIR / "data" / "warehouse" / "banking_dw.db"
SCHEMA_SQL_PATH = BASE_DIR / "sql" / "01_star_schema.sql"
OPT_SQL_PATH = BASE_DIR / "sql" / "03_query_optimization.sql"
QUALITY_REPORT_PATH = BASE_DIR / "outputs" / "etl_quality_report.json"

DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%b %d, %Y", "%Y/%m/%d")

CANONICAL_CHANNELS = {
    "mobile app": "Mobile App",
    "online banking": "Online Banking",
    "branch": "Branch",
    "atm": "ATM",
}

CANONICAL_STATUSES = {
    "completed": "Completed",
    "pending": "Pending",
    "reversed": "Reversed",
}

CANONICAL_SEGMENTS = {
    "mass market": "Mass Market",
    "affluent": "Affluent",
    "premier": "Premier",
    "student / newcomer": "Student / Newcomer",
}


def parse_mixed_date(val: str) -> str:
    text = str(val).strip()
    for fmt in DATE_FORMATS:
        try:
            return dt.datetime.strptime(text, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    raise ValueError(f"Unparseable date value: {val!r}")


def build_dim_date(start: str = "2025-01-01", end: str = "2026-12-31") -> pd.DataFrame:
    dates = pd.date_range(start=start, end=end, freq="D")
    return pd.DataFrame({
        "date_key": dates.strftime("%Y%m%d").astype(int),
        "full_date": dates.strftime("%Y-%m-%d"),
        "year": dates.year.astype(int),
        "quarter": "Q" + dates.quarter.astype(str),
        "month": dates.month.astype(int),
        "month_name": dates.strftime("%B"),
        "is_weekend": (dates.day_of_week >= 5).astype(int),
    })


def run_etl() -> dict:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    WAREHOUSE_PATH.parent.mkdir(parents=True, exist_ok=True)
    QUALITY_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)

    # 1. EXTRACT
    raw_branches = pd.read_csv(RAW_DIR / "raw_branches.csv", dtype=str)
    raw_products = pd.read_csv(RAW_DIR / "raw_products.csv", dtype=str)
    raw_customers = pd.read_csv(RAW_DIR / "raw_customers.csv", dtype=str)
    raw_txns = pd.read_csv(RAW_DIR / "raw_transactions.csv", dtype=str, keep_default_na=False)

    metrics = {
        "raw_counts": {
            "branches": int(len(raw_branches)),
            "products": int(len(raw_products)),
            "customers": int(len(raw_customers)),
            "transactions": int(len(raw_txns)),
        }
    }

    # 2. CLEAN DIMENSIONS
    dim_branch = raw_branches.copy()
    for col in dim_branch.columns:
        dim_branch[col] = dim_branch[col].str.strip()
    dim_branch = dim_branch.drop_duplicates(subset=["branch_id"]).reset_index(drop=True)
    dim_branch.insert(0, "branch_key", range(1, len(dim_branch) + 1))

    dim_product = raw_products.copy()
    for col in ["product_id", "product_name", "category"]:
        dim_product[col] = dim_product[col].str.strip()
    dim_product["fee_rate"] = dim_product["fee_rate"].astype(float)
    dim_product = dim_product.drop_duplicates(subset=["product_id"]).reset_index(drop=True)
    dim_product.insert(0, "product_key", range(1, len(dim_product) + 1))

    dim_customer = raw_customers.copy()
    for col in dim_customer.columns:
        dim_customer[col] = dim_customer[col].str.strip()
    cust_before_dedup = len(dim_customer)
    dim_customer = dim_customer.drop_duplicates(subset=["customer_id"], keep="first").reset_index(drop=True)
    metrics["customers_duplicates_dropped"] = int(cust_before_dedup - len(dim_customer))

    dim_customer["full_name"] = dim_customer["full_name"].str.title()
    dim_customer["city"] = dim_customer["city"].str.title()
    dim_customer["segment"] = dim_customer["segment"].str.lower().map(CANONICAL_SEGMENTS)
    dim_customer["signup_date"] = dim_customer["signup_date"].map(parse_mixed_date)
    dim_customer.insert(0, "customer_key", range(1, len(dim_customer) + 1))

    dim_date = build_dim_date("2025-01-01", "2026-12-31")

    # 3. CLEAN FACT TABLE
    txns = raw_txns.copy()
    for col in txns.columns:
        txns[col] = txns[col].str.strip()

    # Deduplicate by txn_id
    before_dedup = len(txns)
    txns = txns.drop_duplicates(subset=["txn_id"], keep="first").copy()
    metrics["transactions_duplicates_dropped"] = int(before_dedup - len(txns))

    # Parse mixed dates
    txns["clean_date"] = txns["txn_date"].map(parse_mixed_date)
    txns["date_key"] = txns["clean_date"].str.replace("-", "", regex=False).astype(int)

    # Standardize amount_cad and drop non-positive anomalies
    txns["amount_cad"] = pd.to_numeric(txns["amount_cad"], errors="coerce")
    invalid_amount_mask = txns["amount_cad"].isna() | (txns["amount_cad"] <= 0)
    metrics["transactions_invalid_amounts_dropped"] = int(invalid_amount_mask.sum())
    txns = txns.loc[~invalid_amount_mask].copy()

    # Impute missing branch_id via customer's home city branch
    city_to_branch = dict(zip(dim_branch["city"], dim_branch["branch_id"]))
    cust_to_city = dict(zip(dim_customer["customer_id"], dim_customer["city"]))
    missing_branch_mask = txns["branch_id"] == ""
    metrics["transactions_missing_branch_imputed"] = int(missing_branch_mask.sum())
    txns.loc[missing_branch_mask, "branch_id"] = (
        txns.loc[missing_branch_mask, "customer_id"]
        .map(cust_to_city)
        .map(city_to_branch)
        .fillna("BR001")
    )

    # Standardize channel and status casing/whitespace
    txns["channel"] = txns["channel"].str.lower().map(CANONICAL_CHANNELS)
    txns["status"] = txns["status"].str.lower().map(CANONICAL_STATUSES)

    # Resolve surrogate keys
    cust_key_map = dict(zip(dim_customer["customer_id"], dim_customer["customer_key"]))
    branch_key_map = dict(zip(dim_branch["branch_id"], dim_branch["branch_key"]))
    prod_key_map = dict(zip(dim_product["product_id"], dim_product["product_key"]))
    prod_fee_map = dict(zip(dim_product["product_id"], dim_product["fee_rate"]))

    txns["customer_key"] = txns["customer_id"].map(cust_key_map)
    txns["branch_key"] = txns["branch_id"].map(branch_key_map)
    txns["product_key"] = txns["product_id"].map(prod_key_map)

    # Fee revenue = 0 for Reversed transactions, otherwise amount * product fee_rate
    txns["fee_rate"] = txns["product_id"].map(prod_fee_map)
    txns["fee_revenue_cad"] = (txns["amount_cad"] * txns["fee_rate"]).round(2)
    txns.loc[txns["status"] == "Reversed", "fee_revenue_cad"] = 0.0

    fact_transactions = txns[[
        "txn_id", "date_key", "customer_key", "branch_key", "product_key",
        "amount_cad", "fee_revenue_cad", "channel", "status"
    ]].sort_values(["date_key", "txn_id"]).reset_index(drop=True)
    fact_transactions.insert(0, "txn_key", range(1, len(fact_transactions) + 1))

    # 4. LOAD INTO SQLITE STAR SCHEMA WAREHOUSE
    if WAREHOUSE_PATH.exists():
        WAREHOUSE_PATH.unlink()

    schema_sql = SCHEMA_SQL_PATH.read_text(encoding="utf-8")
    with sqlite3.connect(WAREHOUSE_PATH) as conn:
        conn.executescript(schema_sql)
        dim_date.to_sql("dim_date", conn, if_exists="append", index=False)
        dim_customer.to_sql("dim_customer", conn, if_exists="append", index=False)
        dim_branch.to_sql("dim_branch", conn, if_exists="append", index=False)
        dim_product.to_sql("dim_product", conn, if_exists="append", index=False)
        fact_transactions.to_sql("fact_transactions", conn, if_exists="append", index=False)
        conn.executescript(OPT_SQL_PATH.read_text(encoding="utf-8"))

        # 5. DATA QUALITY VALIDATION IN WAREHOUSE
        dq = {
            "duplicate_txn_ids": conn.execute(
                "SELECT COUNT(*) FROM (SELECT txn_id FROM fact_transactions GROUP BY txn_id HAVING COUNT(*) > 1)"
            ).fetchone()[0],
            "orphan_date_keys": conn.execute(
                "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_date d ON f.date_key = d.date_key WHERE d.date_key IS NULL"
            ).fetchone()[0],
            "orphan_customer_keys": conn.execute(
                "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_customer c ON f.customer_key = c.customer_key WHERE c.customer_key IS NULL"
            ).fetchone()[0],
            "orphan_branch_keys": conn.execute(
                "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_branch b ON f.branch_key = b.branch_key WHERE b.branch_key IS NULL"
            ).fetchone()[0],
            "orphan_product_keys": conn.execute(
                "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_product p ON f.product_key = p.product_key WHERE p.product_key IS NULL"
            ).fetchone()[0],
            "non_positive_amounts": conn.execute(
                "SELECT COUNT(*) FROM fact_transactions WHERE amount_cad <= 0"
            ).fetchone()[0],
            "null_channels_or_status": conn.execute(
                "SELECT COUNT(*) FROM fact_transactions WHERE channel IS NULL OR status IS NULL"
            ).fetchone()[0],
        }
        dq_passed = all(v == 0 for v in dq.values())

    metrics["loaded_counts"] = {
        "dim_date": int(len(dim_date)),
        "dim_customer": int(len(dim_customer)),
        "dim_branch": int(len(dim_branch)),
        "dim_product": int(len(dim_product)),
        "fact_transactions": int(len(fact_transactions)),
    }
    metrics["data_quality_checks"] = dq
    metrics["data_quality_passed"] = dq_passed

    if not dq_passed:
        raise RuntimeError(f"Data quality checks failed: {dq}")

    # 6. EXPORT CLEAN CSVs FOR POWER BI & EXCEL
    dim_date.to_csv(PROCESSED_DIR / "dim_date.csv", index=False)
    dim_customer.to_csv(PROCESSED_DIR / "dim_customer.csv", index=False)
    dim_branch.to_csv(PROCESSED_DIR / "dim_branch.csv", index=False)
    dim_product.to_csv(PROCESSED_DIR / "dim_product.csv", index=False)
    fact_transactions.to_csv(PROCESSED_DIR / "fact_transactions.csv", index=False)

    QUALITY_REPORT_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    print("ETL Pipeline completed successfully!")
    print(f"  Warehouse: {WAREHOUSE_PATH}")
    print(f"  Clean CSVs: {PROCESSED_DIR}")
    print(f"  Loaded fact_transactions: {len(fact_transactions):,} rows")
    print(f"  Duplicates dropped (txns): {metrics['transactions_duplicates_dropped']:,}")
    print(f"  Invalid amounts dropped:   {metrics['transactions_invalid_amounts_dropped']:,}")
    print(f"  Missing branches imputed:  {metrics['transactions_missing_branch_imputed']:,}")
    print(f"  All DQ checks passed:      {dq_passed}")
    return metrics


if __name__ == "__main__":
    run_etl()
