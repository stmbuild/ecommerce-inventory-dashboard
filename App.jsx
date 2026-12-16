import { useEffect, useMemo, useState, useCallback } from "react";
import { fetchSummary, fetchProducts, fetchDaily, fetchCategories, receiveStock } from "./api.js";
import SalesChart from "./SalesChart.jsx";

const money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const ALERTS = ["reorder now", "low", "out of stock"];

function Card({ label, value, warn }) {
  return (
    <div className={`card${warn ? " warn" : ""}`}>
      <div className="card-label">{label}</div>
      <div className="card-value">{value}</div>
    </div>
  );
}

export default function App() {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [daily, setDaily] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, p, d, c] = await Promise.all([fetchSummary(), fetchProducts(), fetchDaily(60), fetchCategories()]);
      setSummary(s); setProducts(p); setDaily(d); setCategories(c); setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => products.filter((p) =>
    (!filter || `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(filter.toLowerCase())) &&
    (!onlyAlerts || ALERTS.includes(p.restock.status))
  ), [products, filter, onlyAlerts]);

  async function handleReceive(p) {
    const input = window.prompt(`Units received for ${p.name}:`, "100");
    if (!input) return;
    try { await receiveStock(p.id, Number(input)); load(); }
    catch (e) { setError(e.message); }
  }

  return (
    <main>
      <h1>Wholesale Inventory Dashboard</h1>
      {error && <div className="error">{error}</div>}

      {summary && (
        <section className="cards">
          <Card label="Products" value={summary.products} />
          <Card label="Inventory value (cost)" value={money(summary.inventory_value)} />
          <Card label="Revenue, last 30 days" value={money(summary.revenue_30d)} />
          <Card label="Units sold, last 30 days" value={summary.units_30d.toLocaleString()} />
          <Card label="Need reorder" value={summary.needs_reorder} warn={summary.needs_reorder > 0} />
        </section>
      )}

      <section className="charts">
        <SalesChart title="Daily revenue (60 days)" data={daily.map((d) => ({ label: d.date, value: d.revenue }))} type="line" />
        <SalesChart title="Revenue by category (30 days)" data={categories.map((c) => ({ label: c.category, value: c.revenue }))} type="bar" />
      </section>

      <section>
        <div className="toolbar">
          <h2>Inventory and restock estimates</h2>
          <input placeholder="Search name, SKU, category" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <label><input type="checkbox" checked={onlyAlerts} onChange={(e) => setOnlyAlerts(e.target.checked)} /> Alerts only</label>
        </div>
        <table>
          <thead>
            <tr>
              <th>SKU</th><th>Product</th><th>Category</th><th>Stock</th><th>Sold / day</th>
              <th>Days left</th><th>Est. stock-out</th><th>Reorder by</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.sku}</td><td>{p.name}</td><td>{p.category}</td>
                <td>{p.stock}</td><td>{p.daily_avg}</td>
                <td>{p.restock.daysOfStock ?? "-"}</td>
                <td>{p.restock.stockoutDate ?? "-"}</td>
                <td>{p.restock.reorderDate ?? "-"}</td>
                <td><span className={`badge ${p.restock.status.replace(/\s/g, "-")}`}>{p.restock.status}</span></td>
                <td><button onClick={() => handleReceive(p)}>Receive stock</button></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="10">No products match.</td></tr>}
          </tbody>
        </table>
      </section>
    </main>
  );
}
