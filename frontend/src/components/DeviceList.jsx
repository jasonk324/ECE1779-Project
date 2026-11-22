import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";

// Status pairs a color with an icon and a label, never color alone.
const STATUS = {
  running: { label: "Running", icon: "✓", color: "#0ca30c" },
  starting: { label: "Starting", icon: "…", color: "#c98500" },
  failed: { label: "Failed", icon: "!", color: "#d03b3b" },
  stopped: { label: "Stopped", icon: "■", color: "#64748b" },
};

function StatusBadge({ status }) {
  const style = STATUS[status] || STATUS.stopped;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
      <span
        aria-hidden="true"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: style.color }}
      >
        {style.icon}
      </span>
      {style.label}
    </span>
  );
}

const th = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
const td = "px-4 py-3 align-top text-sm tabular-nums text-slate-700";

export function DeviceList() {
  const navigate = useNavigate();
  const { simulations, simulationsError, stopSimulation } = useData();
  const running = simulations?.filter((simulation) => simulation.status !== "stopped").length ?? 0;

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-col justify-between gap-2 border-b border-gray-200 px-6 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Running simulations</h2>
          <p className="mt-1 text-sm text-gray-500">Simulated devices currently publishing readings. Stop a simulation to end its devices.</p>
        </div>
        {simulations && (
          <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            {running} running
          </span>
        )}
      </div>

      {simulationsError && (
        <p className="m-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">Can&apos;t reach the simulator: {simulationsError}</p>
      )}
      {simulations === null && !simulationsError && <p className="px-6 py-8 text-sm text-slate-500">Loading simulations…</p>}
      {simulations?.length === 0 && (
        <p className="px-6 py-8 text-center text-sm text-slate-500">No simulations running. Configure a device above and click Start Simulation.</p>
      )}

      {simulations?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50">
              <tr>
                <th className={th}>Device</th>
                <th className={th}>Status</th>
                <th className={th}>Type</th>
                <th className={th}>Devices up</th>
                <th className={th}>Target</th>
                <th className={th}>Sent</th>
                <th className={th}>Failed</th>
                <th className={th}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {simulations.map((simulation) => (
                <tr key={simulation.id} className="hover:bg-slate-50">
                  <td className={td}>
                    <div className="font-medium text-slate-900">{simulation.config.devicename}</div>
                    <code className="text-xs text-slate-500">
                      {simulation.config.deviceid}{simulation.copies > 1 ? `-1…${simulation.copies}` : ""}
                    </code>
                  </td>
                  <td className={td}>
                    <StatusBadge status={simulation.status} />
                    {simulation.lastError && (
                      <div className="mt-1 max-w-56 truncate text-xs text-slate-500" title={simulation.lastError}>
                        {simulation.lastError}
                      </div>
                    )}
                  </td>
                  <td className={td}>
                    {simulation.config.ismobile ? "Mobile" : "Static"}
                    <div className="text-xs text-slate-500">start ({simulation.config.positionx}, {simulation.config.positiony})</div>
                  </td>
                  <td className={td}>
                    {simulation.registered.toLocaleString()} / {simulation.copies.toLocaleString()}
                    {simulation.failedRegistrations > 0 && (
                      <div className="text-xs text-red-700">{simulation.failedRegistrations} failed</div>
                    )}
                  </td>
                  <td className={td}>{simulation.targetRate.toLocaleString()} readings/s</td>
                  <td className={td}>{simulation.sent.toLocaleString()}</td>
                  <td className={td}>{simulation.failed.toLocaleString()}</td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/device/${encodeURIComponent(
                          simulation.copies > 1 ? `${simulation.config.deviceid}-1` : simulation.config.deviceid
                        )}`)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => stopSimulation(simulation.id)}
                        className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50"
                      >
                        Stop
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
