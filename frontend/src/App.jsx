
import { useEffect, useState } from "react";
import "./App.css";

function App() {
  const [telemetry, setTelemetry] = useState(null);
  const [error, setError] = useState(null);

  // Retrieve telemetry from the Express API every second
  useEffect(() => {
    const fetchTelemetry = async () => {
      try {
        const response = await fetch(
          "http://localhost:3000/telemetry"
        );

        if (!response.ok) {
          throw new Error("Unable to retrieve telemetry");
        }

        const data = await response.json();

        setTelemetry(data);
        setError(null);

      } catch (err) {
        setError(err.message);
      }
    };

    fetchTelemetry();

    const interval = setInterval(fetchTelemetry, 1000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="dashboard">

      <header className="header">
        <div>
          <h1>Cloud Robot Simulation</h1>
          <p>Robot Monitoring Dashboard</p>
        </div>

        <span className="status">
          {error ? "Disconnected" : "Simulation Monitor"}
        </span>
      </header>

      {error && (
        <div className="error">
          Unable to connect to simulation backend.
        </div>
      )}

      {!telemetry && !error && (
        <p>Waiting for simulation data...</p>
      )}

      {telemetry && (
        <>
          <section className="robot-info">
            <h2>{telemetry.robot_id}</h2>
            <span className="running">
              {telemetry.status}
            </span>
          </section>

          <section className="metrics">

            <div className="metric-card">
              <h3>Velocity</h3>
              <p>{telemetry.velocity} m/s</p>
            </div>

            <div className="metric-card">
              <h3>Battery</h3>
              <p>{telemetry.battery}%</p>
            </div>

            <div className="metric-card">
              <h3>Temperature</h3>
              <p>{telemetry.temperature} °C</p>
            </div>

            <div className="metric-card">
              <h3>Simulation Time</h3>
              <p>{telemetry.simulation_time} s</p>
            </div>

          </section>

          <section className="position-card">
            <h2>Robot Position</h2>

            <div className="position-grid">
              <div>
                <span>X</span>
                <strong>{telemetry.position.x.toFixed(2)} m</strong>
              </div>

              <div>
                <span>Y</span>
                <strong>{telemetry.position.y.toFixed(2)} m</strong>
              </div>

              <div>
                <span>Z</span>
                <strong>{telemetry.position.z.toFixed(2)} m</strong>
              </div>
            </div>
          </section>
        </>
      )}

    </div>
  );
}

export default App;
