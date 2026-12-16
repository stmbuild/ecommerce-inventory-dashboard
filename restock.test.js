import test from "node:test";
import assert from "node:assert/strict";
import { estimateRestock } from "./restock.js";

const today = new Date("2026-01-01T12:00:00Z");

test("estimates days of stock and dates", () => {
  const r = estimateRestock(100, 10, 30, today);
  assert.equal(r.daysOfStock, 10);
  assert.equal(r.stockoutDate, "2026-01-11");
  assert.equal(r.reorderDate, "2026-01-08");
  assert.equal(r.status, "low");
});

test("flags reorder when at or below reorder point", () => {
  assert.equal(estimateRestock(20, 5, 40, today).status, "reorder now");
});

test("handles products with no recent sales", () => {
  assert.equal(estimateRestock(50, 0, 10, today).status, "no recent sales");
});

test("out of stock", () => {
  assert.equal(estimateRestock(0, 3, 10, today).status, "out of stock");
});
