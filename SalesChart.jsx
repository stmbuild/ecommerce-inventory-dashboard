// Small dependency-free SVG chart (line or bar).
export default function SalesChart({ title, data, type }) {
  const W = 520, H = 220, P = 36;
  if (!data.length) return <div className="chart"><h3>{title}</h3><p>No data</p></div>;
  const max = Math.max(...data.map((d) => d.value)) || 1;
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(data.length - (type === "bar" ? 0 : 1), 1);
  const y = (v) => H - P - (v / max) * (H - 2 * P);

  return (
    <div className="chart">
      <h3>{title}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <line x1={P} y1={H - P} x2={W - P} y2={H - P} stroke="#999" />
        <line x1={P} y1={P} x2={P} y2={H - P} stroke="#999" />
        <text x={4} y={P + 4} fontSize="10">{Math.round(max).toLocaleString()}</text>
        {type === "line" ? (
          <polyline fill="none" stroke="#2563eb" strokeWidth="2"
            points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} />
        ) : (
          data.map((d, i) => {
            const bw = (W - 2 * P) / data.length - 8;
            return (
              <g key={d.label}>
                <rect x={x(i) + 4} y={y(d.value)} width={bw} height={H - P - y(d.value)} fill="#2563eb" />
                <text x={x(i) + 4 + bw / 2} y={H - P + 14} fontSize="10" textAnchor="middle">{d.label}</text>
              </g>
            );
          })
        )}
        {type === "line" && (
          <>
            <text x={P} y={H - 8} fontSize="10">{data[0].label}</text>
            <text x={W - P} y={H - 8} fontSize="10" textAnchor="end">{data[data.length - 1].label}</text>
          </>
        )}
      </svg>
    </div>
  );
}
