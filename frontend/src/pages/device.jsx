import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";
import { formatTime, formatValue } from "../lib/format";

export function Device({ deviceId }) {
  const navigate = useNavigate();
  const {
    devices,
    setActiveDeviceId,
    selectedSensor,
    setSelectedSensor,
    deviceReadings,
    deviceReadingsError,
  } = useData();

  useEffect(() => {
    setActiveDeviceId(deviceId);
    return () => setActiveDeviceId(null);
  }, [deviceId, setActiveDeviceId]);

  const device = devices.find((candidate) => candidate.deviceid === deviceId);
  const sensors = device?.sensors ?? [];
  const sensorInfo = Object.fromEntries(sensors.map((sensor) => [sensor.sensorname, sensor]));

  if (!deviceId) {
    return (
      <main className="page">
        <h1>Device</h1>
        <p className="muted">Pick a device from Home or All Devices.</p>
      </main>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-[1600px] w-full max-w-7xl px-6 pt-5">
        <button
          type="button"
          onClick={() => navigate("/AllDevices")}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          <span aria-hidden="true">←</span>
          Back to Devices
        </button>
      </div>

      <main className="page">
        <h1>{device?.devicename ?? deviceId}</h1>
        <p className="muted">
          <code>{deviceId}</code> · latest 50 readings · refreshes every 2s
        </p>

        <label className="inline-flex items-center gap-2">
          Sensor
          <select value={selectedSensor} onChange={(event) => setSelectedSensor(event.target.value)}>
            <option value="">All sensors</option>
            {sensors.map((sensor) => (
              <option key={sensor.sensorname} value={sensor.sensorname}>
                {sensor.sensorname}
              </option>
            ))}
          </select>
        </label>

        {deviceReadingsError && <p className="error">Can't load readings: {deviceReadingsError}</p>}
        {deviceReadings === null && !deviceReadingsError && <p className="muted">Loading readings…</p>}
        {deviceReadings?.length === 0 && <p className="muted">No readings recorded yet.</p>}

        {deviceReadings?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Time</th><th>Sensor</th><th>Value</th><th>Event ID</th></tr>
              </thead>
              <tbody>
                {deviceReadings.map((reading) => {
                  const info = sensorInfo[reading.sensorname];
                  return (
                    <tr key={reading.event_id}>
                      <td>{formatTime(reading.recorded_at)}</td>
                      <td>{reading.sensorname}</td>
                      <td>
                        {formatValue(reading.value, info?.unit)}
                        {info?.unitname && reading.value != null ? ` ${info.unitname}` : ""}
                      </td>
                      <td className="muted"><code>{String(reading.event_id ?? "").slice(0, 8)}</code></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
