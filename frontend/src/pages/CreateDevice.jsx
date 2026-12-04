import { useData } from "../context/DataContext";
import { CreateForm } from "../components/CreateForm";
import { DeviceList } from "../components/DeviceList";

export function CreateDevice({ onNotification }) {
  const { sessionId } = useData();

  return (
    <main className="mx-auto w-full max-w-screen-2xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Simulate devices</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure a virtual device. The simulator registers each copy with the API, then publishes its readings over MQTT.
        </p>
        {!sessionId && (
          <p className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
            Select a simulation session before starting a simulation.
          </p>
        )}
      </header>

      <CreateForm onNotification={onNotification} />
      <DeviceList />
    </main>
  );
}
