
import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";
import { formatTime } from "../lib/api";

function lastSeen(device) {
  const times = (device.sensors || [])
    .map((sensor) => sensor.recorded_at)
    .filter(Boolean)
    .sort();

  return times.at(-1);
}

function AllDevices() {
  const navigate = useNavigate();
  const { devices, loading, error, connectionStatus } = useData();

  function openDevice(deviceId) {
    navigate(`/Device/${encodeURIComponent(deviceId)}`);
  }

  return (
    <main className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          All Devices
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View and manage the devices registered in this session.
        </p>
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span
            className={`h-2 w-2 rounded-full ${
              connectionStatus === "connected"
                ? "bg-green-500"
                : connectionStatus === "connecting"
                  ? "bg-yellow-500"
                  : "bg-red-500"
            }`}
          />
          <span className="text-slate-500">
            WebSocket: {connectionStatus}
          </span>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Unable to load devices: {error}
        </p>
      )}

      {loading && devices.length === 0 ? (
        <p className="text-sm text-slate-500">Loading devices...</p>
      ) : devices.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Device ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Sensors</th>
                <th className="px-4 py-3">Interval</th>
                <th className="px-4 py-3">Last Reading</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {devices.map((device) => (
                <tr
                  key={device.deviceid}
                  onClick={() => openDevice(device.deviceid)}
                  className="cursor-pointer transition-colors hover:bg-blue-50"
                >
                  <td className="px-4 py-3">
                    <code className="text-xs text-slate-600">
                      {device.deviceid}
                    </code>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {device.devicename}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {device.username}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {(device.sensors || [])
                      .map((sensor) => sensor.sensorname)
                      .join(", ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {device.updateintervalseconds}s
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatTime(lastSeen(device))}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openDevice(device.deviceid);
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                      View Device
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <h2 className="font-semibold text-slate-800">
            No devices found
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Create a device from the Simulate page to see it here.
          </p>
          <button
            type="button"
            onClick={() => navigate("/Simulate")}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Create a Device
          </button>
        </div>
      )}
    </main>
  );
}

export { AllDevices };
