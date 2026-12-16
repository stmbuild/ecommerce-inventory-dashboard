// Most urgent first; used to sort the inventory table.
export const STATUS_ORDER = ["out of stock", "reorder now", "low", "ok", "no recent sales"];

// Products with less than this many days of stock left are flagged "low".
export const LOW_STOCK_DAYS = 14;

const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function addDays(today, n) {
  const d = new Date(today);
  d.setDate(d.getDate() + Math.floor(n));
  return isoDate(d);
}

/**
 * Estimate when a product runs out of stock and when to reorder.
 * @param {number} stock        units on hand
 * @param {number} dailyAvg     average units sold per day (recent window)
 * @param {number} reorderPoint stock level at which a reorder should be placed
 * @param {Date}   [today]
 */
export function estimateRestock(stock, dailyAvg, reorderPoint, today = new Date()) {
  if (stock <= 0) {
    return { daysOfStock: 0, stockoutDate: isoDate(today), reorderDate: isoDate(today), status: "out of stock" };
  }
  if (!(dailyAvg > 0)) {
    return { daysOfStock: null, stockoutDate: null, reorderDate: null, status: "no recent sales" };
  }
  const daysOfStock = stock / dailyAvg;
  const daysToReorder = Math.max(0, (stock - reorderPoint) / dailyAvg);
  let status = "ok";
  if (stock <= reorderPoint) status = "reorder now";
  else if (daysOfStock <= LOW_STOCK_DAYS) status = "low";
  return {
    daysOfStock: Math.round(daysOfStock * 10) / 10,
    stockoutDate: addDays(today, daysOfStock),
    reorderDate: addDays(today, daysToReorder),
    status,
  };
}
