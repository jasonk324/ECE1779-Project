
import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";

export function Simulated_Env() {
  const navigate = useNavigate();

  const {
    devices,
    gridSize,
    getPosition,
    setBoardElementRef,
  } = useData();

  // Group devices by their current coordinates.
  const devicesByPosition = new Map();

  devices.forEach((device) => {
    const position = getPosition(device);
    const key = `${position.x},${position.y}`;
    const current = devicesByPosition.get(key) ?? [];

    current.push(device);
    devicesByPosition.set(key, current);
  });

  function openDevice(deviceId) {
    navigate(`/Device/${encodeURIComponent(deviceId)}`);
  }

  return (
    <section
      ref={setBoardElementRef}
      className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Simulation Board
          </h2>
          <p className="text-sm text-slate-500">
            Select a marker to view its device details.
          </p>
        </div>

        <span className="text-sm text-slate-500">
          {gridSize.columns} × {gridSize.rows}
        </span>
      </div>

      {/* Grid */}
      <div className="overflow-auto rounded-lg border border-slate-300">
        <div
          className="grid min-w-[500px]"
          style={{
            gridTemplateColumns: `repeat(${gridSize.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${gridSize.rows}, minmax(0, 1fr))`,
          }}
        >
          {Array.from(
            { length: gridSize.rows * gridSize.columns },
            (_, index) => {
              const x = index % gridSize.columns;
              const y = Math.floor(index / gridSize.columns);

              const cellDevices =
                devicesByPosition.get(`${x},${y}`) ?? [];

              const crowded = cellDevices.length > 4;

              return (
                <div
                  key={`${x}-${y}`}
                  title={`Position (${x}, ${y}) — ${cellDevices.length} device(s)`}
                  className="flex aspect-square min-w-0 items-center justify-center border border-slate-200 bg-slate-50 p-0.5"
                >
                  {crowded ? (
                    <button
                      type="button"
                      onClick={() => openDevice(cellDevices[0].deviceid)}
                      title={`${cellDevices.length} devices at (${x}, ${y})`}
                      className="flex h-9 w-9 items-center justify-center rounded-sm bg-black text-sm font-bold text-white hover:bg-slate-700"
                    >
                      {cellDevices.length}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {cellDevices.map((device) => (
                        <button
                          key={device.deviceid}
                          type="button"
                          onClick={() => openDevice(device.deviceid)}
                          title={`${device.devicename} (${device.deviceid})`}
                          className={`h-5 w-5 rounded-full border-2 border-white shadow-sm ${
                            device.ismobile
                              ? "bg-blue-600 hover:bg-blue-800"
                              : "bg-slate-600 hover:bg-slate-800"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            }
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap gap-5 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-blue-600" />
          Mobile device
        </div>

        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-slate-600" />
          Static device
        </div>

        <div className="flex items-center gap-2">
          <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-black text-[9px] font-bold text-white">
            5
          </span>
          5+ devices at one location
        </div>
      </div>
    </section>
  );
}
