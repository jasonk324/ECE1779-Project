
import { useData } from "../context/DataContext";
import { formatValue, formatTime } from "../lib/format";

const directions = [
  { key: "up", label: "Up", symbol: "↑" },
  { key: "left", label: "Left", symbol: "←" },
  { key: "down", label: "Down", symbol: "↓" },
  { key: "right", label: "Right", symbol: "→" },
];

export function HomeDeviceWidget({ device, onOpen }) {
  const { moveDevice, movingDevices, getPosition } = useData();

  const position = getPosition(device);
  const isMoving = Boolean(movingDevices[device.deviceid]);

  return (
    <article className="min-w-0 rounded-lg border border-slate-200 p-3">
      {/* Device identity */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 text-left"
        >
          <span className="block break-words text-sm font-semibold text-slate-900 hover:text-blue-700">
            {device.devicename}
          </span>
          <span className="block break-all text-xs text-slate-500">
            {device.deviceid}
          </span>
        </button>

        <span
          className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${
            device.ismobile
              ? "bg-blue-100 text-blue-700"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {device.ismobile ? "Mobile" : "Static"}
        </span>
      </div>

      {/* Device position */}
      <div className="mt-3">
        <p className="text-xs text-slate-500">Position</p>
        <p className="font-mono text-sm font-semibold text-slate-800">
          ({position.x}, {position.y})
        </p>
      </div>

      {/* Movement controls for mobile devices only */}
      {device.ismobile && (
        <div className="mt-3 grid grid-cols-3 gap-1">
          {directions.map((direction) => {
            const disabled =
              isMoving ||
              (direction.key === "left" && position.x === 0) ||
              (direction.key === "up" && position.y === 0);

            return (
              <button
                key={direction.key}
                type="button"
                aria-label={`Move ${device.devicename} ${direction.label.toLowerCase()}`}
                title={`Move ${direction.label}`}
                disabled={disabled}
                onClick={() => moveDevice(device.deviceid, direction.key)}
                className={`flex h-8 w-full items-center justify-center rounded-md border border-slate-300 bg-white text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 ${
                  direction.key === "up" ? "col-start-2" : ""
                } ${
                  direction.key === "left" ? "col-start-1" : ""
                } ${
                  direction.key === "down" ? "col-start-2" : ""
                } ${
                  direction.key === "right" ? "col-start-3" : ""
                }`}
              >
                {direction.symbol}
              </button>
            );
          })}
        </div>
      )}

      {/* Sensor readings */}
      <div className="mt-3 border-t border-slate-100 pt-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Latest readings
        </p>

        {device.sensors?.length > 0 ? (
          <div className="space-y-2">
            {device.sensors.map((sensor) => (
              <div
                key={sensor.sensorname}
                className="min-w-0 rounded-md bg-slate-50 p-2"
              >
                <p className="truncate text-xs text-slate-500">
                  {sensor.sensorname}
                </p>
                <p className="break-words text-sm font-semibold text-slate-800">
                  {formatValue(sensor.value, sensor.unit)}
                  {sensor.unitname && sensor.value != null
                    ? ` ${sensor.unitname}`
                    : ""}
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {formatTime(sensor.recorded_at)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            No sensors configured.
          </p>
        )}
      </div>
    </article>
  );
}
