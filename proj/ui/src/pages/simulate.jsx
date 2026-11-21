import { useState } from "react";
import { usePolling } from "../lib/api";
import { Simulate_Template } from "./simulate_template";

const emptySensor = { sensorname: "", unit: "r", unitname: "" };
const initialForm = {
    deviceid: "sim-device",
    devicename: "Simulated device",
    updateintervalseconds: 1,
    copies: 1,
    username: "test",
    password: "test123",
    sensors: [
        { sensorname: "Temperature", unit: "r", unitname: "Celsius" },
        { sensorname: "Humidity", unit: "r", unitname: "%" },
    ],
};

// The same shape as client/config.json, so it also works with clientapp.py.
function toConfig(form) {
    return {
        deviceid: form.deviceid.trim(),
        devicename: form.devicename.trim(),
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
        ...sensor, readbuffer: `output/path${index + 1}`, regex: ".*",
    }));
    const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 4)], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "config.json" });
    link.click();
    URL.revokeObjectURL(url);
}

async function sendJson(url, method, body) {
    const response = await fetch(url, {
        method,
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
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState(null);
    const { data: simulations, error } = usePolling("/api/simulations", 2000);

    const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
    const setSensor = (index, field, value) => setForm((current) => ({
        ...current,
        sensors: current.sensors.map((sensor, i) => (i === index ? { ...sensor, [field]: value } : sensor)),
    }));
    const addSensor = () => setForm((current) => ({ ...current, sensors: [...current.sensors, { ...emptySensor }] }));
    const removeSensor = (index) => setForm((current) => ({
        ...current, sensors: current.sensors.filter((_, i) => i !== index),
    }));

    async function start(event) {
        event.preventDefault();
        setSubmitting(true);
        setFormError(null);
        try {
            await sendJson("/api/simulations", "POST", {
                username: form.username,
                password: form.password,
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
            await sendJson(`/api/simulations/${id}`, "DELETE");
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
