"""
Build the formatted multi-sheet Excel Executive Reporting Workbook:
  excel/Canadian_Banking_Executive_Report.xlsx

Tabs:
  1. Executive_KPI_Dashboard  - Live Excel formulas (SUMIFS, COUNTIFS, AVERAGEIFS, INDEX/MATCH) + native Excel charts
  2. Branch_Product_Summary   - Pivot-ready aggregated table (Branch x Product x Year-Month)
  3. Transactions_Sample      - Clean 5,000-row star-joined Excel Table (tblTransactions) for Pivot Tables & Slicers
  4. Setup_Instructions       - Step-by-step in-workbook guide for Pivots, Power Query M, and VBA macro
"""

from __future__ import annotations

import datetime as dt
import sqlite3
from pathlib import Path

import openpyxl
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

BASE_DIR = Path(__file__).resolve().parent.parent
WAREHOUSE_PATH = BASE_DIR / "data" / "warehouse" / "banking_dw.db"
OUT_XLSX = BASE_DIR / "excel" / "Canadian_Banking_Executive_Report.xlsx"

NAVY = "0F2942"
SLATE = "334E68"
TEAL = "0D9488"
LIGHT_BG = "F1F5F9"
CARD_BG = "E2E8F0"
WHITE = "FFFFFF"
BORDER_GRAY = "CBD5E1"

THIN_BORDER = Border(
    left=Side(style="thin", color=BORDER_GRAY),
    right=Side(style="thin", color=BORDER_GRAY),
    top=Side(style="thin", color=BORDER_GRAY),
    bottom=Side(style="thin", color=BORDER_GRAY),
)


def style_header_row(ws, row_idx: int, max_col: int) -> None:
    fill = PatternFill("solid", fgColor=NAVY)
    font = Font(name="Calibri", size=11, bold=True, color=WHITE)
    for col in range(1, max_col + 1):
        cell = ws.cell(row=row_idx, column=col)
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER
    ws.row_dimensions[row_idx].height = 24


def autofit_columns(ws, min_width: int = 12, max_width: int = 38) -> None:
    for col_cells in ws.columns:
        col_letter = get_column_letter(col_cells[0].column)
        max_len = 0
        for cell in col_cells:
            if cell.value is None:
                continue
            val_str = str(cell.value)
            if val_str.startswith("="):
                val_str = "123,456,789"
            max_len = max(max_len, len(val_str))
        ws.column_dimensions[col_letter].width = max(min_width, min(max_width, max_len + 4))


def main() -> None:
    OUT_XLSX.parent.mkdir(parents=True, exist_ok=True)
    wb = openpyxl.Workbook()

    with sqlite3.connect(WAREHOUSE_PATH) as conn:
        bp_rows = conn.execute(
            """
            SELECT
                printf('%04d-%02d', d.year, d.month) AS year_month,
                d.year,
                b.branch_name,
                b.region,
                p.product_name,
                p.category,
                COUNT(*)                         AS txn_count,
                ROUND(SUM(f.amount_cad), 2)      AS total_volume_cad,
                ROUND(SUM(f.fee_revenue_cad), 2) AS total_fee_revenue_cad,
                ROUND(AVG(f.amount_cad), 2)      AS avg_txn_cad
            FROM fact_transactions f
            JOIN dim_date d    ON f.date_key = d.date_key
            JOIN dim_branch b  ON f.branch_key = b.branch_key
            JOIN dim_product p ON f.product_key = p.product_key
            WHERE f.status = 'Completed'
            GROUP BY d.year, d.month, b.branch_name, b.region, p.product_name, p.category
            ORDER BY d.year, d.month, b.branch_name, p.product_name
            """
        ).fetchall()

        months = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT printf('%04d-%02d', year, month) AS ym FROM dim_date ORDER BY ym"
            ).fetchall()
        ]
        branches = conn.execute(
            "SELECT branch_name, region FROM dim_branch ORDER BY branch_key"
        ).fetchall()
        active_customers = conn.execute(
            "SELECT COUNT(DISTINCT customer_key) FROM fact_transactions WHERE status = 'Completed'"
        ).fetchone()[0]

        sample_rows = conn.execute(
            """
            SELECT
                f.txn_id,
                d.full_date,
                d.year,
                d.quarter,
                d.month_name,
                b.branch_name,
                b.region,
                p.product_name,
                p.category,
                c.segment,
                c.age_band,
                f.channel,
                f.status,
                f.amount_cad,
                f.fee_revenue_cad
            FROM fact_transactions f
            JOIN dim_date d     ON f.date_key = d.date_key
            JOIN dim_branch b   ON f.branch_key = b.branch_key
            JOIN dim_product p  ON f.product_key = p.product_key
            JOIN dim_customer c ON f.customer_key = c.customer_key
            ORDER BY f.txn_key DESC
            LIMIT 5000
            """
        ).fetchall()

    # =========================================================================
    # TAB 1: Executive_KPI_Dashboard
    # =========================================================================
    ws_dash = wb.active
    ws_dash.title = "Executive_KPI_Dashboard"
    ws_dash.views.sheetView[0].showGridLines = True

    ws_dash.merge_cells("A1:I1")
    ws_dash["A1"] = "CANADIAN RETAIL BANKING — EXECUTIVE KPI DASHBOARD (2025–2026)"
    ws_dash["A1"].font = Font(name="Calibri", size=16, bold=True, color=WHITE)
    ws_dash["A1"].fill = PatternFill("solid", fgColor=NAVY)
    ws_dash["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_dash.row_dimensions[1].height = 34

    ws_dash.merge_cells("A2:F2")
    ws_dash["A2"] = "Synthetic portfolio dataset | Completed retail banking transactions | Live Excel formulas (SUMIFS, COUNTIFS, AVERAGEIFS, INDEX/MATCH)"
    ws_dash["A2"].font = Font(name="Calibri", size=10, italic=True, color=SLATE)
    ws_dash["A2"].fill = PatternFill("solid", fgColor=LIGHT_BG)
    ws_dash["A2"].alignment = Alignment(horizontal="left", vertical="center", indent=1)

    ws_dash["G2"] = "Last Refreshed:"
    ws_dash["G2"].font = Font(name="Calibri", size=10, bold=True, color=SLATE)
    ws_dash["G2"].fill = PatternFill("solid", fgColor=LIGHT_BG)
    ws_dash["G2"].alignment = Alignment(horizontal="right", vertical="center")
    ws_dash.merge_cells("H2:I2")
    ws_dash["H2"] = dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    ws_dash["H2"].font = Font(name="Calibri", size=10, color=NAVY)
    ws_dash["H2"].fill = PatternFill("solid", fgColor=LIGHT_BG)
    ws_dash["H2"].alignment = Alignment(horizontal="left", vertical="center")
    ws_dash.row_dimensions[2].height = 22

    bp_last = len(bp_rows) + 1
    rng_ym = "Branch_Product_Summary!$A$2:$A$" + str(bp_last)
    rng_br = "Branch_Product_Summary!$C$2:$C$" + str(bp_last)
    rng_reg = "Branch_Product_Summary!$D$2:$D$" + str(bp_last)
    rng_tx = "Branch_Product_Summary!$G$2:$G$" + str(bp_last)
    rng_vol = "Branch_Product_Summary!$H$2:$H$" + str(bp_last)
    rng_fee = "Branch_Product_Summary!$I$2:$I$" + str(bp_last)

    kpis = [
        ("A", "B", "TOTAL VOLUME (CAD)", f"=SUM(Branch_Product_Summary!H2:H{bp_last})", "$#,##0"),
        ("C", "D", "TOTAL FEE REVENUE (CAD)", f"=SUM(Branch_Product_Summary!I2:I{bp_last})", "$#,##0"),
        ("E", "E", "COMPLETED TXNS", f"=SUM(Branch_Product_Summary!G2:G{bp_last})", "#,##0"),
        ("F", "F", "ACTIVE CUSTOMERS", active_customers, "#,##0"),
        ("G", "G", "AVG TXN VALUE", f"=SUM(Branch_Product_Summary!H2:H{bp_last})/SUM(Branch_Product_Summary!G2:G{bp_last})", "$#,##0.00"),
        ("H", "I", "TOP BRANCH (FEE REV)", "=INDEX(A35:A42,MATCH(MAX(D35:D42),D35:D42,0))", "@"),
    ]
    ws_dash.row_dimensions[4].height = 20
    ws_dash.row_dimensions[5].height = 30
    for c1, c2, label, formula, num_fmt in kpis:
        if c1 != c2:
            ws_dash.merge_cells(f"{c1}4:{c2}4")
            ws_dash.merge_cells(f"{c1}5:{c2}5")
        lbl_cell = ws_dash[f"{c1}4"]
        lbl_cell.value = label
        lbl_cell.font = Font(name="Calibri", size=9, bold=True, color=WHITE)
        lbl_cell.fill = PatternFill("solid", fgColor=SLATE)
        lbl_cell.alignment = Alignment(horizontal="center", vertical="center")

        val_cell = ws_dash[f"{c1}5"]
        val_cell.value = formula
        val_cell.font = Font(name="Calibri", size=14, bold=True, color=NAVY)
        val_cell.fill = PatternFill("solid", fgColor=CARD_BG)
        val_cell.alignment = Alignment(horizontal="center", vertical="center")
        val_cell.number_format = num_fmt

        for r in (4, 5):
            for col_i in range(openpyxl.utils.column_index_from_string(c1), openpyxl.utils.column_index_from_string(c2) + 1):
                ws_dash.cell(row=r, column=col_i).border = THIN_BORDER

    # Section A: Monthly Trend Table (Rows 7..32)
    ws_dash["A7"] = "Monthly Transaction Volume & Fee Revenue Trend (Live SUMIFS Formulas)"
    ws_dash["A7"].font = Font(name="Calibri", size=12, bold=True, color=NAVY)

    m_headers = ["Year-Month", "Completed Txns", "Total Volume (CAD)", "Fee Revenue (CAD)", "Avg Txn (CAD)"]
    for idx, h in enumerate(m_headers, start=1):
        ws_dash.cell(row=8, column=idx, value=h)
    style_header_row(ws_dash, 8, len(m_headers))

    for i, ym in enumerate(months, start=9):
        ws_dash.cell(row=i, column=1, value=ym).alignment = Alignment(horizontal="center")
        ws_dash.cell(row=i, column=2, value=f"=SUMIFS({rng_tx},{rng_ym},A{i})").number_format = "#,##0"
        ws_dash.cell(row=i, column=3, value=f"=SUMIFS({rng_vol},{rng_ym},A{i})").number_format = "$#,##0"
        ws_dash.cell(row=i, column=4, value=f"=SUMIFS({rng_fee},{rng_ym},A{i})").number_format = "$#,##0"
        ws_dash.cell(row=i, column=5, value=f"=IF(B{i}>0,C{i}/B{i},0)").number_format = "$#,##0.00"
        for col in range(1, 6):
            ws_dash.cell(row=i, column=col).border = THIN_BORDER
            if i % 2 == 0:
                ws_dash.cell(row=i, column=col).fill = PatternFill("solid", fgColor=LIGHT_BG)

    # Section B: Branch Performance Summary (Rows 34..42)
    ws_dash["A33"] = "Branch Performance Summary (Live SUMIFS, COUNTIFS & AVERAGEIFS)"
    ws_dash["A33"].font = Font(name="Calibri", size=12, bold=True, color=NAVY)

    b_headers = ["Branch Name", "Region", "Completed Txns", "Fee Revenue (CAD)", "Total Volume (CAD)", "Active Month-Product Slices"]
    for idx, h in enumerate(b_headers, start=1):
        ws_dash.cell(row=34, column=idx, value=h)
    style_header_row(ws_dash, 34, len(b_headers))

    for i, (bname, region) in enumerate(branches, start=35):
        ws_dash.cell(row=i, column=1, value=bname)
        ws_dash.cell(row=i, column=2, value=region)
        ws_dash.cell(row=i, column=3, value=f"=SUMIFS({rng_tx},{rng_br},A{i})").number_format = "#,##0"
        ws_dash.cell(row=i, column=4, value=f"=SUMIFS({rng_fee},{rng_br},A{i})").number_format = "$#,##0"
        ws_dash.cell(row=i, column=5, value=f"=SUMIFS({rng_vol},{rng_br},A{i})").number_format = "$#,##0"
        ws_dash.cell(row=i, column=6, value=f"=COUNTIFS({rng_br},A{i})").number_format = "#,##0"
        for col in range(1, 7):
            ws_dash.cell(row=i, column=col).border = THIN_BORDER
            if i % 2 == 0:
                ws_dash.cell(row=i, column=col).fill = PatternFill("solid", fgColor=LIGHT_BG)

    ws_dash["A44"] = "Avg Monthly-Product Slice Volume (GTA Branches, AVERAGEIFS):"
    ws_dash["A44"].font = Font(name="Calibri", size=10, bold=True, color=SLATE)
    ws_dash.merge_cells("A44:D44")
    ws_dash["E44"] = f'=AVERAGEIFS({rng_vol},{rng_reg},"GTA")'
    ws_dash["E44"].font = Font(name="Calibri", size=10, bold=True, color=NAVY)
    ws_dash["E44"].number_format = "$#,##0"

    # Native Excel Chart 1: Monthly Fee Revenue Line Chart
    line_chart = LineChart()
    line_chart.title = "Monthly Fee Revenue Trend (CAD)"
    line_chart.style = 10
    line_chart.y_axis.title = "Fee Revenue (CAD)"
    line_chart.x_axis.title = "Month"
    line_chart.legend = None
    data_ref = Reference(ws_dash, min_col=4, min_row=8, max_row=32)
    cats_ref = Reference(ws_dash, min_col=1, min_row=9, max_row=32)
    line_chart.add_data(data_ref, titles_from_data=True)
    line_chart.set_categories(cats_ref)
    line_chart.width = 16
    line_chart.height = 10
    ws_dash.add_chart(line_chart, "G8")

    # Native Excel Chart 2: Branch Fee Revenue Bar Chart
    bar_chart = BarChart()
    bar_chart.type = "bar"
    bar_chart.title = "Fee Revenue by Canadian Branch (CAD)"
    bar_chart.style = 11
    bar_chart.x_axis.title = "Fee Revenue (CAD)"
    bar_chart.legend = None
    b_data = Reference(ws_dash, min_col=4, min_row=34, max_row=42)
    b_cats = Reference(ws_dash, min_col=1, min_row=35, max_row=42)
    bar_chart.add_data(b_data, titles_from_data=True)
    bar_chart.set_categories(b_cats)
    bar_chart.width = 16
    bar_chart.height = 9.5
    ws_dash.add_chart(bar_chart, "G26")

    ws_dash.freeze_panes = "A4"
    autofit_columns(ws_dash, min_width=14, max_width=32)
    ws_dash.column_dimensions["A"].width = 28

    # =========================================================================
    # TAB 2: Branch_Product_Summary
    # =========================================================================
    ws_bp = wb.create_sheet("Branch_Product_Summary")
    bp_headers = [
        "Year_Month", "Year", "Branch_Name", "Region", "Product_Name",
        "Category", "Txn_Count", "Total_Volume_CAD", "Total_Fee_Revenue_CAD", "Avg_Txn_CAD"
    ]
    ws_bp.append(bp_headers)
    style_header_row(ws_bp, 1, len(bp_headers))
    for row in bp_rows:
        ws_bp.append(list(row))
    for r in range(2, len(bp_rows) + 2):
        ws_bp.cell(row=r, column=7).number_format = "#,##0"
        ws_bp.cell(row=r, column=8).number_format = "$#,##0"
        ws_bp.cell(row=r, column=9).number_format = "$#,##0.00"
        ws_bp.cell(row=r, column=10).number_format = "$#,##0.00"
    ws_bp.freeze_panes = "A2"
    ws_bp.auto_filter.ref = f"A1:J{len(bp_rows) + 1}"
    autofit_columns(ws_bp)

    # =========================================================================
    # TAB 3: Transactions_Sample (5,000 rows as formal Excel Table)
    # =========================================================================
    ws_tx = wb.create_sheet("Transactions_Sample")
    tx_headers = [
        "Txn_ID", "Txn_Date", "Year", "Quarter", "Month_Name",
        "Branch_Name", "Region", "Product_Name", "Category",
        "Customer_Segment", "Age_Band", "Channel", "Status",
        "Amount_CAD", "Fee_Revenue_CAD"
    ]
    ws_tx.append(tx_headers)
    style_header_row(ws_tx, 1, len(tx_headers))
    for row in sample_rows:
        ws_tx.append(list(row))
    for r in range(2, len(sample_rows) + 2):
        ws_tx.cell(row=r, column=14).number_format = "$#,##0.00"
        ws_tx.cell(row=r, column=15).number_format = "$#,##0.00"

    tbl = Table(displayName="tblTransactions", ref=f"A1:O{len(sample_rows) + 1}")
    tbl.tableStyleInfo = TableStyleInfo(
        name="TableStyleMedium9",
        showFirstColumn=False,
        showLastColumn=False,
        showRowStripes=True,
        showColumnStripes=False,
    )
    ws_tx.add_table(tbl)
    ws_tx.freeze_panes = "A2"
    autofit_columns(ws_tx)

    # =========================================================================
    # TAB 4: Setup_Instructions
    # =========================================================================
    ws_guide = wb.create_sheet("Setup_Instructions")
    ws_guide["A1"] = "Hands-On Excel Setup Guide: Pivot Tables, Power Query & VBA"
    ws_guide["A1"].font = Font(name="Calibri", size=14, bold=True, color=WHITE)
    ws_guide["A1"].fill = PatternFill("solid", fgColor=NAVY)
    ws_guide.merge_cells("A1:B1")
    ws_guide.row_dimensions[1].height = 28

    steps = [
        ("1. Insert Pivot Table + Slicers (3 mins)",
         "Click anywhere inside tblTransactions on the Transactions_Sample tab -> Insert -> PivotTable -> New Worksheet. "
         "Drag Branch_Name to Rows, Category to Columns, Amount_CAD & Fee_Revenue_CAD to Values. "
         "Then click PivotTable Analyze -> Insert Slicer -> select Year, Region, and Channel."),
        ("2. Load & Clean Raw Data with Power Query M",
         "Go to Data -> Get Data -> From Other Sources -> Blank Query -> Home -> Advanced Editor. "
         "Paste the contents of excel/power_query_transform.m, update the FilePath variable to your local data/raw/raw_transactions.csv path, and click Close & Load."),
        ("3. Automate Refresh & PDF Export with VBA",
         "Press Alt + F11 to open the VBA Editor -> File -> Import File -> select excel/vba_report_automation.bas. "
         "Save the workbook as .xlsm (Macro-Enabled), then press Alt + F8 and run RefreshAndExportExecutiveReport. "
         "It refreshes all Pivot Tables & Power Query tables, updates cell H2 timestamp, auto-fits columns, and exports Executive_KPI_Dashboard to a dated PDF."),
    ]
    for idx, (title, body) in enumerate(steps, start=3):
        c1 = ws_guide.cell(row=idx, column=1, value=title)
        c1.font = Font(name="Calibri", size=11, bold=True, color=NAVY)
        c1.alignment = Alignment(vertical="top", wrap_text=True)
        c2 = ws_guide.cell(row=idx, column=2, value=body)
        c2.font = Font(name="Calibri", size=10, color="1E293B")
        c2.alignment = Alignment(vertical="top", wrap_text=True)
        c1.border = THIN_BORDER
        c2.border = THIN_BORDER
        ws_guide.row_dimensions[idx].height = 68

    ws_guide.column_dimensions["A"].width = 36
    ws_guide.column_dimensions["B"].width = 95

    wb.save(OUT_XLSX)
    print(f"Saved Excel workbook to {OUT_XLSX}")
    print(f"  Branch_Product_Summary rows: {len(bp_rows):,}")
    print(f"  Transactions_Sample rows:    {len(sample_rows):,}")


if __name__ == "__main__":
    main()
