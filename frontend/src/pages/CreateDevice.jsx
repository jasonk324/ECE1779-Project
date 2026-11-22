import { useData } from "../context/DataContext";
import { CreateForm } from "../components/CreateForm";
import { DeviceList } from "../components/DeviceList";

export function CreateDevice() {
  const { sessionId } = useData();

  return (
    <main className="max-w-[1600px] mx-auto w-full max-w-7xl p-6">
      <h1 className="text-2xl font-bold text-slate-900">Create a device</h1>
      <p className="muted">Configure a virtual device. The simulator registers it with the API and starts publishing telemetry.</p>
      {!sessionId && <p className="error">Select a simulation session before starting a simulation.</p>}
      <div className="mt-6">
        <CreateForm />
      </div>
      <h1 className="text-2xl font-bold text-slate-900">Device Summary</h1>
      <p className="muted">All generated devices will appear here.</p>
      <div>
        <DeviceList />
      </div>
    </main>
  );
}
