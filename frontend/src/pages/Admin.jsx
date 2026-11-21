
import React, { useState } from 'react';
import { useData } from '../context/DataContext';

const Admin = () => {
  const {
    agents,
    session,
    addAgent,
    removeAgent,
    resetAgents
  } = useData();

  const [username, setUsername] = useState('');

  const handleAddAgent = (e) => {
    e.preventDefault();

    if (!username.trim()) return;

    addAgent(username.trim());
    setUsername('');
  };

  return (
    <main className="mx-auto max-w-6xl p-6">
      <h1 className="mb-6 text-2xl font-bold">Admin Dashboard</h1>

      {/* Session Information */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-500">Current Session</p>
        <h2 className="text-xl font-bold">{session.id}</h2>
      </div>

      {/* Add Agent */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold">Add Device</h2>

        <form onSubmit={handleAddAgent} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter device name"
            className="flex-1 rounded-lg border border-slate-300 p-3"
          />

          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Add Device
          </button>
        </form>
      </div>

      {/* Agent Management */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Registered Devices ({agents.length})
          </h2>

          <button
            onClick={resetAgents}
            className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-300"
          >
            Reset Agents
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="p-3">Device ID</th>
                <th className="p-3">Device Name</th>
                <th className="p-3">X Position</th>
                <th className="p-3">Y Position</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>

            <tbody>
              {agents.map(agent => (
                <tr key={agent.id} className="border-b border-slate-100">
                  <td className="p-3 font-medium">{agent.id}</td>
                  <td className="p-3">{agent.username}</td>
                  <td className="p-3">{agent.x}</td>
                  <td className="p-3">{agent.y}</td>
                  <td className="p-3">
                    <button
                      onClick={() => removeAgent(agent.id)}
                      className="font-medium text-red-600 hover:text-red-800"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}

              {agents.length === 0 && (
                <tr>
                  <td colSpan="5" className="p-4 text-center text-slate-500">
                    No devices registered.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
};

export default Admin;
