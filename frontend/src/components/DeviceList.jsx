import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";

export function DeviceList() {
  const navigate = useNavigate();
  const { simulations, simulationsError, stopSimulation } = useData();

  return (
    <section>
      <h2>Running simulations</h2>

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
                  <td className="actions">
                    <button
                      type="button"
                      onClick={() => navigate(`/Device/${encodeURIComponent(
                        simulation.copies > 1
                          ? `${simulation.config.deviceid}-1`
                          : simulation.config.deviceid
                      )}`)}
                    >
                      View
                    </button>
                    <button type="button" onClick={() => stopSimulation(simulation.id)}>
                      Stop
                    </button>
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
