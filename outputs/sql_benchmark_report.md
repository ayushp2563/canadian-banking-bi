# SQL Query Optimization Benchmark Report

- **Warehouse:** `data/warehouse/banking_dw.db` (52,500 fact rows)
- **Method:** 40 timed runs per query (after 1 warm-up run), comparing **BEFORE** vs **AFTER** composite covering indexes (`sql/03_query_optimization.sql`).

## Summary Results (Median Wall-Clock Latency)

| Benchmark Query | Rows | Before (ms) | After (ms) | Speedup | Plan Change |
| --- | ---: | ---: | ---: | ---: | --- |
| Q1: Filtered Branch + Date-Range + Product Aggregation | 12 | 8.003 | 3.525 | **2.3x** | `SCAN f` -> `SEARCH b USING INTEGER PRIMARY KEY (rowid=?)` |
| Q2: Single-Customer Transaction History Lookup (Drilldown) | 12 | 2.030 | 0.011 | **192.2x** | `SCAN f` -> `SEARCH f USING COVERING INDEX idx_fact_customer_date (customer_key=? AND date_key>? AND date_key<?)` |
| Q3: Q4 2026 Digital Channel Performance Slice | 4 | 5.088 | 2.822 | **1.8x** | `SCAN f` -> `SEARCH f USING COVERING INDEX idx_fact_date_status_channel (date_key>? AND date_key<?)` |

## Detailed `EXPLAIN QUERY PLAN` Output

### Q1: Filtered Branch + Date-Range + Product Aggregation
- **Before:** median `8.003 ms` (mean `8.098 ms`)
```text
SCAN f
SEARCH p USING INTEGER PRIMARY KEY (rowid=?)
SEARCH b USING INTEGER PRIMARY KEY (rowid=?)
USE TEMP B-TREE FOR GROUP BY
USE TEMP B-TREE FOR ORDER BY
```
- **After:** median `3.525 ms` (mean `3.531 ms`) — **2.3x faster**
```text
SEARCH b USING INTEGER PRIMARY KEY (rowid=?)
SEARCH f USING COVERING INDEX idx_fact_status_branch_date_prod (status=? AND branch_key=? AND date_key>? AND date_key<?)
SEARCH p USING INTEGER PRIMARY KEY (rowid=?)
USE TEMP B-TREE FOR GROUP BY
USE TEMP B-TREE FOR ORDER BY
```

### Q2: Single-Customer Transaction History Lookup (Drilldown)
- **Before:** median `2.030 ms` (mean `2.041 ms`)
```text
SCAN f
USE TEMP B-TREE FOR ORDER BY
```
- **After:** median `0.011 ms` (mean `0.011 ms`) — **192.2x faster**
```text
SEARCH f USING COVERING INDEX idx_fact_customer_date (customer_key=? AND date_key>? AND date_key<?)
```

### Q3: Q4 2026 Digital Channel Performance Slice
- **Before:** median `5.088 ms` (mean `5.081 ms`)
```text
SCAN f
USE TEMP B-TREE FOR GROUP BY
USE TEMP B-TREE FOR ORDER BY
```
- **After:** median `2.822 ms` (mean `2.824 ms`) — **1.8x faster**
```text
SEARCH f USING COVERING INDEX idx_fact_date_status_channel (date_key>? AND date_key<?)
USE TEMP B-TREE FOR GROUP BY
USE TEMP B-TREE FOR ORDER BY
```
