"""
Automated Data Quality & Analytical SQL Test Suite.
Run with: pytest -v
"""

from __future__ import annotations

import re
import sqlite3
from pathlib import Path

import pytest

BASE_DIR = Path(__file__).resolve().parent.parent
WAREHOUSE_PATH = BASE_DIR / "data" / "warehouse" / "banking_dw.db"
ADV_SQL_PATH = BASE_DIR / "sql" / "02_advanced_analytics.sql"


def load_named_queries() -> list[tuple[str, str]]:
    text = ADV_SQL_PATH.read_text(encoding="utf-8")
    blocks = re.split(r"-- >>> ", text)[1:]
    queries = []
    for block in blocks:
        header, sql = block.split("\n", 1)
        queries.append((header.strip(), sql.strip()))
    return queries


@pytest.fixture(scope="module")
def db_conn():
    assert WAREHOUSE_PATH.exists(), "Warehouse DB missing. Run src/etl_pipeline.py first."
    conn = sqlite3.connect(WAREHOUSE_PATH)
    yield conn
    conn.close()


def test_star_schema_row_counts(db_conn: sqlite3.Connection):
    assert db_conn.execute("SELECT COUNT(*) FROM dim_date").fetchone()[0] == 730
    assert db_conn.execute("SELECT COUNT(*) FROM dim_customer").fetchone()[0] == 2500
    assert db_conn.execute("SELECT COUNT(*) FROM dim_branch").fetchone()[0] == 8
    assert db_conn.execute("SELECT COUNT(*) FROM dim_product").fetchone()[0] == 6
    fact_count = db_conn.execute("SELECT COUNT(*) FROM fact_transactions").fetchone()[0]
    assert fact_count >= 50000


def test_zero_duplicate_txn_ids(db_conn: sqlite3.Connection):
    dups = db_conn.execute(
        "SELECT COUNT(*) FROM (SELECT txn_id FROM fact_transactions GROUP BY txn_id HAVING COUNT(*) > 1)"
    ).fetchone()[0]
    assert dups == 0


def test_referential_integrity_zero_orphans(db_conn: sqlite3.Connection):
    checks = [
        "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_date d ON f.date_key = d.date_key WHERE d.date_key IS NULL",
        "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_customer c ON f.customer_key = c.customer_key WHERE c.customer_key IS NULL",
        "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_branch b ON f.branch_key = b.branch_key WHERE b.branch_key IS NULL",
        "SELECT COUNT(*) FROM fact_transactions f LEFT JOIN dim_product p ON f.product_key = p.product_key WHERE p.product_key IS NULL",
    ]
    for sql in checks:
        assert db_conn.execute(sql).fetchone()[0] == 0


def test_required_dimensions_and_amounts_non_null_and_valid(db_conn: sqlite3.Connection):
    assert db_conn.execute("SELECT COUNT(*) FROM fact_transactions WHERE amount_cad IS NULL OR amount_cad <= 0").fetchone()[0] == 0
    assert db_conn.execute("SELECT COUNT(*) FROM fact_transactions WHERE fee_revenue_cad IS NULL OR fee_revenue_cad < 0").fetchone()[0] == 0
    assert db_conn.execute("SELECT COUNT(*) FROM fact_transactions WHERE channel IS NULL OR status IS NULL").fetchone()[0] == 0
    assert db_conn.execute("SELECT COUNT(*) FROM dim_customer WHERE segment IS NULL OR city IS NULL").fetchone()[0] == 0


def test_composite_indexes_exist(db_conn: sqlite3.Connection):
    indexes = {
        r[0]
        for r in db_conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'fact_transactions'"
        ).fetchall()
    }
    assert "idx_fact_status_branch_date_prod" in indexes
    assert "idx_fact_customer_date" in indexes
    assert "idx_fact_date_status_channel" in indexes


@pytest.mark.parametrize("query_name,sql", load_named_queries())
def test_advanced_analytical_queries_execute_and_return_rows(
    db_conn: sqlite3.Connection, query_name: str, sql: str
):
    rows = db_conn.execute(sql).fetchall()
    assert len(rows) > 0, f"{query_name} returned 0 rows"
