import { formatTime, formatValue } from "../lib/api";

export function Device_Template({ deviceId, device, readings, error, sensor, setSensor }) {
    if (!deviceId) {
        return (
            <main className="page">
                <h1>Device</h1>
                <p className="muted">Pick a device from Home or All Devices.</p>
            </main>
        );
    }

    const sensors = device?.sensors ?? [];
    const sensorInfo = Object.fromEntries(sensors.map((info) => [info.sensorname, info]));

    return (
        <main className="page">
            <h1>{device?.devicename ?? deviceId}</h1>
            <p className="muted"><code>{deviceId}</code> · latest 50 readings · refreshes every 2s</p>
            <label>
                Sensor{" "}
                <select value={sensor} onChange={(event) => setSensor(event.target.value)}>
                    <option value="">All sensors</option>
                    {sensors.map((info) => <option key={info.sensorname}>{info.sensorname}</option>)}
                </select>
            </label>
            {error && <p className="error">Can't load readings: {error}</p>}
            {readings && (
                <table className="table">
                    <thead><tr><th>Time</th><th>Sensor</th><th>Value</th><th>Event ID</th></tr></thead>
                    <tbody>
                        {readings.map((reading) => {
                            const info = sensorInfo[reading.sensorname];
                            return (
                                <tr key={reading.event_id}>
                                    <td>{formatTime(reading.recorded_at)}</td>
                                    <td>{reading.sensorname}</td>
                                    <td>
                                        {formatValue(reading.value, info?.unit)}
                                        {info?.unitname && reading.value != null ? ` ${info.unitname}` : ""}
                                    </td>
                                    <td className="muted"><code>{reading.event_id.slice(0, 8)}</code></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </main>
    );
}
