"""Analyse sales events with Pandas and visualise outcomes with Matplotlib.

    DATABASE_URL=postgresql://localhost/inventory python analytics/analyze_sales.py

Writes PNG charts and a per-product summary CSV to analytics/output/.
"""
import os

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
import pandas as pd
import psycopg2

URL = os.environ.get("DATABASE_URL", "postgresql://localhost/inventory")
OUT = os.path.join(os.path.dirname(__file__), "output")
BLUE = "#2563eb"
USD = FuncFormatter(lambda v, _: f"${v / 1000:g}K" if abs(v) >= 1000 else f"${v:,.0f}")

QUERY = """
    SELECT s.sold_at, s.quantity, s.unit_price, p.name, p.category, p.unit_cost
    FROM sales s JOIN products p ON p.id = s.product_id
"""


def load():
    """Load every sale joined with its product and add revenue/profit columns."""
    with psycopg2.connect(URL) as conn, conn.cursor() as cur:
        cur.execute(QUERY)
        cols = [c.name for c in cur.description]
        sales = pd.DataFrame(cur.fetchall(), columns=cols)
    sales["sold_at"] = pd.to_datetime(sales["sold_at"])
    sales[["unit_price", "unit_cost"]] = sales[["unit_price", "unit_cost"]].astype(float)
    sales["revenue"] = sales["quantity"] * sales["unit_price"]
    sales["profit"] = sales["quantity"] * (sales["unit_price"] - sales["unit_cost"])
    return sales


def summarize(sales):
    """Units, revenue, profit and margin per product, best sellers first."""
    return (sales.groupby("name")
            .agg(units=("quantity", "sum"), revenue=("revenue", "sum"), profit=("profit", "sum"))
            .assign(margin=lambda d: d["profit"] / d["revenue"])
            .sort_values("revenue", ascending=False))


def style(ax, title):
    ax.set_title(title, loc="left", fontsize=12, fontweight="bold")
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y" if ax.name == "rectilinear" else "both", color="#e5e7eb")
    ax.set_axisbelow(True)


def plot_weekly(sales, ax):
    # Drop the current, partial week so the trend isn't dragged down at the end.
    weekly = sales.set_index("sold_at")["revenue"].resample("W").sum().iloc[:-1]
    ax.plot(weekly.index, weekly.values, color=BLUE, marker="o", markersize=4)
    ax.fill_between(weekly.index, weekly.values, color=BLUE, alpha=0.1)
    ax.yaxis.set_major_formatter(USD)
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%b %d"))
    ax.set_ylim(bottom=0)
    style(ax, "Weekly revenue")


def plot_category_profit(sales, ax):
    profit = sales.groupby("category")["profit"].sum().sort_values()
    ax.barh(profit.index, profit.values, color=BLUE)
    ax.xaxis.set_major_formatter(USD)
    style(ax, "Profit by category")
    ax.grid(axis="y", visible=False)
    ax.grid(axis="x", color="#e5e7eb")


def plot_weekday(sales, ax):
    order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    dow = sales.groupby(sales["sold_at"].dt.day_name())["quantity"].sum().reindex(order)
    ax.bar([d[:3] for d in order], dow.values, color=BLUE)
    style(ax, "Units sold by day of week")


def plot_margin(summary, ax):
    top = summary.head(8).sort_values("margin")
    ax.barh(top.index, top["margin"] * 100, color=BLUE)
    ax.xaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.0f}%"))
    style(ax, "Profit margin, top 8 products by revenue")
    ax.grid(axis="y", visible=False)
    ax.grid(axis="x", color="#e5e7eb")


def save(fig, name):
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, name), dpi=120)
    plt.close(fig)


def main():
    os.makedirs(OUT, exist_ok=True)
    sales = load()
    summary = summarize(sales)
    summary.round(2).to_csv(os.path.join(OUT, "product_summary.csv"))
    print(summary.head(10).round(2).to_string())

    for name, fn, arg in [("weekly_revenue.png", plot_weekly, sales),
                          ("profit_by_category.png", plot_category_profit, sales),
                          ("units_by_weekday.png", plot_weekday, sales),
                          ("margin_by_product.png", plot_margin, summary)]:
        fig, ax = plt.subplots(figsize=(8, 4))
        fn(arg, ax)
        save(fig, name)

    # One overview image combining all four charts.
    fig, axes = plt.subplots(2, 2, figsize=(13, 8))
    plot_weekly(sales, axes[0, 0])
    plot_category_profit(sales, axes[0, 1])
    plot_weekday(sales, axes[1, 0])
    plot_margin(summary, axes[1, 1])
    save(fig, "overview.png")
    print(f"charts written to {OUT}")


if __name__ == "__main__":
    main()
