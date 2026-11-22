
import { useState } from "react";
import { usePolling } from "../lib/api";
import { Simulate_Template } from "./simulate_template";
import { useData } from "../context/DataContext";

const emptySensor = { sensorname: "", unit: "r", unitname: "" };

const initialForm = {
  deviceid: "sim-device",
  devicename: "Simulated device",
  ismobile: true,
  positionx: 2,
  positiony: 3,
  updateintervalseconds: 1,
  copies: 1,
  sensors: [
    { sensorname: "Temperature", unit: "r", unitname: "Celsius" },
    { sensorname: "Humidity", unit: "r", unitname: "%" },
  ],
};

// Includes the new mobility and position properties in the device config.
function toConfig(form) {
  return {
    deviceid: form.deviceid.trim(),
    devicename: form.devicename.trim(),
    ismobile: form.ismobile,
    positionx: Number(form.positionx),
    positiony: Number(form.positiony),
    updateintervalseconds: Number(form.updateintervalseconds),
    sensors: form.sensors.map((sensor) => ({
      sensorname: sensor.sensorname.trim(),
      unit: sensor.unit,
      ...(sensor.unitname.trim() && { unitname: sensor.unitname.trim() }),
    })),
  };
}

function downloadConfig(form) {
  const config = toConfig(form);
  config.sensors = config.sensors.map((sensor, index) => ({
    ...sensor,
    readbuffer: `output/path${index + 1}`,
    regex: ".*",
  }));

  const url = URL.createObjectURL(
    new Blob([JSON.stringify(config, null, 4)], { type: "application/json" })
  );
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: "config.json",
  });
  link.click();
  URL.revokeObjectURL(url);
}

async function sendJson(url, method, body) {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });

  if (response.status === 204) return null;

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function Simulate({ openDevice }) {
  const [form, setForm] = useState(initialForm);
  const { sessionId } = useData();
  const { data: simulations, error } = usePolling(
    sessionId ? `/api/simulations?sessionid=${encodeURIComponent(sessionId)}` : null,
    2000
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const setField = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  const setSensor = (index, field, value) =>
    setForm((current) => ({
      ...current,
      sensors: current.sensors.map((sensor, i) =>
        i === index ? { ...sensor, [field]: value } : sensor
      ),
    }));

  const addSensor = () =>
    setForm((current) => ({
      ...current,
      sensors: [...current.sensors, { ...emptySensor }],
    }));

  const removeSensor = (index) =>
    setForm((current) => ({
      ...current,
      sensors: current.sensors.filter((_, i) => i !== index),
    }));

  async function start(event) {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);

    const x = Number(form.positionx);
    const y = Number(form.positiony);

    if (!Number.isInteger(x) || x < 0 || !Number.isInteger(y) || y < 0) {
      setFormError("Initial X and Y positions must be non-negative integers.");
      setSubmitting(false);
      return;
    }

    try {
      if (!sessionId) throw new Error("Select a simulation session before starting a simulation.");
      await sendJson("/api/simulations", "POST", {
        sessionid: Number(sessionId),
        copies: Number(form.copies),
        config: toConfig(form),
      });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function stop(id) {
    try {
      if (!sessionId) throw new Error("No simulation session is selected.");
      await sendJson(
        `/api/simulations/${encodeURIComponent(id)}?sessionid=${encodeURIComponent(sessionId)}`,
        "DELETE"
      );
    } catch (err) {
      setFormError(err.message);
    }
  }

  return (
    <Simulate_Template
      form={form}
      setField={setField}
      setSensor={setSensor}
      addSensor={addSensor}
      removeSensor={removeSensor}
      start={start}
      submitting={submitting}
      formError={formError}
      download={() => downloadConfig(form)}
      simulations={simulations}
      error={error}
      stop={stop}
      openDevice={openDevice}
    />
  );
}

export { Simulate };
