
import { formatValue, formatTime } from "../lib/format";

export function HomeDeviceWidget({ device, onOpen }) {
  const position = { x: Number(device.positionx) || 0, y: Number(device.positiony) || 0 };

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
      </div>

      {/* Device position */}
      <div className="mt-3">
        <p className="text-xs text-slate-500">Position</p>
        <p className="font-mono text-sm font-semibold text-slate-800">
          ({position.x}, {position.y})
        </p>
      </div>

      {/* Sensor readings */}
      <div className="mt-3 border-t border-slate-100 pt-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Latest readings
        </p>

        {device.sensors?.length > 0 ? (
          <div className="space-y-2">
            {device.sensors.map((sensor) => (
              <div key={sensor.sensorname} className="min-w-0 rounded-md bg-slate-50 p-2">
                <p className="truncate text-xs text-slate-500">
                  {sensor.sensorname}
                </p>
                <p className="break-words text-sm font-semibold text-slate-800">
                  {formatValue(sensor.value, sensor.unit)}
                  {sensor.unitname && sensor.value != null ? ` ${sensor.unitname}` : ""}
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
