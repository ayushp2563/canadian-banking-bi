import path from "node:path";

export const ROOT_DIR = process.cwd();

export const WAREHOUSE_PATH = path.join(ROOT_DIR, "data", "warehouse", "banking_dw.db");
export const QUALITY_REPORT_PATH = path.join(ROOT_DIR, "outputs", "etl_quality_report.json");
export const BENCHMARK_REPORT_PATH = path.join(ROOT_DIR, "outputs", "sql_benchmark_report.md");
export const ADVANCED_SQL_PATH = path.join(ROOT_DIR, "sql", "02_advanced_analytics.sql");
export const OPTIMIZATION_SQL_PATH = path.join(ROOT_DIR, "sql", "03_query_optimization.sql");
export const SCHEMA_SQL_PATH = path.join(ROOT_DIR, "sql", "01_star_schema.sql");
export const GUIDE_PATH = path.join(ROOT_DIR, "LEARN_AND_BUILD_GUIDE.md");

export const DOWNLOADS = {
  "excel-workbook": {
    relativePath: "excel/Canadian_Banking_Executive_Report.xlsx",
    filename: "Canadian_Banking_Executive_Report.xlsx",
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  "power-query": {
    relativePath: "excel/power_query_transform.m",
    filename: "power_query_transform.m",
    contentType: "text/plain; charset=utf-8",
  },
  "vba-macro": {
    relativePath: "excel/vba_report_automation.bas",
    filename: "vba_report_automation.bas",
    contentType: "text/plain; charset=utf-8",
  },
  "dax-measures": {
    relativePath: "powerbi/dax_measures.dax",
    filename: "dax_measures.dax",
    contentType: "text/plain; charset=utf-8",
  },
  "powerbi-theme": {
    relativePath: "powerbi/banking_theme.json",
    filename: "banking_theme.json",
    contentType: "application/json; charset=utf-8",
  },
  "csv-fact": {
    relativePath: "data/processed/fact_transactions.csv",
    filename: "fact_transactions.csv",
    contentType: "text/csv; charset=utf-8",
  },
  "csv-date": {
    relativePath: "data/processed/dim_date.csv",
    filename: "dim_date.csv",
    contentType: "text/csv; charset=utf-8",
  },
  "csv-customer": {
    relativePath: "data/processed/dim_customer.csv",
    filename: "dim_customer.csv",
    contentType: "text/csv; charset=utf-8",
  },
  "csv-branch": {
    relativePath: "data/processed/dim_branch.csv",
    filename: "dim_branch.csv",
    contentType: "text/csv; charset=utf-8",
  },
  "csv-product": {
    relativePath: "data/processed/dim_product.csv",
    filename: "dim_product.csv",
    contentType: "text/csv; charset=utf-8",
  },
} as const;

export type DownloadId = keyof typeof DOWNLOADS;

export const KIT_FILES = {
  "power-query": {
    relativePath: "excel/power_query_transform.m",
    language: "plaintext",
    title: "Power Query M",
  },
  "vba-macro": {
    relativePath: "excel/vba_report_automation.bas",
    language: "vbnet",
    title: "VBA Automation Macro",
  },
  "dax-measures": {
    relativePath: "powerbi/dax_measures.dax",
    language: "plaintext",
    title: "Power BI DAX Measures",
  },
  "powerbi-theme": {
    relativePath: "powerbi/banking_theme.json",
    language: "json",
    title: "Power BI Banking Theme",
  },
  "star-schema": {
    relativePath: "sql/01_star_schema.sql",
    language: "sql",
    title: "Star Schema DDL",
  },
  "advanced-sql": {
    relativePath: "sql/02_advanced_analytics.sql",
    language: "sql",
    title: "Advanced Analytics SQL",
  },
  "optimization-sql": {
    relativePath: "sql/03_query_optimization.sql",
    language: "sql",
    title: "Composite Index SQL",
  },
} as const;
