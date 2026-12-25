"""
Render a crisp, publication-grade 2x2 Executive Dashboard Preview PNG
directly from data/warehouse/banking_dw.db -> outputs/dashboard_preview.png.

Matches the exact visual layout & corporate banking palette in powerbi/banking_theme.json
so Ayush can preview the exact Power BI Desktop report he will build.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
WAREHOUSE_PATH = BASE_DIR / "data" / "warehouse" / "banking_dw.db"
OUT_PNG = BASE_DIR / "outputs" / "dashboard_preview.png"

NAVY = "#0F2942"
SLATE = "#334E68"
TEAL = "#0D9488"
GOLD = "#D97706"
BLUE = "#2563EB"
MUTED = "#64748B"
BG = "#F8FAFC"
CARD_BORDER = "#CBD5E1"


def main() -> None:
    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(WAREHOUSE_PATH) as conn:
        kpi = conn.execute(
            """
            SELECT
                COUNT(*) AS txns,
                COUNT(DISTINCT customer_key) AS active_custs,
                SUM(amount_cad) AS total_vol,
                SUM(fee_revenue_cad) AS total_fee,
                SUM(CASE WHEN channel IN ('Mobile App', 'Online Banking') THEN 1 ELSE 0 END) * 100.0 / COUNT(*) AS digital_pct
            FROM fact_transactions
            WHERE status = 'Completed'
            """
        ).fetchone()

        df_monthly = pd.read_sql_query(
            """
            SELECT
                printf('%04d-%02d', d.year, d.month) AS ym,
                SUM(f.amount_cad) / 1e6 AS vol_m,
                SUM(f.fee_revenue_cad) / 1e3 AS fee_k
            FROM fact_transactions f
            JOIN dim_date d ON f.date_key = d.date_key
            WHERE f.status = 'Completed'
            GROUP BY d.year, d.month
            ORDER BY d.year, d.month
            """,
            conn,
        )

        df_branch = pd.read_sql_query(
            """
            SELECT
                b.branch_name,
                b.region,
                SUM(f.fee_revenue_cad) / 1e3 AS fee_k,
                SUM(f.amount_cad) / 1e6 AS vol_m
            FROM fact_transactions f
            JOIN dim_branch b ON f.branch_key = b.branch_key
            WHERE f.status = 'Completed'
            GROUP BY b.branch_name, b.region
            ORDER BY fee_k ASC
            """,
            conn,
        )

        df_prod = pd.read_sql_query(
            """
            SELECT
                p.product_name,
                SUM(f.fee_revenue_cad) / 1e3 AS fee_k,
                SUM(f.amount_cad) / 1e6 AS vol_m
            FROM fact_transactions f
            JOIN dim_product p ON f.product_key = p.product_key
            WHERE f.status = 'Completed'
            GROUP BY p.product_name
            ORDER BY fee_k DESC
            """,
            conn,
        )

        df_channel = pd.read_sql_query(
            """
            SELECT
                d.year,
                f.channel,
                COUNT(*) AS txns
            FROM fact_transactions f
            JOIN dim_date d ON f.date_key = d.date_key
            WHERE f.status = 'Completed'
            GROUP BY d.year, f.channel
            """,
            conn,
        )

    plt.rcParams["font.sans-serif"] = ["DejaVu Sans", "Arial"]
    plt.rcParams["axes.edgecolor"] = CARD_BORDER
    plt.rcParams["axes.linewidth"] = 0.8

    fig = plt.figure(figsize=(16, 10.5), facecolor=BG)

    header_ax = fig.add_axes([0.02, 0.91, 0.96, 0.075], facecolor=NAVY)
    header_ax.set_xticks([])
    header_ax.set_yticks([])
    for sp in header_ax.spines.values():
        sp.set_visible(False)
    header_ax.text(
        0.015, 0.62,
        "CANADIAN RETAIL BANKING — EXECUTIVE BI DASHBOARD (2025–2026)",
        color="white", fontsize=16, fontweight="bold", va="center",
    )
    header_ax.text(
        0.015, 0.24,
        "Star Schema Warehouse Preview (52,500 Cleaned Transactions | 8 Canadian Branches | 6 Retail Products | Synthetic Portfolio Data)",
        color="#CBD5E1", fontsize=9.8, va="center",
    )

    txns, active_custs, total_vol, total_fee, digital_pct = kpi
    cards = [
        ("TOTAL VOLUME (CAD)", "$" + f"{total_vol/1e6:,.2f}M", NAVY),
        ("TOTAL FEE REVENUE", "$" + f"{total_fee/1e3:,.1f}K", TEAL),
        ("COMPLETED TXNS", f"{txns:,}", SLATE),
        ("ACTIVE CUSTOMERS", f"{active_custs:,}", BLUE),
        ("DIGITAL CHANNEL SHARE", f"{digital_pct:.1f}%", GOLD),
    ]
    card_w = 0.182
    gap = 0.0125
    start_x = 0.02
    for idx, (label, val, accent) in enumerate(cards):
        cx = start_x + idx * (card_w + gap)
        ax_c = fig.add_axes([cx, 0.805, card_w, 0.09], facecolor="white")
        ax_c.set_xticks([])
        ax_c.set_yticks([])
        for sp in ax_c.spines.values():
            sp.set_edgecolor(CARD_BORDER)
            sp.set_linewidth(1.0)
        ax_c.axhline(0.96, color=accent, linewidth=4.5)
        ax_c.set_xlim(0, 1)
        ax_c.set_ylim(0, 1)
        ax_c.text(0.08, 0.68, label, color=MUTED, fontsize=8.5, fontweight="bold", va="center")
        ax_c.text(0.08, 0.28, val, color=NAVY, fontsize=17, fontweight="bold", va="center")

    gs = fig.add_gridspec(2, 2, left=0.055, right=0.97, top=0.755, bottom=0.08, hspace=0.42, wspace=0.46)

    ax1 = fig.add_subplot(gs[0, 0], facecolor="white")
    x = np.arange(len(df_monthly))
    ax1.bar(x, df_monthly["vol_m"], color="#93C5FD", edgecolor="#3B82F6", linewidth=0.5, width=0.68, label="Volume ($M CAD)")
    ax1.set_title(r"Monthly Volume (CAD \$M) & Fee Revenue (CAD \$K)", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")
    ax1.set_ylabel("Volume ($M CAD)", color=SLATE, fontsize=9.5, fontweight="bold")
    ax1.set_xticks(x[::3])
    ax1.set_xticklabels(df_monthly["ym"].iloc[::3], rotation=25, ha="right", fontsize=8.5, color=SLATE)
    ax1.yaxis.grid(True, linestyle="--", alpha=0.4, color=CARD_BORDER)
    ax1.set_axisbelow(True)
    ax1.spines["top"].set_visible(False)

    ax1_r = ax1.twinx()
    ax1_r.plot(x, df_monthly["fee_k"], color=TEAL, marker="o", markersize=3.8, linewidth=2.2, label="Fee Revenue ($K CAD)")
    ax1_r.set_ylabel("Fee Revenue ($K CAD)", color=TEAL, fontsize=9.5, fontweight="bold")
    ax1_r.spines["top"].set_visible(False)

    h1, l1 = ax1.get_legend_handles_labels()
    h2, l2 = ax1_r.get_legend_handles_labels()
    ax1.legend(h1 + h2, l1 + l2, loc="upper left", frameon=True, facecolor="white", edgecolor=CARD_BORDER, fontsize=8.5)

    ax2 = fig.add_subplot(gs[0, 1], facecolor="white")
    colors_b = [NAVY if i >= len(df_branch) - 2 else TEAL if i >= len(df_branch) - 5 else "#64748B" for i in range(len(df_branch))]
    y_pos = np.arange(len(df_branch))
    ax2.barh(y_pos, df_branch["fee_k"], color=colors_b, height=0.65)
    ax2.set_yticks(y_pos)
    ax2.set_yticklabels(df_branch["branch_name"], fontsize=8.8, color=NAVY)
    ax2.set_xlabel("Fee Revenue ($K CAD)", fontsize=9.5, fontweight="bold", color=SLATE)
    ax2.set_title("Fee Revenue Performance by Canadian Branch", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")
    ax2.xaxis.grid(True, linestyle="--", alpha=0.4, color=CARD_BORDER)
    ax2.set_axisbelow(True)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    max_fee = df_branch["fee_k"].max()
    ax2.set_xlim(0, max_fee * 1.20)
    for i, val in enumerate(df_branch["fee_k"]):
        ax2.text(val + max_fee * 0.015, i, "$" + f"{val:,.1f}K", va="center", fontsize=8.5, fontweight="bold", color=NAVY)

    ax3 = fig.add_subplot(gs[1, 0], facecolor="white")
    short_names = [
        n.replace("Guaranteed Investment Certificate (GIC)", "GIC (Investment)")
         .replace("High-Interest Savings", "High-Interest Sav.")
         .replace("Personal Line of Credit", "Line of Credit")
         .replace("Cashback Credit Card", "Cashback Card")
         .replace("Residential Mortgage", "Mortgage")
         .replace("Everyday Chequing", "Chequing")
        for n in df_prod["product_name"]
    ]
    prod_colors = [NAVY, TEAL, GOLD, BLUE, "#64748B", "#0891B2"]
    px = np.arange(len(df_prod))
    ax3.bar(px, df_prod["fee_k"], color=prod_colors[:len(df_prod)], width=0.58)
    ax3.set_xticks(px)
    ax3.set_xticklabels(short_names, rotation=20, ha="right", fontsize=8.6, color=NAVY)
    ax3.set_ylabel("Fee Revenue ($K CAD)", fontsize=9.5, fontweight="bold", color=SLATE)
    ax3.set_title("Product Mix — Total Fee Revenue Contribution", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")
    ax3.yaxis.grid(True, linestyle="--", alpha=0.4, color=CARD_BORDER)
    ax3.set_axisbelow(True)
    ax3.spines["top"].set_visible(False)
    ax3.spines["right"].set_visible(False)
    max_p = df_prod["fee_k"].max()
    ax3.set_ylim(0, max_p * 1.22)
    total_p_fee = df_prod["fee_k"].sum()
    for i, val in enumerate(df_prod["fee_k"]):
        pct = 100.0 * val / total_p_fee
        ax3.text(i, val + max_p * 0.025, "$" + f"{val:,.0f}K\n({pct:.1f}%)", ha="center", va="bottom", fontsize=8.0, fontweight="bold", color=NAVY)

    ax4 = fig.add_subplot(gs[1, 1], facecolor="white")
    piv = df_channel.pivot(index="channel", columns="year", values="txns").fillna(0)
    piv_pct = piv.div(piv.sum(axis=0), axis=1) * 100.0
    ch_order = ["Mobile App", "Online Banking", "Branch", "ATM"]
    piv_pct = piv_pct.reindex(ch_order)

    cx = np.arange(len(ch_order))
    w = 0.36
    b1 = ax4.bar(cx - w / 2, piv_pct[2025], width=w, color="#94A3B8", label="2025")
    b2 = ax4.bar(cx + w / 2, piv_pct[2026], width=w, color=TEAL, label="2026")
    ax4.set_xticks(cx)
    ax4.set_xticklabels(ch_order, fontsize=9.2, color=NAVY)
    ax4.set_ylabel("Share of Transactions (%)", fontsize=9.5, fontweight="bold", color=SLATE)
    ax4.set_title("Channel Adoption Shift (2025 vs 2026)", fontsize=11.5, fontweight="bold", color=NAVY, pad=10, loc="left")
    ax4.yaxis.grid(True, linestyle="--", alpha=0.4, color=CARD_BORDER)
    ax4.set_axisbelow(True)
    ax4.spines["top"].set_visible(False)
    ax4.spines["right"].set_visible(False)
    ax4.set_ylim(0, 56)
    ax4.legend(loc="upper right", frameon=True, facecolor="white", edgecolor=CARD_BORDER, fontsize=9)
    for bars_grp in (b1, b2):
        for bar in bars_grp:
            h = bar.get_height()
            ax4.text(bar.get_x() + bar.get_width() / 2, h + 1.0, f"{h:.1f}%", ha="center", va="bottom", fontsize=8.2, fontweight="bold", color=NAVY)

    fig.text(
        0.02, 0.012,
        "Built with Python + SQLite Star Schema | Mirrors Power BI Desktop layout (powerbi/dax_measures.dax + powerbi/banking_theme.json)",
        fontsize=8.5, color=MUTED,
    )

    fig.savefig(OUT_PNG, dpi=200, facecolor=BG)
    plt.close(fig)
    print(f"Rendered dashboard preview PNG to {OUT_PNG}")


if __name__ == "__main__":
    main()
