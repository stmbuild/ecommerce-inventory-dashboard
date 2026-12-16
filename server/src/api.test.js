// Integration tests against a real PostgreSQL database seeded by db/seed.py.
// Skipped unless DATABASE_URL is set (CI provides one).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
let server, base, pool;

before(async () => {
  if (skip) return;
  const { app } = await import("./app.js");
  ({ pool } = await import("./db.js"));
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (skip) return;
  server.close();
  await pool.end();
});

const get = async (path) => {
  const res = await fetch(base + path);
  return { status: res.status, body: await res.json() };
};
const restock = async (id, quantity) => {
  const res = await fetch(`${base}/products/${id}/restock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity }),
  });
  return { status: res.status, body: await res.json() };
};

test("GET /summary returns headline numbers", { skip }, async () => {
  const { status, body } = await get("/summary");
  assert.equal(status, 200);
  assert.ok(body.products > 0);
  assert.ok(body.revenue_30d > 0);
  assert.ok(body.units_30d > 0);
});

test("GET /products returns restock estimates, most urgent first", { skip }, async () => {
  const { body } = await get("/products");
  assert.ok(body.length > 0);
  for (const p of body) assert.ok(p.restock && typeof p.restock.status === "string");
  const order = ["out of stock", "reorder now", "low", "ok", "no recent sales"];
  const ranks = body.map((p) => order.indexOf(p.restock.status));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test("GET /sales/daily honours the days parameter", { skip }, async () => {
  const { body } = await get("/sales/daily?days=7");
  assert.ok(body.length > 0 && body.length <= 8);
  assert.ok(body.every((d) => d.revenue > 0 && d.units > 0));
});

test("POST /restock adds stock and logs a receipt", { skip }, async () => {
  const { body: products } = await get("/products");
  const p = products[0];
  const { status, body } = await restock(p.id, 25);
  assert.equal(status, 200);
  assert.equal(body.stock, p.stock + 25);
  const { body: receipts } = await get("/receipts?limit=1");
  assert.equal(receipts[0].product_id, p.id);
  assert.equal(receipts[0].quantity, 25);
});

test("POST /restock rejects bad input", { skip }, async () => {
  assert.equal((await restock(1, -5)).status, 400);
  assert.equal((await restock(1, 2.5)).status, 400);
  assert.equal((await restock(1, "abc")).status, 400);
  assert.equal((await restock("abc", 5)).status, 400);
  assert.equal((await restock(999999, 5)).status, 404);
});
