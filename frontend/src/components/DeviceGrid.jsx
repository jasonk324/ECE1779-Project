
import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";
import { HomeDeviceWidget } from "./HomeDeviceWidget";

export function DeviceGrid() {
  const navigate = useNavigate();

  const {
    devices,
    loading,
    error,
    movementError,
    setMovementError,
    boardHeight,
    connectionStatus,
  } = useData();

  function openDevice(deviceId) {
    navigate(`/device/${encodeURIComponent(deviceId)}`);
  }

  return (
    <section
      className="flex min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"
      style={boardHeight ? { maxHeight: `${boardHeight}px` } : undefined}
    >
      {/* Panel heading */}
      <div className="mb-4 shrink-0">
        <h2 className="text-lg font-semibold text-slate-900">
          Devices & Telemetry
        </h2>
        <p className="text-sm text-slate-500">
          {devices.length} devices · positions, readings, and movement controls
        </p>

        {/* WebSocket connection status */}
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

      {/* Errors */}
      {error && (
        <p className="mb-3 shrink-0 text-sm text-red-600">
          Unable to load devices: {error}
        </p>
      )}

      {movementError && (
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-700">
          <span>{movementError}</span>
          <button
            type="button"
            onClick={() => setMovementError(null)}
            className="font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Scrollable two-column device list */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {loading && devices.length === 0 ? (
          <p className="text-sm text-slate-500">Loading devices...</p>
        ) : devices.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {devices.map((device) => (
              <HomeDeviceWidget
                key={device.deviceid}
                device={device}
                onOpen={() => openDevice(device.deviceid)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-lg bg-slate-50 p-6 text-center">
            <p className="font-medium text-slate-700">
              No devices in this session
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Create a device from the Simulate page to see it here.
            </p>
            <button
              type="button"
              onClick={() => navigate("/create_device")}
              className="mt-3 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Create a device
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
