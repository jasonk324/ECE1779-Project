export const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;
export const SENSOR_TYPES = new Set(["na", "r", "2d", "i", "s", "b"]);
export const UUID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function parseSessionId(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" && typeof value !== "number") return NaN;
  const text = String(value);
  if (!/^[1-9]\d*$/.test(text)) return NaN;
  const id = Number(text);
  return Number.isSafeInteger(id) ? id : NaN;
}

export function validateDeviceRegistration(body = {}) {
  const {
    deviceid,
    devicename,
    updateintervalseconds,
    sensors,
    ismobile = false,
    positionx = 0,
    positiony = 0,
  } = body;

  if (
    typeof deviceid !== "string" || !DEVICE_ID_PATTERN.test(deviceid) ||
    typeof devicename !== "string" || !devicename.trim() ||
    !Number.isFinite(updateintervalseconds) || updateintervalseconds < 0.1 ||
    typeof ismobile !== "boolean" ||
    !Number.isSafeInteger(positionx) || positionx < 0 ||
    !Number.isSafeInteger(positiony) || positiony < 0 ||
    !Array.isArray(sensors) || sensors.length === 0 ||
    sensors.some((sensor) =>
      !sensor || typeof sensor.sensorname !== "string" || !sensor.sensorname.trim() ||
      !SENSOR_TYPES.has(sensor.unit) ||
      (sensor.unitname != null && typeof sensor.unitname !== "string")
    ) ||
    new Set(sensors.map((sensor) => sensor.sensorname.trim())).size !== sensors.length
  ) {
    return "Invalid device registration data";
  }

  return null;
}

export function validateReadings(readings) {
  if (!Array.isArray(readings) || readings.length === 0 || readings.length > 500) {
    return "Readings must be a non-empty array containing at most 500 items";
  }

  for (const reading of readings) {
    if (
      !reading ||
      typeof reading.sensorname !== "string" || !reading.sensorname.trim() ||
      typeof reading.event_id !== "string" || !UUID_PATTERN.test(reading.event_id) ||
      typeof reading.recorded_at !== "string" || !Number.isFinite(Date.parse(reading.recorded_at)) ||
      !Object.hasOwn(reading, "value")
    ) {
      return "Invalid sensor reading data";
    }
  }

  return null;
}
