
import React, { useState } from 'react';
import { useData } from '../context/DataContext';

const DeviceRobot = () => {
  const { agents, moveAgent } = useData();

  const [selectedAgent, setSelectedAgent] = useState(
    agents[0]?.id || ''
  );

  const agent = agents.find(
    agent => agent.id === selectedAgent
  );

  const handleMove = (direction) => {
    moveAgent(selectedAgent, direction);
  };

  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="mb-6 text-2xl font-bold">Device Control</h1>

        {/* Agent Selection */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Select Device
          </label>

          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3"
          >
            {agents.map(agent => (
              <option key={agent.id} value={agent.id}>
                {agent.username} ({agent.id})
              </option>
            ))}
          </select>
        </div>

        {agent ? (
          <>
            {/* Current Position */}
            <div className="mb-6 rounded-lg bg-slate-50 p-4">
              <h2 className="mb-2 font-semibold">Current Position</h2>
              <p className="text-slate-600">
                X: {agent.x} | Y: {agent.y}
              </p>
            </div>

            {/* Movement Controls */}
            <div className="mx-auto grid max-w-xs grid-cols-3 gap-3">
              <div />
              <button
                onClick={() => handleMove('up')}
                className="rounded-lg bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700"
              >
                ↑
              </button>
              <div />

              <button
                onClick={() => handleMove('left')}
                className="rounded-lg bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700"
              >
                ←
              </button>
              <div className="flex items-center justify-center text-sm font-medium text-slate-500">
                Move
              </div>
              <button
                onClick={() => handleMove('right')}
                className="rounded-lg bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700"
              >
                →
              </button>

              <div />
              <button
                onClick={() => handleMove('down')}
                className="rounded-lg bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700"
              >
                ↓
              </button>
              <div />
            </div>
          </>
        ) : (
          <p className="text-slate-500">No devices available.</p>
        )}
      </div>
    </main>
  );
};

export default DeviceRobot;
