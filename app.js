import express from "express";
import cors from "cors";
import { pool } from "./db.js";
import { estimateRestock } from "./restock.js";

export const app = express();
app.use(cors());
app.use(express.json());

const asyncRoute = (fn) => (req, res, next) => fn(req, res).catch(next);

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Products with stock, 30-day sales velocity and restock estimate.
app.get("/api/products", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT p.id, p.sku, p.name, p.category, p.unit_price::float AS unit_price,
           p.stock, p.reorder_point,
           COALESCE(SUM(s.quantity), 0)::float / 30 AS daily_avg
    FROM products p
    LEFT JOIN sales s ON s.product_id = p.id AND s.sold_at >= CURRENT_DATE - 30
    GROUP BY p.id
    ORDER BY p.name`);
  res.json(rows.map((r) => ({
    ...r,
    daily_avg: Math.round(r.daily_avg * 100) / 100,
    restock: estimateRestock(r.stock, r.daily_avg, r.reorder_point),
  })));
}));

// Headline numbers for the dashboard cards.
app.get("/api/summary", asyncRoute(async (_req, res) => {
  const { rows: [inv] } = await pool.query(`
    SELECT COUNT(*)::int AS products,
           COALESCE(SUM(stock * unit_cost), 0)::float AS inventory_value,
           COUNT(*) FILTER (WHERE stock <= reorder_point)::int AS needs_reorder
    FROM products`);
  const { rows: [rev] } = await pool.query(`
    SELECT COALESCE(SUM(quantity * unit_price), 0)::float AS revenue_30d,
           COALESCE(SUM(quantity), 0)::int AS units_30d
    FROM sales WHERE sold_at >= CURRENT_DATE - 30`);
  res.json({ ...inv, ...rev });
}));

// Daily revenue for the last N days (default 60).
app.get("/api/sales/daily", asyncRoute(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 60, 1), 365);
  const { rows } = await pool.query(
    `SELECT sold_at::text AS date,
            SUM(quantity)::int AS units,
            SUM(quantity * unit_price)::float AS revenue
     FROM sales WHERE sold_at >= CURRENT_DATE - $1::int
     GROUP BY sold_at ORDER BY sold_at`, [days]);
  res.json(rows);
}));

// Revenue by category.
app.get("/api/sales/by-category", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT p.category, SUM(s.quantity * s.unit_price)::float AS revenue
    FROM sales s JOIN products p ON p.id = s.product_id
    WHERE s.sold_at >= CURRENT_DATE - 30
    GROUP BY p.category ORDER BY revenue DESC`);
  res.json(rows);
}));

// Receive stock: POST /api/products/:id/restock { quantity }
app.post("/api/products/:id/restock", asyncRoute(async (req, res) => {
  const qty = parseInt(req.body?.quantity, 10);
  if (!Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ error: "quantity must be a positive integer" });
  }
  const { rows } = await pool.query(
    "UPDATE products SET stock = stock + $1 WHERE id = $2 RETURNING id, name, stock",
    [qty, req.params.id]);
  if (!rows.length) return res.status(404).json({ error: "product not found" });
  res.json(rows[0]);
}));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});
