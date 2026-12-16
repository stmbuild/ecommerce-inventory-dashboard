"""Analyse sales events with Pandas and visualise outcomes with Matplotlib.

    DATABASE_URL=postgresql://localhost/inventory python analytics/analyze_sales.py

Outputs PNG charts and a summary CSV in analytics/output/.
"""
import os

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
import psycopg2

URL = os.environ.get("DATABASE_URL", "postgresql://localhost/inventory")
OUT = os.path.join(os.path.dirname(__file__), "output")


def load():
    with psycopg2.connect(URL) as conn:
        sales = pd.read_sql(
            "SELECT s.sold_at, s.quantity, s.unit_price, p.name, p.category, p.unit_cost "
            "FROM sales s JOIN products p ON p.id = s.product_id", conn,
            parse_dates=["sold_at"])
    sales["unit_price"] = sales["unit_price"].astype(float)
    sales["unit_cost"] = sales["unit_cost"].astype(float)
    sales["revenue"] = sales["quantity"] * sales["unit_price"]
    sales["profit"] = sales["quantity"] * (sales["unit_price"] - sales["unit_cost"])
    return sales


def summarize(sales):
    return (sales.groupby("name")
            .agg(units=("quantity", "sum"), revenue=("revenue", "sum"), profit=("profit", "sum"))
            .assign(margin=lambda d: d["profit"] / d["revenue"])
            .sort_values("revenue", ascending=False))


def main():
    os.makedirs(OUT, exist_ok=True)
    sales = load()
    summary = summarize(sales)
    summary.round(2).to_csv(os.path.join(OUT, "product_summary.csv"))
    print(summary.head(10).round(2))

    weekly = sales.set_index("sold_at")["revenue"].resample("W").sum()
    fig, ax = plt.subplots(figsize=(8, 4))
    weekly.plot(ax=ax, marker="o")
    ax.set(title="Weekly revenue", xlabel="", ylabel="USD")
    fig.tight_layout(); fig.savefig(os.path.join(OUT, "weekly_revenue.png"), dpi=120)

    fig, ax = plt.subplots(figsize=(8, 4))
    sales.groupby("category")["profit"].sum().sort_values().plot.barh(ax=ax)
    ax.set(title="Profit by category (all time)", xlabel="USD", ylabel="")
    fig.tight_layout(); fig.savefig(os.path.join(OUT, "profit_by_category.png"), dpi=120)

    order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    dow = sales.groupby(sales["sold_at"].dt.day_name())["quantity"].sum().reindex(order)
    fig, ax = plt.subplots(figsize=(8, 4))
    dow.plot.bar(ax=ax)
    ax.set(title="Units sold by day of week", xlabel="", ylabel="Units")
    fig.tight_layout(); fig.savefig(os.path.join(OUT, "units_by_weekday.png"), dpi=120)
    print(f"charts written to {OUT}")


if __name__ == "__main__":
    main()
