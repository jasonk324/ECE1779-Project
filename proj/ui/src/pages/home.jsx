
import { useData } from "../context/DataContext";
import { Simulated_Env } from "../components/simulated_env";
import { Device_Grid } from "../components/device_grid";

function Home() {
  const { sessionId, devices } = useData();

  const mobileCount = devices.filter((device) => device.ismobile).length;
  const staticCount = devices.length - mobileCount;

  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6">
      {/* Session information */}
      <header className="mb-6">
        <p className="text-sm font-medium text-slate-500">
          Simulation Environment
        </p>

        <h1 className="text-2xl font-bold text-slate-900">
          Session {sessionId}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {devices.length} devices · {mobileCount} mobile · {staticCount} static
        </p>
      </header>

      {/* Simulation board and device information */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(360px,1fr)]">
        <Simulated_Env />
        <Device_Grid />
      </div>
    </main>
  );
}

export { Home };
