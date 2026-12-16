import { useEffect, useMemo, useState, useCallback } from "react";
import { fetchSummary, fetchProducts, fetchDaily, fetchCategories, fetchReceipts, receiveStock } from "./api.js";
import SalesChart from "./SalesChart.jsx";

const money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const ALERTS = ["out of stock", "reorder now", "low"];

function Card({ label, value, warn }) {
  return (
    <div className={`card${warn ? " warn" : ""}`}>
      <div className="card-label">{label}</div>
      <div className="card-value">{value}</div>
    </div>
  );
}

// Inline "receive stock" form shown in a table row.
function ReceiveForm({ product, onDone, onCancel }) {
  const [qty, setQty] = useState("100");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await receiveStock(product.id, Number(qty));
      onDone();
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  }

  return (
    <form className="receive" onSubmit={submit}>
      <input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)}
        aria-label={`Units received for ${product.name}`} autoFocus />
      <button type="submit" disabled={busy}>Save</button>
      <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      {err && <span className="inline-error">{err}</span>}
    </form>
  );
}

export default function App() {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [daily, setDaily] = useState([]);
  const [categories, setCategories] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [receivingId, setReceivingId] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, p, d, c, r] = await Promise.all([
        fetchSummary(), fetchProducts(), fetchDaily(60), fetchCategories(), fetchReceipts(5),
      ]);
      setSummary(s); setProducts(p); setDaily(d); setCategories(c); setReceipts(r);
      setError(""); setUpdatedAt(new Date());
    } catch (e) {
      setError(`Could not load data: ${e.message}. Is the API running on port 4000?`);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => products.filter((p) =>
    (!filter || `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(filter.toLowerCase())) &&
    (!onlyAlerts || ALERTS.includes(p.restock.status))
  ), [products, filter, onlyAlerts]);

  return (
    <main>
      <header className="page-header">
        <div>
          <h1>Wholesale Inventory Dashboard</h1>
          {updatedAt && <div className="muted">Updated {updatedAt.toLocaleTimeString()}</div>}
        </div>
        <button onClick={load}>Refresh</button>
      </header>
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
        <SalesChart title="Daily revenue (60 days)" type="line"
          data={daily.map((d) => ({ label: d.date, value: d.revenue }))} />
        <SalesChart title="Revenue by category (30 days)" type="bar"
          data={categories.map((c) => ({ label: c.category, value: c.revenue }))} />
      </section>

      <section>
        <div className="toolbar">
          <h2>Inventory and restock estimates</h2>
          <input placeholder="Search name, SKU, category" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <label><input type="checkbox" checked={onlyAlerts} onChange={(e) => setOnlyAlerts(e.target.checked)} /> Alerts only</label>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th><th>Product</th><th>Category</th><th className="num">Stock</th>
                <th className="num">Sold / day</th><th className="num">Days left</th>
                <th>Est. stock-out</th><th>Reorder by</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="mono">{p.sku}</td><td>{p.name}</td><td>{p.category}</td>
                  <td className="num">{p.stock}</td><td className="num">{p.daily_avg}</td>
                  <td className="num">{p.restock.daysOfStock ?? "-"}</td>
                  <td>{p.restock.stockoutDate ?? "-"}</td>
                  <td>{p.restock.reorderDate ?? "-"}</td>
                  <td><span className={`badge ${p.restock.status.replace(/\s/g, "-")}`}>{p.restock.status}</span></td>
                  <td>
                    {receivingId === p.id
                      ? <ReceiveForm product={p} onCancel={() => setReceivingId(null)}
                          onDone={() => { setReceivingId(null); load(); }} />
                      : <button onClick={() => setReceivingId(p.id)}>Receive stock</button>}
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="10" className="muted">No products match.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {receipts.length > 0 && (
        <section className="receipts">
          <h2>Recently received</h2>
          <ul>
            {receipts.map((r) => (
              <li key={r.id}>
                <span className="mono">{r.sku}</span> {r.name}: +{r.quantity} units
                <span className="muted"> · {new Date(r.received_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
