async function get(path) {
  const res = await fetch(`/api${path}`);
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
  return res.json();
}

export const fetchSummary = () => get("/summary");
export const fetchProducts = () => get("/products");
export const fetchDaily = (days = 60) => get(`/sales/daily?days=${days}`);
export const fetchCategories = () => get("/sales/by-category");
export const fetchReceipts = (limit = 5) => get(`/receipts?limit=${limit}`);

export async function receiveStock(id, quantity) {
  const res = await fetch(`/api/products/${id}/restock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `restock failed (${res.status})`);
  return body;
}
