import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useData } from "../context/DataContext";
import { formatTime, formatValue } from "../lib/format";

const sensorTypeLabels = {
  r: "Real number",
  i: "Integer",
  b: "True / false",
  s: "Text",
  "2d": "2D position",
  na: "Not available",
};

function dateTime(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

function SensorChart({ sensor, readings }) {
  const sensorReadings = readings
    .filter((reading) => reading.sensorname === sensor.sensorname)
    .slice()
    .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at));

  const series = sensor.unit === "2d"
    ? [
        {
          name: "X",
          color: "#2563eb",
          values: sensorReadings
            .filter((reading) => reading.value && Number.isFinite(Number(reading.value.x)))
            .map((reading) => ({ time: new Date(reading.recorded_at).getTime(), value: Number(reading.value.x) })),
        },
        {
          name: "Y",
          color: "#0f766e",
          values: sensorReadings
            .filter((reading) => reading.value && Number.isFinite(Number(reading.value.y)))
            .map((reading) => ({ time: new Date(reading.recorded_at).getTime(), value: Number(reading.value.y) })),
        },
      ]
    : [{
        name: sensor.unitname || sensor.sensorname,
        color: "#2563eb",
        values: sensorReadings
          .filter((reading) => typeof reading.value === "number" && Number.isFinite(reading.value))
          .map((reading) => ({ time: new Date(reading.recorded_at).getTime(), value: reading.value })),
      }];

  const values = series.flatMap((item) => item.values.map((point) => point.value));
  if (values.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        No numeric telemetry available for {sensor.sensorname} yet.
      </div>
    );
  }

  const allTimes = series.flatMap((item) => item.values.map((point) => point.time));
  const minTime = Math.min(...allTimes);
  const maxTime = Math.max(...allTimes);
  let minValue = Math.min(...values);
  let maxValue = Math.max(...values);
  if (minValue === maxValue) {
    minValue -= 1;
    maxValue += 1;
  }
  const valuePadding = (maxValue - minValue) * 0.08;
  minValue -= valuePadding;
  maxValue += valuePadding;

  const width = 760;
  const height = 250;
  const left = 58;
  const right = 20;
  const top = 16;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const xPosition = (time) => minTime === maxTime
    ? left + plotWidth / 2
    : left + ((time - minTime) / (maxTime - minTime)) * plotWidth;
  const yPosition = (value) => top + ((maxValue - value) / (maxValue - minValue)) * plotHeight;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{sensor.sensorname}</h3>
          <p className="text-xs text-slate-500">
            {sensorTypeLabels[sensor.unit] || sensor.unit}
            {sensor.unitname ? ` · ${sensor.unitname}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-600">
          {series.map((item) => (
            <span key={item.name} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
          ))}
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Telemetry chart for ${sensor.sensorname}`} className="h-auto w-full">
          {[0, 1, 2, 3].map((tick) => {
            const y = top + (plotHeight / 3) * tick;
            const value = maxValue - ((maxValue - minValue) / 3) * tick;
            return (
              <g key={tick}>
                <line x1={left} x2={width - right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
                <text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">
                  {Number(value.toFixed(2))}
                </text>
              </g>
            );
          })}
          <line x1={left} x2={left} y1={top} y2={height - bottom} stroke="#94a3b8" />
          <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} stroke="#94a3b8" />
          {series.map((item) => (
            <g key={item.name}>
              {item.values.length > 1 && (
                <polyline
                  fill="none"
                  stroke={item.color}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={item.values.map((point) => `${xPosition(point.time)},${yPosition(point.value)}`).join(" ")}
                />
              )}
              {item.values.map((point, index) => (
                <circle key={`${item.name}-${point.time}-${index}`} cx={xPosition(point.time)} cy={yPosition(point.value)} r="3.5" fill={item.color}>
                  <title>{`${dateTime(point.time)}: ${point.value}`}</title>
                </circle>
              ))}
            </g>
          ))}
          <text x={left} y={height - 10} fontSize="11" fill="#64748b">
            {minTime === maxTime ? dateTime(minTime) : new Date(minTime).toLocaleTimeString()}
          </text>
          <text x={width - right} y={height - 10} textAnchor="end" fontSize="11" fill="#64748b">
            {minTime === maxTime ? "" : new Date(maxTime).toLocaleTimeString()}
          </text>
        </svg>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {values.length} plotted values · latest {formatValue(values[values.length - 1], sensor.unit)}{sensor.unitname ? ` ${sensor.unitname}` : ""}
      </p>
    </div>
  );
}

export function Device() {
  const navigate = useNavigate();
  const { deviceId } = useParams();
  const {
    devices,
    loading,
    sessionId,
    setActiveDeviceId,
    selectedSensor,
    setSelectedSensor,
    deviceReadings,
    deviceReadingsError,
    deviceMovements,
    deviceMovementsError,
  } = useData();

  useEffect(() => {
    setActiveDeviceId(deviceId);
    return () => setActiveDeviceId(null);
  }, [deviceId, setActiveDeviceId]);

  const device = devices.find((candidate) => candidate.deviceid === deviceId);
  const sensors = device?.sensors ?? [];
  const sensorInfo = Object.fromEntries(sensors.map((sensor) => [sensor.sensorname, sensor]));
  const latestReading = sensors
    .map((sensor) => sensor.recorded_at)
    .filter(Boolean)
    .sort()
    .at(-1);
  const graphableSensors = sensors.filter((sensor) => ["r", "i", "2d"].includes(sensor.unit));
  const displayedReadings = deviceReadings ?? [];

  if (!deviceId) {
    return (
      <main className="mx-auto w-full max-w-screen-2xl p-6">
        <h1 className="text-2xl font-bold text-slate-900">Device</h1>
        <p className="mt-2 text-sm text-slate-500">Select a device from the Devices page.</p>
      </main>
    );
  }

  if (!device && loading) {
    return <main className="mx-auto w-full max-w-screen-2xl p-6 text-sm text-slate-500">Loading device information…</main>;
  }

  if (!device) {
    return (
      <main className="mx-auto w-full max-w-screen-2xl p-6">
        <button type="button" onClick={() => navigate("/devices")} className="mb-5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          ← Back to Devices
        </button>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="text-lg font-semibold text-slate-900">Device not found</h1>
          <p className="mt-1 text-sm text-slate-500">This device may no longer exist in the selected session.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-screen-2xl space-y-6 p-4 md:p-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <button type="button" onClick={() => navigate("/devices")} className="mb-3 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700">
            <span aria-hidden="true">←</span> Back to Devices
          </button>
          <h1 className="text-2xl font-bold text-slate-900">{device.devicename}</h1>
          <p className="mt-1 text-sm text-slate-500"><code>{device.deviceid}</code> · Session {sessionId}</p>
        </div>
        <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${device.ismobile ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-700"}`}>
          {device.ismobile ? "Mobile device" : "Static device"}
        </span>
      </header>

      {/* Device configuration and current/static information */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Device Information</h2>
          <p className="mt-1 text-sm text-slate-500">Configuration and current device state.</p>
        </div>
        <div className="grid grid-cols-2 gap-5 p-5 md:grid-cols-3 lg:grid-cols-5">
          <InfoItem label="Device ID" value={device.deviceid} />
          <InfoItem label="Device name" value={device.devicename} />
          <InfoItem label="Device type" value={device.ismobile ? "Mobile" : "Static"} />
          <InfoItem label="Current position" value={`(${device.positionx}, ${device.positiony})`} />
          <InfoItem label="Update interval" value={`${device.updateintervalseconds}s`} />
          <InfoItem label="Session ID" value={String(device.sessionid ?? sessionId)} />
          <InfoItem label="Sensors configured" value={String(sensors.length)} />
          <InfoItem label="Last reading" value={dateTime(latestReading)} />
          <InfoItem label="Sensor readings loaded" value={deviceReadings === null ? "Loading…" : String(displayedReadings.length)} />
          <InfoItem label="Movement records" value={deviceMovements === null ? "Loading…" : String(deviceMovements.length)} />
        </div>
      </section>

      {/* Sensor configuration and latest values */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Sensors & Current Values</h2>
          <p className="mt-1 text-sm text-slate-500">Configured sensor metadata and the latest value recorded for each sensor.</p>
        </div>
        {sensors.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Sensor</th>
                  <th className="px-5 py-3">Data type</th>
                  <th className="px-5 py-3">Unit</th>
                  <th className="px-5 py-3">Current value</th>
                  <th className="px-5 py-3">Last updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sensors.map((sensor) => (
                  <tr key={sensor.sensorname}>
                    <td className="px-5 py-3 font-medium text-slate-900">{sensor.sensorname}</td>
                    <td className="px-5 py-3 text-slate-600">{sensorTypeLabels[sensor.unit] || sensor.unit}</td>
                    <td className="px-5 py-3 text-slate-600">{sensor.unitname || "—"}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {formatValue(sensor.value, sensor.unit)}{sensor.unitname && sensor.value != null ? ` ${sensor.unitname}` : ""}
                    </td>
                    <td className="px-5 py-3 text-slate-500">{dateTime(sensor.recorded_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-5 text-sm text-slate-500">No sensors are configured for this device.</p>
        )}
      </section>

      {/* Historical telemetry graphs */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Telemetry Trends</h2>
            <p className="mt-1 text-sm text-slate-500">Historical sensor values over time. Numeric and 2D sensors are plotted below.</p>
          </div>
          <label className="text-sm font-medium text-slate-700">
            Filter sensor
            <select value={selectedSensor} onChange={(event) => setSelectedSensor(event.target.value)} className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
              <option value="">All sensors</option>
              {sensors.map((sensor) => <option key={sensor.sensorname} value={sensor.sensorname}>{sensor.sensorname}</option>)}
            </select>
          </label>
        </div>

        {deviceReadingsError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Unable to load telemetry: {deviceReadingsError}</p>}
        {deviceReadings === null && !deviceReadingsError && <p className="text-sm text-slate-500">Loading telemetry…</p>}
        {deviceReadings?.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-500">No telemetry has been recorded for this device yet.</p>}

        {deviceReadings && graphableSensors
          .filter((sensor) => !selectedSensor || sensor.sensorname === selectedSensor)
          .map((sensor) => <SensorChart key={sensor.sensorname} sensor={sensor} readings={displayedReadings} />)}

        {deviceReadings?.length > 0 && (
          (selectedSensor && !graphableSensors.some((sensor) => sensor.sensorname === selectedSensor)) ||
          (!selectedSensor && graphableSensors.length === 0)
        ) && (
          <p className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-500">
            {selectedSensor
              ? "This sensor uses non-numeric values, so its readings are shown in the telemetry history below rather than as a line chart."
              : "This device has no numeric or 2D sensors to plot. Text and true/false readings are available in the telemetry history below."}
          </p>
        )}
      </section>

      {/* Recent telemetry values, including non-numeric sensor types */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Recent Telemetry Records</h2>
          <p className="mt-1 text-sm text-slate-500">Latest {displayedReadings.length} readings returned by the API, newest first.</p>
        </div>
        {deviceReadingsError ? (
          <p className="p-5 text-sm text-red-600">Unable to load telemetry records.</p>
        ) : deviceReadings === null ? (
          <p className="p-5 text-sm text-slate-500">Loading records…</p>
        ) : displayedReadings.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No telemetry records found.</p>
        ) : (
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-5 py-3">Recorded at</th><th className="px-5 py-3">Sensor</th><th className="px-5 py-3">Value</th><th className="px-5 py-3">Event ID</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedReadings.slice(0, 100).map((reading) => {
                  const info = sensorInfo[reading.sensorname];
                  return (
                    <tr key={reading.event_id}>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">{dateTime(reading.recorded_at)}</td>
                      <td className="px-5 py-3 font-medium text-slate-900">{reading.sensorname}</td>
                      <td className="px-5 py-3 text-slate-700">{formatValue(reading.value, info?.unit)}{info?.unitname && reading.value != null ? ` ${info.unitname}` : ""}</td>
                      <td className="px-5 py-3 text-xs text-slate-400"><code>{String(reading.event_id ?? "").slice(0, 8)}</code></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Movement history */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Movement History</h2>
          <p className="mt-1 text-sm text-slate-500">Recorded changes to this device's grid position.</p>
        </div>
        {!device.ismobile ? (
          <p className="p-5 text-sm text-slate-500">This is a static device, so its position cannot be changed and no movement history is expected.</p>
        ) : deviceMovementsError ? (
          <p className="p-5 text-sm text-red-600">Unable to load movement history: {deviceMovementsError}</p>
        ) : deviceMovements === null ? (
          <p className="p-5 text-sm text-slate-500">Loading movement history…</p>
        ) : deviceMovements.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No movements have been recorded for this device.</p>
        ) : (
          <div className="max-h-[400px] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-5 py-3">Moved at</th><th className="px-5 py-3">Previous position</th><th className="px-5 py-3">New position</th><th className="px-5 py-3">Movement</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deviceMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">{dateTime(movement.movedat)}</td>
                    <td className="px-5 py-3 text-slate-600">({movement.previousx}, {movement.previousy})</td>
                    <td className="px-5 py-3 font-medium text-slate-900">({movement.newx}, {movement.newy})</td>
                    <td className="px-5 py-3 text-slate-600">({movement.newx - movement.previousx}, {movement.newy - movement.previousy})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function InfoItem({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}
