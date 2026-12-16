// Small dependency-free SVG chart (line or bar) with gridlines and hover tooltips.
const W = 560, H = 240;
const PAD = { top: 12, right: 16, bottom: 30, left: 56 };

const compact = (n) => n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
const usd = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const shortDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Pick a "nice" gridline step (1, 2, 2.5 or 5 x 10^n) so ticks land on round values.
function niceStep(v, count = 4) {
  if (v <= 0) return 1;
  const raw = v / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw);
}

export default function SalesChart({ title, data, type }) {
  if (!data.length) {
    return <div className="chart"><h3>{title}</h3><p className="muted">No data</p></div>;
  }
  const step0 = niceStep(Math.max(...data.map((d) => d.value)));
  const max = step0 * Math.ceil(Math.max(...data.map((d) => d.value)) / step0);
  const iw = W - PAD.left - PAD.right, ih = H - PAD.top - PAD.bottom;
  const y = (v) => PAD.top + ih - (v / max) * ih;
  const ticks = Array.from({ length: Math.round(max / step0) + 1 }, (_, i) => i * step0);

  const step = type === "bar" ? iw / data.length : iw / Math.max(data.length - 1, 1);
  const x = (i) => PAD.left + (type === "bar" ? i * step + step / 2 : i * step);
  const labelEvery = type === "bar" ? 1 : Math.ceil(data.length / 6);

  return (
    <div className="chart">
      <h3>{title}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="axis">${compact(t)}</text>
          </g>
        ))}

        {type === "line" ? (
          <>
            <path className="area"
              d={`M${x(0)},${y(0)} ` + data.map((d, i) => `L${x(i)},${y(d.value)}`).join(" ") + ` L${x(data.length - 1)},${y(0)} Z`} />
            <polyline className="line" points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} />
            {data.map((d, i) => (
              <circle key={d.label} cx={x(i)} cy={y(d.value)} r="6" className="hit">
                <title>{`${shortDate(d.label)}: ${usd(d.value)}`}</title>
              </circle>
            ))}
          </>
        ) : (
          data.map((d, i) => {
            const bw = Math.min(step * 0.6, 56);
            return (
              <rect key={d.label} x={x(i) - bw / 2} y={y(d.value)} width={bw} height={y(0) - y(d.value)} rx="3" className="bar">
                <title>{`${d.label}: ${usd(d.value)}`}</title>
              </rect>
            );
          })
        )}

        {data.map((d, i) => i % labelEvery === 0 && (
          <text key={`l-${d.label}`} x={x(i)} y={H - 10} textAnchor="middle" className="axis">
            {type === "line" ? shortDate(d.label) : d.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
