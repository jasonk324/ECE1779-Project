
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
  const initialAgents = [
    { id: 'AG-001', username: 'agent1', x: 2, y: 1 },
    { id: 'AG-002', username: 'agent2', x: 5, y: 3 },
    { id: 'AG-003', username: 'agent3', x: 7, y: 6 },
    { id: 'AG-004', username: 'agent4', x: 3, y: 8 }
  ];

  const [agents, setAgents] = useState(initialAgents);

  // Agent Movement History
  const [movements, setMovements] = useState([]);

  // API / Data Loading State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Move an Agent
  const moveAgent = (agentId, direction) => {
    const movement = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 }
    };

    const change = movement[direction];
    const agent = agents.find(agent => agent.id === agentId);

    if (!change || !agent) return;

    const newX = agent.x + change.x;
    const newY = agent.y + change.y;

    // Prevent movement outside the board
    if (
      newX < 0 ||
      newX >= gridSize.columns ||
      newY < 0 ||
      newY >= gridSize.rows
    ) return;

    setAgents(currentAgents =>
      currentAgents.map(current =>
        current.id === agentId
          ? { ...current, x: newX, y: newY }
          : current
      )
    );

    // Record Movement
    setMovements(currentMovements => [
      ...currentMovements,
      {
        agentId,
        direction,
        previousX: agent.x,
        previousY: agent.y,
        newX,
        newY,
        timestamp: new Date().toISOString()
      }
    ]);
  };

  // Add a New Agent
  const addAgent = (username, x = 0, y = 0) => {
    const nextId = agents.reduce((max, agent) => {
      const number = Number(agent.id.replace('AG-', ''));
      return Math.max(max, number);
    }, 0) + 1;

    const newAgent = {
      id: `AG-${String(nextId).padStart(3, '0')}`,
      username,
      x,
      y
    };

    setAgents(currentAgents => [...currentAgents, newAgent]);
  };

  // Remove an Agent
  const removeAgent = (agentId) => {
    setAgents(currentAgents =>
      currentAgents.filter(agent => agent.id !== agentId)
    );
  };

  // Reset Agents
  const resetAgents = () => {
    setAgents(initialAgents);
    setMovements([]);
  };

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
    setError,
    moveAgent,
    addAgent,
    removeAgent,
    resetAgents
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}
