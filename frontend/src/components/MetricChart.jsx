import { useMemo, useRef, useState } from "react";

// Categorical slots (validated for color-vision deficiency on a white surface).
export const SERIES_COLORS = ["#2a78d6", "#eb6834"];

const WIDTH = 560;
const HEIGHT = 200;
const PAD = { left: 48, right: 14, top: 12, bottom: 26 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;

function niceMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * exponent >= value) ?? 10;
  return step * exponent;
}

function formatTick(value) {
  if (value >= 1000) return `${Number((value / 1000).toFixed(1))}k`;
  return String(Number(value.toFixed(value < 10 ? 1 : 0)));
}

/**
 * Live time-series line chart. `series` is [{ key, label }] read from each history point;
 * one series needs no legend (the title names it), two get a legend.
 */
export function MetricChart({ title, subtitle, history, series, unit = "", integer = false }) {
  const svgRef = useRef(null);
  const [hover, setHover] = useState(null);

  const points = useMemo(() => history.map((point) => ({ ...point, t: new Date(point.time).getTime() })), [history]);
  const values = points.flatMap((point) => series.map((item) => point[item.key])).filter((value) => value != null);
  const dataMax = Math.max(...values, 0);
  // Whole-number series (e.g. pod counts) get an even max so the midline tick is a whole number.
  const yMax = integer ? Math.max(2, Math.ceil(dataMax / 2) * 2) : niceMax(dataMax);
  const tMin = points[0]?.t ?? 0;
  const tMax = points.at(-1)?.t ?? 1;
  const x = (t) => (tMax === tMin ? PAD.left + PLOT_W : PAD.left + ((t - tMin) / (tMax - tMin)) * PLOT_W);
  const y = (value) => PAD.top + PLOT_H - (value / yMax) * PLOT_H;
  const latest = points.at(-1);

  function lineFor(key) {
    // Break the line where a value is missing instead of drawing through a gap.
    const segments = [];
    let current = [];
    for (const point of points) {
      if (point[key] == null) {
        if (current.length) segments.push(current);
        current = [];
      } else current.push(`${x(point.t).toFixed(1)},${y(point[key]).toFixed(1)}`);
    }
    if (current.length) segments.push(current);
    return segments;
  }

  function onPointerMove(event) {
    if (!points.length || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * WIDTH;
    let nearest = 0;
    for (let index = 1; index < points.length; index += 1) {
      if (Math.abs(x(points[index].t) - svgX) < Math.abs(x(points[nearest].t) - svgX)) nearest = index;
    }
    setHover({ index: nearest, leftPercent: (x(points[nearest].t) / WIDTH) * 100 });
  }

  const hovered = hover ? points[hover.index] : null;
  const format = (value) => (value == null ? "—" : `${integer ? Math.round(value) : Number(value.toFixed(1)).toLocaleString()}${unit}`);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {series.length > 1 && (
          <div className="flex gap-3 text-xs text-slate-600" aria-label="Legend">
            {series.map((item, index) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded" style={{ backgroundColor: SERIES_COLORS[index] }} />
                {item.label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full touch-none"
          role="img"
          aria-label={`${title}: latest ${series.map((item) => `${item.label} ${format(latest?.[item.key])}`).join(", ")}`}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
        >
          {[0, 0.5, 1].map((fraction) => {
            const value = yMax * fraction;
            return (
              <g key={fraction}>
                <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(value)} y2={y(value)} stroke="#e2e8f0" strokeDasharray={fraction ? "3 4" : undefined} />
                <text x={PAD.left - 8} y={y(value) + 4} textAnchor="end" fontSize="11" fill="#64748b">{formatTick(value)}</text>
              </g>
            );
          })}
          {series.map((item, index) => lineFor(item.key).map((segment, segmentIndex) => (
            <polyline
              key={`${item.key}-${segmentIndex}`}
              points={segment.join(" ")}
              fill="none"
              stroke={SERIES_COLORS[index]}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )))}
          {/* Latest point marker, ringed with the surface color so it reads over the line. */}
          {latest && series.map((item, index) => latest[item.key] != null && (
            <circle key={item.key} cx={x(latest.t)} cy={y(latest[item.key])} r="4" fill={SERIES_COLORS[index]} stroke="#ffffff" strokeWidth="2" />
          ))}
          {hovered && (
            <g pointerEvents="none">
              <line x1={x(hovered.t)} x2={x(hovered.t)} y1={PAD.top} y2={PAD.top + PLOT_H} stroke="#94a3b8" strokeWidth="1" />
              {series.map((item, index) => hovered[item.key] != null && (
                <circle key={item.key} cx={x(hovered.t)} cy={y(hovered[item.key])} r="4.5" fill={SERIES_COLORS[index]} stroke="#ffffff" strokeWidth="2" />
              ))}
            </g>
          )}
          <text x={PAD.left} y={HEIGHT - 6} fontSize="11" fill="#64748b">
            {points.length ? new Date(tMin).toLocaleTimeString() : ""}
          </text>
          <text x={WIDTH - PAD.right} y={HEIGHT - 6} textAnchor="end" fontSize="11" fill="#64748b">now</text>
        </svg>

        {hovered && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-36 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md"
            style={{ left: `${Math.min(Math.max(hover.leftPercent, 14), 86)}%` }}
          >
            <div className="mb-1 font-medium text-slate-500">{new Date(hovered.t).toLocaleTimeString()}</div>
            {series.map((item, index) => (
              <div key={item.key} className="flex items-center justify-between gap-3 text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SERIES_COLORS[index] }} />
                  {item.label}
                </span>
                <span className="font-semibold text-slate-900">{format(hovered[item.key])}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
