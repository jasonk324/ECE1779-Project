import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";

export function DeviceList() {
  const navigate = useNavigate();
  const { simulations, simulationsError, stopSimulation } = useData();

  return (
    <section>
      
      {simulationsError && <p className="error">Can't reach the simulator: {simulationsError}</p>}
      {simulations === null && !simulationsError && <p className="muted">Loading simulations…</p>}
      {simulations?.length === 0 && <p className="muted">None yet.</p>}

      {simulations?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Device</th>
                <th>Type</th>
                <th>Initial position</th>
                <th>Status</th>
                <th>Devices up</th>
                <th>Target rate</th>
                <th>Sent</th>
                <th>Failed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {simulations.map((simulation) => (
                <tr key={simulation.id}>
                  <td>
                    {simulation.config.devicename}<br />
                    <code className="muted">
                      {simulation.config.deviceid}{simulation.copies > 1 ? `-1…${simulation.copies}` : ""}
                    </code>
                  </td>
                  <td>{simulation.config.ismobile ? "Mobile" : "Static"}</td>
                  <td>({simulation.config.positionx}, {simulation.config.positiony})</td>
                  <td>
                    <span className={`badge ${simulation.status}`}>{simulation.status}</span>
                    {simulation.lastError && (
                      <div className="muted" title={simulation.lastError}>
                        {simulation.lastError.slice(0, 60)}
                      </div>
                    )}
                  </td>
                  <td>
                    {simulation.registered} / {simulation.copies}
                    {simulation.failedRegistrations ? ` (${simulation.failedRegistrations} failed)` : ""}
                  </td>
                  <td>{simulation.targetRate} msg/s</td>
                  <td>{simulation.sent.toLocaleString()}</td>
                  <td>{simulation.failed.toLocaleString()}</td>
                  <td>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/device/${encodeURIComponent(
                          simulation.copies > 1 ? `${simulation.config.deviceid}-1` : simulation.config.deviceid
                        )}`)}
                        className="rounded border border-blue-500 px-3 py-1 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-500 hover:text-white"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => stopSimulation(simulation.id)}
                        className="rounded border border-red-500 px-3 py-1 text-sm font-semibold text-red-600 transition-colors hover:bg-red-500 hover:text-white"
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
