import test from "node:test";
import assert from "node:assert/strict";
import { estimateRestock } from "./restock.js";

const today = new Date(2026, 0, 1, 12); // Jan 1 2026, local noon

test("estimates days of stock and dates", () => {
  const r = estimateRestock(100, 10, 30, today);
  assert.equal(r.daysOfStock, 10);
  assert.equal(r.stockoutDate, "2026-01-11");
  assert.equal(r.reorderDate, "2026-01-08");
  assert.equal(r.status, "low");
});

test("plenty of stock is ok", () => {
  const r = estimateRestock(600, 10, 50, today);
  assert.equal(r.status, "ok");
  assert.equal(r.daysOfStock, 60);
});

test("flags reorder when at or below reorder point", () => {
  const r = estimateRestock(20, 5, 40, today);
  assert.equal(r.status, "reorder now");
  assert.equal(r.reorderDate, "2026-01-01"); // already past the reorder point
});

test("handles products with no recent sales", () => {
  const r = estimateRestock(50, 0, 10, today);
  assert.equal(r.status, "no recent sales");
  assert.equal(r.daysOfStock, null);
});

test("out of stock wins even with no recent sales", () => {
  assert.equal(estimateRestock(0, 3, 10, today).status, "out of stock");
  assert.equal(estimateRestock(0, 0, 10, today).status, "out of stock");
});
