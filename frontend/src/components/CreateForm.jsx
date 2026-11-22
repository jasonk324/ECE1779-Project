import { useData } from "../context/DataContext";

const sensorTypes = [
  ["r", "Real number"],
  ["i", "Integer"],
  ["b", "True / false"],
  ["s", "Text"],
  ["2d", "2D position"],
  ["na", "Not available"],
];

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
    <form className="form" onSubmit={startSimulation}>
      <fieldset>
        <legend>Device</legend>

        <label>
          Device ID
          <input
            value={simulationForm.deviceid}
            onChange={(event) => setSimulationField("deviceid", event.target.value)}
            required
          />
        </label>

        <label>
          Name
          <input
            value={simulationForm.devicename}
            onChange={(event) => setSimulationField("devicename", event.target.value)}
            required
          />
        </label>

        <label>
          Device type
          <select
            value={simulationForm.ismobile ? "mobile" : "static"}
            onChange={(event) => setSimulationField("ismobile", event.target.value === "mobile")}
          >
            <option value="static">Static device</option>
            <option value="mobile">Mobile device</option>
          </select>
        </label>

        <p className="muted">
          {simulationForm.ismobile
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
              value={simulationForm.positionx}
              onChange={(event) => setSimulationField("positionx", event.target.value)}
              required
            />
          </label>

          <label>
            Initial Y position
            <input
              type="number"
              min="0"
              step="1"
              value={simulationForm.positiony}
              onChange={(event) => setSimulationField("positiony", event.target.value)}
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
            value={simulationForm.updateintervalseconds}
            onChange={(event) => setSimulationField("updateintervalseconds", event.target.value)}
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
            value={simulationForm.copies}
            onChange={(event) => setSimulationField("copies", event.target.value)}
            required
          />
        </label>
      </fieldset>

      <fieldset>
        <legend>Sensors</legend>

        {simulationForm.sensors.map((sensor, index) => (
          <div className="sensor-row" key={index}>
            <input
              placeholder="Name"
              aria-label={`Sensor ${index + 1} name`}
              value={sensor.sensorname}
              onChange={(event) => setSimulationSensorField(index, "sensorname", event.target.value)}
              required
            />

            <select
              aria-label={`Sensor ${index + 1} data type`}
              value={sensor.unit}
              onChange={(event) => setSimulationSensorField(index, "unit", event.target.value)}
            >
              {sensorTypes.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>

            <input
              placeholder="Unit (optional)"
              aria-label={`Sensor ${index + 1} unit`}
              value={sensor.unitname}
              onChange={(event) => setSimulationSensorField(index, "unitname", event.target.value)}
            />

            <button
              type="button"
              onClick={() => removeSimulationSensor(index)}
              disabled={simulationForm.sensors.length === 1}
            >
              Remove
            </button>
          </div>
        ))}

        <button type="button" onClick={addSimulationSensor}>Add sensor</button>
      </fieldset>

      {simulationFormError && <p className="error">{simulationFormError}</p>}

      <div className="actions">
        <button type="submit" className="primary" disabled={simulationSubmitting}>
          {simulationSubmitting ? "Starting…" : "Start simulation"}
        </button>
        <button type="button" onClick={downloadSimulationConfig}>
          Download config.json
        </button>
      </div>
    </form>
  );
}
