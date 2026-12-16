"""Seed PostgreSQL with mock wholesale sales data.

    DATABASE_URL=postgresql://localhost/inventory python db/seed.py
"""
import os
import random
from datetime import date, timedelta

import psycopg2

random.seed(7)
URL = os.environ.get("DATABASE_URL", "postgresql://localhost/inventory")

CATALOG = [
    ("Wireless Mouse", "Electronics", 6.5, 14.99),
    ("USB-C Cable 6ft", "Electronics", 2.1, 7.99),
    ("Bluetooth Speaker", "Electronics", 18.0, 39.99),
    ("Phone Stand", "Accessories", 3.0, 9.99),
    ("Laptop Sleeve 15in", "Accessories", 7.5, 19.99),
    ("Ceramic Mug", "Home", 1.8, 6.49),
    ("Scented Candle", "Home", 3.2, 12.99),
    ("Throw Blanket", "Home", 9.0, 24.99),
    ("Yoga Mat", "Fitness", 8.0, 22.99),
    ("Resistance Bands", "Fitness", 4.0, 13.99),
    ("Water Bottle 32oz", "Fitness", 5.0, 16.99),
    ("Desk Lamp LED", "Office", 11.0, 29.99),
    ("Notebook 3-pack", "Office", 2.5, 8.99),
    ("Gel Pens 12-pack", "Office", 2.0, 7.49),
    ("Backpack", "Accessories", 14.0, 34.99),
]

# A few fixed stock levels so the demo always shows each alert state.
DEMO_STOCK = {"Phone Stand": 0, "Ceramic Mug": 35, "Yoga Mat": 90}


def main(days=120):
    conn = psycopg2.connect(URL)
    cur = conn.cursor()
    with open(os.path.join(os.path.dirname(__file__), "schema.sql")) as f:
        cur.execute(f.read())
    today = date.today()
    for i, (name, cat, cost, price) in enumerate(CATALOG, 1):
        stock = DEMO_STOCK.get(name, random.randint(20, 600))
        cur.execute(
            "INSERT INTO products (sku, name, category, unit_cost, unit_price, stock, reorder_point)"
            " VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id",
            (f"SKU-{1000 + i}", name, cat, cost, price, stock, random.choice([40, 60, 80])),
        )
        pid = cur.fetchone()[0]
        base = random.uniform(2, 14)  # average units/day for this product
        for d in range(days):
            day = today - timedelta(days=days - d)
            weekend = 0.6 if day.weekday() >= 5 else 1.0
            trend = 1 + 0.003 * d
            qty = int(max(0, random.gauss(base * weekend * trend, base * 0.35)))
            if qty:
                cur.execute(
                    "INSERT INTO sales (product_id, quantity, unit_price, sold_at) VALUES (%s,%s,%s,%s)",
                    (pid, qty, price, day),
                )
    conn.commit()
    cur.execute("SELECT count(*) FROM products"); p = cur.fetchone()[0]
    cur.execute("SELECT count(*) FROM sales"); s = cur.fetchone()[0]
    print(f"seeded {p} products, {s} sales rows")


if __name__ == "__main__":
    main()
