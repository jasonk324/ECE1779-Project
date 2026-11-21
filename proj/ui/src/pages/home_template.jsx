import { DeviceCard } from "../components/devicecard";

export function Home_Template({ devices, error, openDevice }) {
    const sensorCount = devices?.reduce((total, device) => total + device.sensors.length, 0) ?? 0;
    return (
        <main className="page">
            <h1>Live telemetry</h1>
            {error && <p className="error">Can't reach the API: {error}</p>}
            {!devices && !error && <p className="muted">Loading…</p>}
            {devices && (
                <>
                    <p className="muted">
                        {devices.length} device{devices.length === 1 ? "" : "s"} · {sensorCount} sensors · refreshes every 2s
                    </p>
                    {devices.length === 0 && (
                        <p>No devices yet. Start one from the Simulate page, or run <code>python clientapp.py --username test --password test123</code>.</p>
                    )}
                    <div className="card-grid">
                        {devices.map((device) => (
                            <DeviceCard key={device.deviceid} device={device} openDevice={openDevice} />
                        ))}
                    </div>
                </>
            )}
        </main>
    );
}
