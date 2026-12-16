/**
 * Estimate when a product runs out of stock and when to reorder.
 * @param {number} stock       units on hand
 * @param {number} dailyAvg    average units sold per day (recent window)
 * @param {number} reorderPoint stock level at which a reorder should be placed
 * @param {Date}   [today]
 */
export function estimateRestock(stock, dailyAvg, reorderPoint, today = new Date()) {
  if (!(dailyAvg > 0)) {
    return { daysOfStock: null, stockoutDate: null, reorderDate: null, status: "no recent sales" };
  }
  const addDays = (n) => {
    const d = new Date(today);
    d.setDate(d.getDate() + Math.floor(n));
    return d.toISOString().slice(0, 10);
  };
  const daysOfStock = stock / dailyAvg;
  const daysToReorder = Math.max(0, (stock - reorderPoint) / dailyAvg);
  let status = "ok";
  if (stock <= 0) status = "out of stock";
  else if (stock <= reorderPoint) status = "reorder now";
  else if (daysOfStock <= 14) status = "low";
  return {
    daysOfStock: Math.round(daysOfStock * 10) / 10,
    stockoutDate: addDays(daysOfStock),
    reorderDate: addDays(daysToReorder),
    status,
  };
}
