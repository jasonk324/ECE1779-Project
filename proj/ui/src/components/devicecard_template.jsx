import { formatTime, formatValue } from "../lib/api";

export function DeviceCard_Template({ device, onOpen }) {
    return (
        <article className="card">
            <header className="card-header">
                <div>
                    <h3>{device.devicename}</h3>
                    <span className="muted">{device.deviceid} · {device.username}</span>
                </div>
                <button type="button" onClick={onOpen}>Readings</button>
            </header>
            <ul className="sensor-list">
                {device.sensors.map((sensor) => (
                    <li key={sensor.sensorname}>
                        <span>{sensor.sensorname}</span>
                        <strong>
                            {formatValue(sensor.value, sensor.unit)}
                            {sensor.unitname && sensor.value != null ? ` ${sensor.unitname}` : ""}
                        </strong>
                        <span className="muted">{formatTime(sensor.recorded_at)}</span>
                    </li>
                ))}
            </ul>
        </article>
    );
}
