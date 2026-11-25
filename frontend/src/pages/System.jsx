import { useEffect, useRef, useState } from "react";
import { MetricChart } from "../components/MetricChart";
import { DataRetention } from "../components/DataRetention";

const POLL_MS = 2000;
const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

const fmt = {
  rate: (value) => (value == null ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 })),
  ms: (value) => (value == null ? "—" : `${Math.round(value).toLocaleString()} ms`),
  count: (value) => (value == null ? "—" : compact.format(value)),
  shortId: (id) => (id.length > 22 ? `…${id.slice(-18)}` : id),
};

// Fetches the aggregated system snapshot every 2 s.
function useSystemSnapshot() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/system", { credentials: "include" });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
        if (!cancelled) {
          setData(body);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }
    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return { data, error };
}

function StatTile({ label, value, detail }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}

// Status always pairs color with an icon and a label, never color alone.
function Status({ ok, okLabel = "Healthy", badLabel = "Unavailable" }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
      <span aria-hidden="true" className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: ok ? "#0ca30c" : "#d03b3b" }}>
        {ok ? "✓" : "!"}
      </span>
      {ok ? okLabel : badLabel}
    </span>
  );
}

// Load-share meter: blue fill on a lighter blue track of the same ramp.
function ShareMeter({ percent }) {
  if (percent == null) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full" style={{ backgroundColor: "#cde2fb" }}>
        <div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: "#2a78d6" }} />
      </div>
      <span className="w-9 text-right tabular-nums text-slate-700">{percent}%</span>
    </div>
  );
}

function Card({ title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-5 py-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

const th = "px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
const td = "px-4 py-2 tabular-nums text-slate-700";

export function System({ onNotification }) {
  const { data, error } = useSystemSnapshot();
  const activeAlerts = useRef(new Set());
  const current = data?.current;
  const history = data?.history ?? [];
  const simulator = data?.simulators?.[0];

  useEffect(() => {
    const alerts = new Set();
    if (error) {
      alerts.add("System metrics are unavailable.");
    } else if (data) {
      if (data.ingesters?.length === 0) alerts.add("No ingestion workers are reporting.");
      if (data.database?.healthy === false) alerts.add("PostgreSQL is unreachable from the Manager.");
    }

    for (const message of alerts) {
      if (activeAlerts.current.has(message)) continue;
      console.log("System alert:", message);
      onNotification?.(message);
    }
    activeAlerts.current = alerts;
  }, [data, error, onNotification]);

  return (
    <main className="mx-auto w-full max-w-screen-2xl space-y-6 p-4 md:p-6">
      <header className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">System Monitor</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live health of the ingestion pipeline: devices → MQTT broker → ingesters → PostgreSQL. Updates every 2 seconds.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          {error ? <span className="text-red-700">Can&apos;t reach the API: {error}</span>
            : data ? `Last update ${new Date(data.generatedAt).toLocaleTimeString()}` : "Loading…"}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6" aria-label="Key metrics">
        <StatTile label="Throughput" value={`${fmt.rate(current?.readingsPerSec)}`} detail="readings stored / s" />
        <StatTile label="Messages" value={fmt.rate(current?.messagesPerSec)} detail="MQTT messages / s" />
        <StatTile label="Ingesters" value={current?.ingesters ?? "—"} detail="live replicas" />
        <StatTile label="Latency p95" value={fmt.ms(current?.latencyP95Ms)} detail={`device → database · avg ${fmt.ms(current?.latencyAvgMs)}`} />
        <StatTile label="Errors" value={fmt.rate(current?.errorsPerSec)} detail={`per second · retries ${fmt.rate(current?.retriesPerSec)}/s`} />
        <StatTile label="Stored readings" value={fmt.count(data?.database?.readings)} detail={`${data?.database?.devices ?? "—"} devices`} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <MetricChart title="Throughput" subtitle="Readings stored per second (all ingesters)" history={history}
          series={[{ key: "readingsPerSec", label: "Readings/s" }]} />
        <MetricChart title="Ingester replicas" subtitle="Live ingester pods (autoscaled by Kubernetes)" history={history}
          series={[{ key: "ingesters", label: "Replicas" }]} integer />
        <MetricChart title="End-to-end latency" subtitle="Device timestamp → committed in PostgreSQL" history={history}
          series={[{ key: "latencyAvgMs", label: "Average" }, { key: "latencyP95Ms", label: "p95" }]} unit=" ms" />
        <MetricChart title="API requests" subtitle="HTTP requests per second handled by the manager" history={history}
          series={[{ key: "apiRequestsPerSec", label: "Requests/s" }]} />
      </section>

      <Card title="Ingesters" subtitle="Each MQTT message goes to exactly one ingester (shared subscription). Load share shows how evenly the broker spreads the work.">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead><tr>
              <th className={th}>Replica</th><th className={th}>Status</th><th className={th}>Messages/s</th>
              <th className={th}>Readings/s</th><th className={th}>Load share</th><th className={th}>Latency p95</th>
              <th className={th}>CPU</th><th className={th}>Memory</th><th className={th}>Total readings</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.ingesters ?? []).map((item) => (
                <tr key={item.id}>
                  <td className={`${td} font-mono text-xs`} title={item.id}>{fmt.shortId(item.id)}</td>
                  <td className={td}><Status ok okLabel="Live" /></td>
                  <td className={td}>{fmt.rate(item.messagesPerSec)}</td>
                  <td className={td}>{fmt.rate(item.readingsPerSec)}</td>
                  <td className={td}><ShareMeter percent={item.sharePercent} /></td>
                  <td className={td}>{fmt.ms(item.latency?.p95Ms)}</td>
                  <td className={td}>{item.cpuMillicores}m</td>
                  <td className={td}>{item.memoryMB} MB</td>
                  <td className={td}>{fmt.count(item.totals?.readings)}</td>
                </tr>
              ))}
              {data && !data.ingesters?.length && (
                <tr><td colSpan={9} className="px-4 py-6 text-center text-sm text-slate-500">No ingesters reporting.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="API (manager)" subtitle="Rate, errors and duration of HTTP requests">
          <ul className="divide-y divide-slate-100 text-sm">
            {(data?.managers ?? []).map((item) => (
              <li key={item.id} className="space-y-1 px-5 py-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-slate-600" title={item.id}>{fmt.shortId(item.id)}</span>
                  <Status ok okLabel="Live" />
                </div>
                <p className="text-slate-700">{fmt.rate(item.requestsPerSec)} req/s · p95 {fmt.ms(item.latency?.p95Ms)} · {fmt.rate(item.errorsPerSec)} errors/s</p>
                <p className="text-xs text-slate-500">{item.websocketClients} live dashboards · CPU {item.cpuMillicores}m · {item.memoryMB} MB</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Simulator" subtitle="Load being generated by simulated devices">
          {simulator ? (
            <dl className="grid grid-cols-2 gap-4 p-5 text-sm">
              <div><dt className="text-xs text-slate-500">Active simulations</dt><dd className="font-semibold text-slate-900">{simulator.activeSimulations}</dd></div>
              <div><dt className="text-xs text-slate-500">Devices</dt><dd className="font-semibold text-slate-900">{fmt.count(simulator.devices)}</dd></div>
              <div><dt className="text-xs text-slate-500">Target</dt><dd className="font-semibold text-slate-900">{fmt.rate(simulator.targetReadingsPerSec)} readings/s</dd></div>
              <div><dt className="text-xs text-slate-500">Sent / failed</dt><dd className="font-semibold text-slate-900">{fmt.rate(simulator.sentPerSec)} / {fmt.rate(simulator.failedPerSec)} per s</dd></div>
            </dl>
          ) : <p className="p-5 text-sm text-slate-500">Simulator not reporting.</p>}
        </Card>

        <Card title="PostgreSQL" subtitle="Persistent store on a PersistentVolumeClaim">
          {data?.database ? (
            <dl className="grid grid-cols-2 gap-4 p-5 text-sm">
              <div className="col-span-2"><Status ok={data.database.healthy} /></div>
              <div><dt className="text-xs text-slate-500">Readings</dt><dd className="font-semibold text-slate-900">{fmt.count(data.database.readings)}</dd></div>
              <div><dt className="text-xs text-slate-500">Database size</dt><dd className="font-semibold text-slate-900">{data.database.sizeMB ?? "—"} MB</dd></div>
              <div><dt className="text-xs text-slate-500">Connections</dt><dd className="font-semibold text-slate-900">{data.database.connections ?? "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">Devices</dt><dd className="font-semibold text-slate-900">{data.database.devices ?? "—"}</dd></div>
            </dl>
          ) : <p className="p-5 text-sm text-slate-500">Loading…</p>}
        </Card>
      </div>
      <DataRetention />
    </main>
  );
}
