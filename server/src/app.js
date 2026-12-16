import express from "express";
import cors from "cors";
import { pool } from "./db.js";
import { estimateRestock, STATUS_ORDER } from "./restock.js";

export const app = express();
app.use(cors());
app.use(express.json());

const asyncRoute = (fn) => (req, res, next) => fn(req, res).catch(next);
const MAX_RECEIPT = 100000;

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Products with stock, 30-day sales velocity and restock estimate,
// most urgent first.
app.get("/api/products", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT p.id, p.sku, p.name, p.category, p.unit_price::float AS unit_price,
           p.stock, p.reorder_point,
           COALESCE(SUM(s.quantity), 0)::float / 30 AS daily_avg
    FROM products p
    LEFT JOIN sales s ON s.product_id = p.id AND s.sold_at >= CURRENT_DATE - 30
    GROUP BY p.id`);
  const products = rows.map((r) => ({
    ...r,
    daily_avg: Math.round(r.daily_avg * 100) / 100,
    restock: estimateRestock(r.stock, r.daily_avg, r.reorder_point),
  }));
  products.sort((a, b) =>
    STATUS_ORDER.indexOf(a.restock.status) - STATUS_ORDER.indexOf(b.restock.status) ||
    (a.restock.daysOfStock ?? Infinity) - (b.restock.daysOfStock ?? Infinity) ||
    a.name.localeCompare(b.name));
  res.json(products);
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

// Daily units and revenue for the last N days (default 60, max 365).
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

// Revenue by category over the last 30 days.
app.get("/api/sales/by-category", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT p.category, SUM(s.quantity * s.unit_price)::float AS revenue
    FROM sales s JOIN products p ON p.id = s.product_id
    WHERE s.sold_at >= CURRENT_DATE - 30
    GROUP BY p.category ORDER BY revenue DESC`);
  res.json(rows);
}));

// Most recent stock receipts.
app.get("/api/receipts", asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const { rows } = await pool.query(
    `SELECT r.id, r.quantity, r.received_at, p.id AS product_id, p.sku, p.name
     FROM stock_receipts r JOIN products p ON p.id = r.product_id
     ORDER BY r.received_at DESC, r.id DESC LIMIT $1`, [limit]);
  res.json(rows);
}));

// Receive stock: POST /api/products/:id/restock { quantity }
// Updates stock and logs the receipt in one transaction.
app.post("/api/products/:id/restock", asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const qty = Number(req.body?.quantity);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "invalid product id" });
  }
  if (!Number.isInteger(qty) || qty <= 0 || qty > MAX_RECEIPT) {
    return res.status(400).json({ error: `quantity must be a whole number from 1 to ${MAX_RECEIPT}` });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "UPDATE products SET stock = stock + $1 WHERE id = $2 RETURNING id, sku, name, stock",
      [qty, id]);
    if (!rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "product not found" });
    }
    await client.query(
      "INSERT INTO stock_receipts (product_id, quantity) VALUES ($1, $2)", [id, qty]);
    await client.query("COMMIT");
    res.json(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}));

app.use((_req, res) => res.status(404).json({ error: "not found" }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});
