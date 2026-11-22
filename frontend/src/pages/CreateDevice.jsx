import { useData } from "../context/DataContext";
import { CreateForm } from "../components/CreateForm";
import { DeviceList } from "../components/DeviceList";

export function CreateDevice() {
  const { sessionId } = useData();

  return (
    <main className="page">
      <h1>Create a device</h1>
      <p className="muted">
        Configure a virtual device. The simulator registers it with the API and starts publishing telemetry.
      </p>
      {!sessionId && <p className="error">Select a simulation session before starting a simulation.</p>}
      <CreateForm />
      <DeviceList />
    </main>
  );
}
