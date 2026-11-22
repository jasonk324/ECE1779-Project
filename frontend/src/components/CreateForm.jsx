import { useData } from "../context/DataContext";

const sensorTypes = [
  ["r", "Real number"],
  ["i", "Integer"],
  ["b", "True / false"],
  ["s", "Text"],
  ["2d", "2D position"],
  ["na", "Not available"],
];

const inputClass = "mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "block text-sm font-medium text-gray-700";

export function CreateForm() {
  const {
    simulationForm,
    setSimulationField,
    setSimulationSensorField,
    addSimulationSensor,
    removeSimulationSensor,
    startSimulation,
    simulationSubmitting,
    simulationFormError,
    downloadSimulationConfig,
  } = useData();

  return (
    <form
      className="mx-auto w-full max-w-7xl space-y-6"
      onSubmit={startSimulation}
    >
      {/* Device Configuration */}
      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-gray-900">
            Device Configuration
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Configure the device identity, position, and simulation behaviour.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>
            Device ID
            <input
              className={inputClass}
              value={simulationForm.deviceid}
              onChange={(event) =>
                setSimulationField("deviceid", event.target.value)
              }
              placeholder="e.g. robot_01"
              required
            />
          </label>

          <label className={labelClass}>
            Device Name
            <input
              className={inputClass}
              value={simulationForm.devicename}
              onChange={(event) =>
                setSimulationField("devicename", event.target.value)
              }
              placeholder="e.g. Mobile Robot"
              required
            />
          </label>

          <label className={labelClass}>
            Device Type
            <select
              className={inputClass}
              value={simulationForm.ismobile ? "mobile" : "static"}
              onChange={(event) =>
                setSimulationField(
                  "ismobile",
                  event.target.value === "mobile"
                )
              }
            >
              <option value="static">Static device</option>
              <option value="mobile">Mobile device</option>
            </select>
          </label>

          <div className="md:col-span-2 lg:col-span-3">
            <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
              {simulationForm.ismobile
                ? "Mobile device: This device can be moved around the simulation grid."
                : "Static device: This device has a fixed position and cannot be moved."}
            </div>
          </div>

          <label className={labelClass}>
            Initial X Position
            <input
              className={inputClass}
              type="number"
              min="0"
              step="1"
              value={simulationForm.positionx}
              onChange={(event) =>
                setSimulationField("positionx", event.target.value)
              }
              required
            />
          </label>

          <label className={labelClass}>
            Initial Y Position
            <input
              className={inputClass}
              type="number"
              min="0"
              step="1"
              value={simulationForm.positiony}
              onChange={(event) =>
                setSimulationField("positiony", event.target.value)
              }
              required
            />
          </label>

          <label className={labelClass}>
            Update Interval (seconds)
            <input
              className={inputClass}
              type="number"
              min="0.1"
              step="0.1"
              value={simulationForm.updateintervalseconds}
              onChange={(event) =>
                setSimulationField(
                  "updateintervalseconds",
                  event.target.value
                )
              }
              required
            />
          </label>

          <label className={labelClass}>
            Number of Copies
            <input
              className={inputClass}
              type="number"
              min="1"
              max="2000"
              step="1"
              value={simulationForm.copies}
              onChange={(event) =>
                setSimulationField("copies", event.target.value)
              }
              required
            />
            <span className="mt-1 block text-xs font-normal text-gray-500">
              Maximum 2,000 simulated devices.
            </span>
          </label>
        </div>
      </section>

      {/* Sensor Configuration */}
      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-gray-200 px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Sensor Configuration
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Define the sensors and data types associated with this device.
            </p>
          </div>

          <span className="w-fit rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
            {simulationForm.sensors.length} sensors
          </span>
        </div>

        <div className="space-y-3 p-6">
          {simulationForm.sensors.map((sensor, index) => (
            <div
              key={index}
              className="grid grid-cols-1 items-end gap-4 rounded-lg border border-gray-200 bg-gray-50 p-4 md:grid-cols-3"
            >
              <label className={labelClass}>
                Sensor Name
                <input
                  className={inputClass}
                  placeholder="e.g. Temperature"
                  aria-label={`Sensor ${index + 1} name`}
                  value={sensor.sensorname}
                  onChange={(event) =>
                    setSimulationSensorField(
                      index,
                      "sensorname",
                      event.target.value
                    )
                  }
                  required
                />
              </label>

              <label className={labelClass}>
                Data Type
                <select
                  className={inputClass}
                  aria-label={`Sensor ${index + 1} data type`}
                  value={sensor.unit}
                  onChange={(event) =>
                    setSimulationSensorField(
                      index,
                      "unit",
                      event.target.value
                    )
                  }
                >
                  {sensorTypes.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-end gap-3">
                <label className={`${labelClass} flex-1`}>
                  Unit (Optional)
                  <input
                    className={inputClass}
                    placeholder="e.g. Celsius, %"
                    aria-label={`Sensor ${index + 1} unit`}
                    value={sensor.unitname}
                    onChange={(event) =>
                      setSimulationSensorField(
                        index,
                        "unitname",
                        event.target.value
                      )
                    }
                  />
                </label>

                <button
                  type="button"
                  onClick={() => removeSimulationSensor(index)}
                  disabled={simulationForm.sensors.length === 1}
                  className="mb-0.5 rounded-lg border border-red-200 px-3 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={addSimulationSensor}
            className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
          >
            <span className="text-lg leading-none">+</span>
            Add Sensor
          </button>
        </div>
      </section>

      {/* Errors */}
      {simulationFormError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {simulationFormError}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
        <button
          type="button"
          onClick={downloadSimulationConfig}
          className="cursor-pointer rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
        >
          Download config.json
        </button>

        <button
          type="submit"
          disabled={simulationSubmitting}
          className="cursor-pointer rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {simulationSubmitting ? "Starting Simulation..." : "Start Simulation"}
        </button>
      </div>
    </form>
  );
}