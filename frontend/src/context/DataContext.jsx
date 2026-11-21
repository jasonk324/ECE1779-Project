
import React, { createContext, useContext, useState } from 'react';

const DataContext = createContext();

export function useData() {
  return useContext(DataContext);
}

export function DataProvider({ children }) {

  // Simulation Configuration
  const [gridSize, setGridSize] = useState({
    rows: 10,
    columns: 10
  });

  // Current Session
  const [session, setSession] = useState({
    id: 'SIM-0001',
    status: 'Active',
    startTime: null,
    endTime: null
  });

  // Registered / Active Agents
  const [agents, setAgents] = useState([
    { id: 'AG-001', username: 'agent1', x: 2, y: 1 },
    { id: 'AG-002', username: 'agent2', x: 5, y: 3 },
    { id: 'AG-003', username: 'agent3', x: 7, y: 6 },
    { id: 'AG-004', username: 'agent4', x: 3, y: 8 }
  ]);

  // Agent Movement History
  const [movements, setMovements] = useState([]);

  // API / Data Loading State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Shared Context Values
  const value = {
    gridSize,
    setGridSize,

    session,
    setSession,

    agents,
    setAgents,

    movements,
    setMovements,

    loading,
    setLoading,

    error,
    setError
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}
