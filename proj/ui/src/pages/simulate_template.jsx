
const sensorTypes = [
  ["r", "Real number"],
  ["i", "Integer"],
  ["b", "True / false"],
  ["s", "Text"],
  ["2d", "2D position"],
  ["na", "Not available"],
];

export function Simulate_Template({
  form, setField, setSensor, addSensor, removeSensor, start, submitting, formError, download,
  simulations, error, stop, openDevice,
}) {
  return (
    <main className="page">
      <h1>Simulate a device</h1>
      <p className="muted">
        Configure a virtual device. The simulator registers it with the API and starts publishing telemetry.
      </p>

      <form className="form" onSubmit={start}>
        <fieldset>
          <legend>Device</legend>

          <label>
            Device ID
            <input
              value={form.deviceid}
              onChange={(e) => setField("deviceid", e.target.value)}
              required
            />
          </label>

          <label>
            Name
            <input
              value={form.devicename}
              onChange={(e) => setField("devicename", e.target.value)}
              required
            />
          </label>

          <label>
            Device type
            <select
              value={form.ismobile ? "mobile" : "static"}
              onChange={(e) => setField("ismobile", e.target.value === "mobile")}
            >
              <option value="static">Static device</option>
              <option value="mobile">Mobile device</option>
            </select>
          </label>

          <p className="muted">
            {form.ismobile
              ? "This device can be moved around the simulation grid."
              : "This device has a fixed position and cannot be moved."}
          </p>

          <div className="sensor-row">
            <label>
              Initial X position
              <input
                type="number"
                min="0"
                step="1"
                value={form.positionx}
                onChange={(e) => setField("positionx", e.target.value)}
                required
              />
            </label>

            <label>
              Initial Y position
              <input
                type="number"
                min="0"
                step="1"
                value={form.positiony}
                onChange={(e) => setField("positiony", e.target.value)}
                required
              />
            </label>
          </div>

          <label>
            Update interval (s)
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={form.updateintervalseconds}
              onChange={(e) => setField("updateintervalseconds", e.target.value)}
              required
            />
          </label>

          <label>
            Copies
            <input
              type="number"
              min="1"
              max="2000"
              step="1"
              value={form.copies}
              onChange={(e) => setField("copies", e.target.value)}
              required
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>Sensors</legend>

          {form.sensors.map((sensor, index) => (
            <div className="sensor-row" key={index}>
              <input
                placeholder="Name"
                value={sensor.sensorname}
                onChange={(e) => setSensor(index, "sensorname", e.target.value)}
                required
              />

              <select
                value={sensor.unit}
                onChange={(e) => setSensor(index, "unit", e.target.value)}
              >
                {sensorTypes.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>

              <input
                placeholder="Unit (optional)"
                value={sensor.unitname}
                onChange={(e) => setSensor(index, "unitname", e.target.value)}
              />

              <button
                type="button"
                onClick={() => removeSensor(index)}
                disabled={form.sensors.length === 1}
              >
                Remove
              </button>
            </div>
          ))}

          <button type="button" onClick={addSensor}>Add sensor</button>
        </fieldset>

        <fieldset>
          <legend>Account</legend>

          <label>
            Username
            <input
              value={form.username}
              onChange={(e) => setField("username", e.target.value)}
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(e) => setField("password", e.target.value)}
              required
            />
          </label>
        </fieldset>

        {formError && <p className="error">{formError}</p>}

        <div className="actions">
          <button type="submit" className="primary" disabled={submitting}>
            {submitting ? "Starting…" : "Start simulation"}
          </button>
          <button type="button" onClick={download}>Download config.json</button>
        </div>
      </form>

      <h2>Running simulations</h2>

      {error && <p className="error">Can't reach the simulator: {error}</p>}
      {simulations?.length === 0 && <p className="muted">None yet.</p>}

      {simulations?.length > 0 && (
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
            {simulations.map((sim) => (
              <tr key={sim.id}>
                <td>
                  {sim.config.devicename}<br />
                  <code className="muted">
                    {sim.config.deviceid}{sim.copies > 1 ? `-1…${sim.copies}` : ""}
                  </code>
                </td>
                <td>{sim.config.ismobile ? "Mobile" : "Static"}</td>
                <td>({sim.config.positionx}, {sim.config.positiony})</td>
                <td>
                  <span className={`badge ${sim.status}`}>{sim.status}</span>
                  {sim.lastError && (
                    <div className="muted" title={sim.lastError}>
                      {sim.lastError.slice(0, 60)}
                    </div>
                  )}
                </td>
                <td>
                  {sim.registered} / {sim.copies}
                  {sim.failedRegistrations ? ` (${sim.failedRegistrations} failed)` : ""}
                </td>
                <td>{sim.targetRate} msg/s</td>
                <td>{sim.sent.toLocaleString()}</td>
                <td>{sim.failed.toLocaleString()}</td>
                <td className="actions">
                  <button
                    type="button"
                    onClick={() => openDevice?.(
                      sim.copies > 1 ? `${sim.config.deviceid}-1` : sim.config.deviceid
                    )}
                  >
                    View
                  </button>
                  <button type="button" onClick={() => stop(sim.id)}>Stop</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
