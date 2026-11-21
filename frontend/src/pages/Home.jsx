import React from 'react';
import { useData } from '../context/DataContext';

const Home = () => {
  const { gridSize, session, agents } = useData();

  return (
    <main className="mx-auto max-w-6xl p-6">
      {/* Session ID */}
      <div className="mb-6">
        <p className="text-sm font-medium text-slate-500">Session ID</p>
        <h2 className="text-2xl font-bold text-slate-900">{session.id}</h2>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Simulation Board */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <h2 className="mb-4 text-lg font-semibold">Simulation Board</h2>

          <div
            className="grid overflow-hidden rounded-lg border border-slate-300"
            style={{
              gridTemplateColumns: `repeat(${gridSize.columns}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${gridSize.rows}, minmax(0, 1fr))`
            }}
          >
            {Array.from({ length: gridSize.rows * gridSize.columns }).map((_, index) => {
              const x = index % gridSize.columns;
              const y = Math.floor(index / gridSize.columns);
              const cellAgents = agents.filter(
                agent => agent.x === x && agent.y === y
              );

              return (
                <div
                  key={index}
                  className="relative flex aspect-square items-center justify-center border border-slate-200 bg-slate-50"
                >
                  {cellAgents.map(agent => (
                    <div
                      key={agent.id}
                      title={agent.username}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white"
                    >
                      {agent.id.slice(-1)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {/* Device Legend */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-lg font-semibold">Devices</h2>

          <div className="space-y-3">
            {agents.map(agent => (
              <div key={agent.id} className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                  {agent.id.slice(-1)}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {agent.username}
                  </p>
                  <p className="text-xs text-slate-500">{agent.id}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
};

export default Home;