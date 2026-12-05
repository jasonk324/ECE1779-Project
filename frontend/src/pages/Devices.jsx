
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";
import { formatTime } from "../lib/format";

function lastSeen(device) {
  const times = (device.sensors || [])
    .map((sensor) => sensor.recorded_at)
    .filter(Boolean)
    .sort();

  return times.at(-1);
}

export function Devices() {
  const navigate = useNavigate();
  const { devices, loading, error, connectionStatus, deleteDevice, deleteAllDevices } = useData();
  const [busy, setBusy] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  function openDevice(deviceId) {
    navigate(`/device/${encodeURIComponent(deviceId)}`);
  }

  async function handleDelete(event, device) {
    event.stopPropagation();
    if (!window.confirm(`Delete ${device.deviceid}? Its sensors and all of its readings will be removed.`)) return;
    setBusy(device.deviceid);
    setDeleteError(null);
    try {
      await deleteDevice(device.deviceid);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function handleDeleteAll() {
    if (!window.confirm(`Delete all ${devices.length} devices in this session? Running simulations will be stopped and every reading will be removed. This cannot be undone.`)) return;
    setBusy("all");
    setDeleteError(null);
    try {
      await deleteAllDevices();
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-screen-2xl p-4 md:p-6">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">All Devices</h1>
          <p className="mt-1 text-sm text-slate-500">View and manage the devices registered in this session.</p>

          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className={`h-2 w-2 rounded-full ${connectionStatus === "connected" ? "bg-green-500" : connectionStatus === "connecting" ? "bg-yellow-500" : "bg-red-500"}`}/>
            <span className="text-slate-500">WebSocket: {connectionStatus}</span>
          </div>
        </div>

        {devices.length > 0 && (
          <button
            type="button"
            onClick={handleDeleteAll}
            disabled={busy !== null}
            className="w-fit cursor-pointer rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-default disabled:opacity-50"
          >
            {busy === "all" ? "Deleting…" : `Delete all devices (${devices.length})`}
          </button>
        )}
      </div>

      {error && (<p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Unable to load devices: {error}</p>)}
      {deleteError && (<p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Delete failed: {deleteError}</p>)}
      {loading && devices.length === 0 ? (<p className="text-sm text-slate-500">Loading devices...</p>) : devices.length > 0 ? (

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">

          <table className="w-full text-left text-sm">

            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Device ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Sensors</th>
                <th className="px-4 py-3">Interval</th>
                <th className="px-4 py-3">Last Reading</th>
                <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {devices.map((device) => (
                <tr key={device.deviceid} onClick={() => openDevice(device.deviceid)} className="cursor-pointer transition-colors hover:bg-blue-50">
                  <td className="px-4 py-3">
                    <code className="text-xs text-slate-600">
                      {device.deviceid}
                    </code>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {device.devicename}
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
                      onClick={(event) => handleDelete(event, device)}
                      disabled={busy !== null}
                      className="cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-default disabled:opacity-50"
                    >
                      {busy === device.deviceid ? "Deleting…" : "Delete"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">

          <h2 className="font-semibold text-slate-800">No devices found</h2>
          <p className="mt-2 text-sm text-slate-500">Create a device from the Simulate page to see it here.</p>
          <button type="button" onClick={() => navigate("/create_device")} className="mt-4 rounded-lg bg-blue-600 cursor-pointer px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            Create a Device
          </button>

        </div>
      )}
    </main>
  );
}
