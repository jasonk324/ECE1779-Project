import { formatTime } from "../lib/api";

function lastSeen(device) {
    const times = device.sensors.map((sensor) => sensor.recorded_at).filter(Boolean).sort();
    return times.at(-1);
}

export function AllDevices_Template({ devices, error, openDevice }) {
    return (
        <main className="page">
            <h1>All devices</h1>
            {error && <p className="error">Can't reach the API: {error}</p>}
            {devices && (
                <table className="table">
                    <thead>
                        <tr><th>Device ID</th><th>Name</th><th>Owner</th><th>Sensors</th><th>Interval</th><th>Last reading</th><th /></tr>
                    </thead>
                    <tbody>
                        {devices.map((device) => (
                            <tr key={device.deviceid}>
                                <td><code>{device.deviceid}</code></td>
                                <td>{device.devicename}</td>
                                <td>{device.username}</td>
                                <td>{device.sensors.map((sensor) => sensor.sensorname).join(", ")}</td>
                                <td>{device.updateintervalseconds}s</td>
                                <td>{formatTime(lastSeen(device))}</td>
                                <td><button type="button" onClick={() => openDevice(device.deviceid)}>Readings</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </main>
    );
}
