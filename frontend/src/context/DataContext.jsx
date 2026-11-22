import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./AuthContext";

const DataContext = createContext(null);
const MIN_GRID_SIZE = 10;
const EMPTY_SENSOR = { sensorname: "", unit: "r", unitname: "" };
const INITIAL_SIMULATION_FORM = {
  deviceid: "sim-device",
  devicename: "Simulated device",
  ismobile: true,
  positionx: 2,
  positiony: 3,
  updateintervalseconds: 1,
  copies: 1,
  sensors: [
    { sensorname: "Temperature", unit: "r", unitname: "Celsius" },
    { sensorname: "Humidity", unit: "r", unitname: "%" },
  ],
};

function toSimulationConfig(form) {
  return {
    deviceid: form.deviceid.trim(),
    devicename: form.devicename.trim(),
    ismobile: form.ismobile,
    positionx: Number(form.positionx),
    positiony: Number(form.positiony),
    updateintervalseconds: Number(form.updateintervalseconds),
    sensors: form.sensors.map((sensor) => ({
      sensorname: sensor.sensorname.trim(),
      unit: sensor.unit,
      ...(sensor.unitname.trim() && { unitname: sensor.unitname.trim() }),
    })),
  };
}

const movementDirections = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export function useData() {
  return useContext(DataContext);
}

export function DataProvider({ children }) {
  const { loggedIn, authLoading, currentUser } = useAuth();
  const userId = currentUser?.id ?? null;

  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const sessionId = selectedSession?.userId === userId ? selectedSession.id : null;

  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [movementError, setMovementError] = useState(null);
  const [movingDevices, setMovingDevices] = useState({});
  const [boardHeight, setBoardHeight] = useState(null);
  const [boardElement, setBoardElement] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState("disconnected");

  // Simulation form, simulation list, and device-detail state live centrally here.
  const [simulationForm, setSimulationForm] = useState(INITIAL_SIMULATION_FORM);
  const [simulationSubmitting, setSimulationSubmitting] = useState(false);
  const [simulationFormError, setSimulationFormError] = useState(null);
  const [simulations, setSimulations] = useState(null);
  const [simulationsError, setSimulationsError] = useState(null);
  const [activeDeviceId, setActiveDeviceIdState] = useState(null);
  const [selectedSensor, setSelectedSensor] = useState("");
  const [deviceReadings, setDeviceReadings] = useState(null);
  const [deviceReadingsError, setDeviceReadingsError] = useState(null);
  const [deviceMovements, setDeviceMovements] = useState(null);
  const [deviceMovementsError, setDeviceMovementsError] = useState(null);

  // Load only the simulation sessions owned by the authenticated user.
  useEffect(() => {
    let cancelled = false;

    setSessions([]);
    setSelectedSession(null);
    setDevices([]);
    setLoading(true);
    setError(null);
    setMovementError(null);
    setMovingDevices({});
    setSimulationForm(INITIAL_SIMULATION_FORM);
    setSimulationSubmitting(false);
    setSimulationFormError(null);
    setSimulations(null);
    setSimulationsError(null);
    setActiveDeviceIdState(null);
    setSelectedSensor("");
    setDeviceReadings(null);
    setDeviceReadingsError(null);
    setDeviceMovements(null);
    setDeviceMovementsError(null);

    if (authLoading) return () => { cancelled = true; };

    if (!loggedIn || !userId) {
      setLoading(false);
      setSessionsLoading(false);
      setConnectionStatus("disconnected");
      return () => { cancelled = true; };
    }

    async function loadSessions() {
      setSessionsLoading(true);
      try {
        const response = await fetch("/api/sessions", {
          credentials: "include",
        });
        const data = await response.json().catch(() => []);

        if (!response.ok) {
          throw new Error(data.error || `Session request failed (${response.status})`);
        }

        if (cancelled) return;

        const userSessions = Array.isArray(data) ? data : [];
        setSessions(userSessions);

        const defaultSession = userSessions.find(
          (session) => session.name === "Default Session"
        ) || userSessions[0];

        if (defaultSession) {
          setSelectedSession({ id: defaultSession.id, userId });
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      } finally {
        if (!cancelled) setSessionsLoading(false);
      }
    }

    loadSessions();
    return () => { cancelled = true; };
  }, [authLoading, loggedIn, userId]);

  const selectSession = useCallback((nextSessionId) => {
    const session = sessions.find((item) => String(item.id) === String(nextSessionId));
    if (!session || !userId) return;

    setDevices([]);
    setLoading(true);
    setError(null);
    setMovementError(null);
    setMovingDevices({});
    setDeviceReadings(null);
    setDeviceReadingsError(null);
    setDeviceMovements(null);
    setDeviceMovementsError(null);
    setSelectedSession({ id: session.id, userId });
  }, [sessions, userId]);

  const fetchDevices = useCallback(async () => {
    if (authLoading || !loggedIn || !sessionId) return false;

    try {
      const response = await fetch(`/api/devices?sessionid=${encodeURIComponent(sessionId)}`, {
        credentials: "include",
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Request failed (${response.status})`);
      }

      setDevices(Array.isArray(data) ? data : []);
      setError(null);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [authLoading, loggedIn, sessionId]);

  // Connect to live updates only after the user's own session is selected.
  useEffect(() => {
    if (authLoading || !loggedIn || !sessionId) {
      setConnectionStatus("disconnected");
      return;
    }

    let socket;
    let reconnectTimer;
    let reconnectDelay = 1000;
    let disposed = false;

    async function connect() {
      if (disposed) return;
      setConnectionStatus("connecting");

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/ws`);

      socket.onopen = () => {
        if (disposed) return socket.close();
        reconnectDelay = 1000;
        setConnectionStatus("connected");
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (Number(message.sessionid) !== Number(sessionId)) return;

          if (message.type === "sensor_reading") {
            setDevices((current) =>
              current.map((device) =>
                device.deviceid === message.deviceid
                  ? {
                      ...device,
                      sensors: (device.sensors || []).map((sensor) =>
                        sensor.sensorname === message.sensorname
                          ? {
                              ...sensor,
                              value: message.value,
                              recorded_at: message.recorded_at,
                            }
                          : sensor
                      ),
                    }
                  : device
              )
            );
          }

          if (message.type === "device_registered") {
            setDevices((current) => {
              const existing = current.some(
                (device) => device.deviceid === message.device.deviceid
              );

              if (existing) {
                return current.map((device) =>
                  device.deviceid === message.device.deviceid
                    ? { ...device, ...message.device }
                    : device
                );
              }

              return [...current, {
                ...message.device,
                username: currentUser?.username ?? "",
              }].sort((a, b) => a.deviceid.localeCompare(b.deviceid));
            });
          }

          if (message.type === "device_moved") {
            setDevices((current) => current.map((device) =>
              device.deviceid === message.deviceid
                ? {
                    ...device,
                    positionx: message.positionx,
                    positiony: message.positiony,
                  }
                : device
            ));
          }
        } catch (err) {
          console.error("Invalid WebSocket message:", err);
        }
      };

      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (disposed) return;
        setConnectionStatus("disconnected");
        reconnectTimer = setTimeout(async () => {
          if (disposed) return;
          await fetchDevices();
          if (!disposed) connect();
        }, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      };
    }

    async function initialize() {
      await fetchDevices();
      if (!disposed) connect();
    }

    initialize();
    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [authLoading, loggedIn, sessionId, fetchDevices]);

  useEffect(() => {
    if (!boardElement) return;
    const updateHeight = () => setBoardHeight(boardElement.getBoundingClientRect().height);
    const observer = new ResizeObserver(updateHeight);
    observer.observe(boardElement);
    updateHeight();
    return () => observer.disconnect();
  }, [boardElement]);

  const setBoardElementRef = useCallback((element) => setBoardElement(element), []);

  const getPosition = useCallback((device) => ({
    x: Number(device.positionx) || 0,
    y: Number(device.positiony) || 0,
  }), []);

  const moveDevice = useCallback(async (deviceId, direction) => {
    const device = devices.find((item) => item.deviceid === deviceId);
    const change = movementDirections[direction];
    if (!device || !device.ismobile || !change || movingDevices[deviceId] || !sessionId) return;

    const nextX = (Number(device.positionx) || 0) + change.dx;
    const nextY = (Number(device.positiony) || 0) + change.dy;
    if (nextX < 0 || nextY < 0) return;

    setMovingDevices((current) => ({ ...current, [deviceId]: true }));
    setMovementError(null);

    try {
      const response = await fetch(
        `/api/devices/${encodeURIComponent(deviceId)}/position?sessionid=${encodeURIComponent(sessionId)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ positionx: nextX, positiony: nextY }),
        }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Movement failed (${response.status})`);

      setDevices((current) => current.map((item) => item.deviceid === deviceId
        ? { ...item, positionx: result.positionx ?? nextX, positiony: result.positiony ?? nextY }
        : item
      ));
    } catch (err) {
      setMovementError(`${device.devicename}: ${err.message}`);
    } finally {
      setMovingDevices((current) => ({ ...current, [deviceId]: false }));
    }
  }, [devices, movingDevices, sessionId]);

  const setSimulationField = useCallback((field, value) => {
    setSimulationForm((current) => ({ ...current, [field]: value }));
  }, []);

  const setSimulationSensorField = useCallback((index, field, value) => {
    setSimulationForm((current) => ({
      ...current,
      sensors: current.sensors.map((sensor, sensorIndex) =>
        sensorIndex === index ? { ...sensor, [field]: value } : sensor
      ),
    }));
  }, []);

  const addSimulationSensor = useCallback(() => {
    setSimulationForm((current) => ({
      ...current,
      sensors: [...current.sensors, { ...EMPTY_SENSOR }],
    }));
  }, []);

  const removeSimulationSensor = useCallback((index) => {
    setSimulationForm((current) => ({
      ...current,
      sensors: current.sensors.length > 1
        ? current.sensors.filter((_, sensorIndex) => sensorIndex !== index)
        : current.sensors,
    }));
  }, []);

  const fetchSimulations = useCallback(async () => {
    if (!loggedIn || !sessionId) return false;
    try {
      const response = await fetch(
        `/api/simulations?sessionid=${encodeURIComponent(sessionId)}`,
        { credentials: "include" }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      setSimulations(Array.isArray(data) ? data : []);
      setSimulationsError(null);
      return true;
    } catch (err) {
      setSimulationsError(err.message);
      return false;
    }
  }, [loggedIn, sessionId]);

  useEffect(() => {
    let cancelled = false;
    if (!loggedIn || !sessionId) {
      setSimulations(null);
      setSimulationsError(null);
      return undefined;
    }

    async function load() {
      try {
        const response = await fetch(
          `/api/simulations?sessionid=${encodeURIComponent(sessionId)}`,
          { credentials: "include" }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
        if (!cancelled) {
          setSimulations(Array.isArray(data) ? data : []);
          setSimulationsError(null);
        }
      } catch (err) {
        if (!cancelled) setSimulationsError(err.message);
      }
    }

    setSimulations(null);
    setSimulationsError(null);
    load();
    const timer = setInterval(load, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [loggedIn, sessionId]);

  const startSimulation = useCallback(async (event) => {
    event?.preventDefault();
    setSimulationSubmitting(true);
    setSimulationFormError(null);

    const x = Number(simulationForm.positionx);
    const y = Number(simulationForm.positiony);
    if (!Number.isInteger(x) || x < 0 || !Number.isInteger(y) || y < 0) {
      setSimulationFormError("Initial X and Y positions must be non-negative integers.");
      setSimulationSubmitting(false);
      return;
    }

    try {
      if (!sessionId) throw new Error("Select a simulation session before starting a simulation.");
      const response = await fetch("/api/simulations", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionid: Number(sessionId),
          copies: Number(simulationForm.copies),
          config: toSimulationConfig(simulationForm),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      await fetchSimulations();
    } catch (err) {
      setSimulationFormError(err.message);
    } finally {
      setSimulationSubmitting(false);
    }
  }, [simulationForm, sessionId, fetchSimulations]);

  const stopSimulation = useCallback(async (simulationId) => {
    setSimulationFormError(null);
    try {
      if (!sessionId) throw new Error("No simulation session is selected.");
      const response = await fetch(
        `/api/simulations/${encodeURIComponent(simulationId)}?sessionid=${encodeURIComponent(sessionId)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (response.status !== 204) {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      }
      await fetchSimulations();
    } catch (err) {
      setSimulationFormError(err.message);
    }
  }, [sessionId, fetchSimulations]);

  const downloadSimulationConfig = useCallback(() => {
    const config = toSimulationConfig(simulationForm);
    config.sensors = config.sensors.map((sensor, index) => ({
      ...sensor,
      readbuffer: `output/path${index + 1}`,
      regex: ".*",
    }));
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(config, null, 4)], { type: "application/json" })
    );
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: "config.json",
    });
    link.click();
    URL.revokeObjectURL(url);
  }, [simulationForm]);

  const setActiveDeviceId = useCallback((deviceId) => {
    setActiveDeviceIdState(deviceId);
    setSelectedSensor("");
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!loggedIn || !sessionId || !activeDeviceId) {
      setDeviceReadings(null);
      setDeviceReadingsError(null);
      return undefined;
    }

    async function loadReadings() {
      const params = new URLSearchParams({ sessionid: String(sessionId), limit: "500" });
      if (selectedSensor) params.set("sensor", selectedSensor);
      try {
        const response = await fetch(
          `/api/devices/${encodeURIComponent(activeDeviceId)}/readings?${params}`,
          { credentials: "include" }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
        if (!cancelled) {
          setDeviceReadings(Array.isArray(data) ? data : []);
          setDeviceReadingsError(null);
        }
      } catch (err) {
        if (!cancelled) setDeviceReadingsError(err.message);
      }
    }

    setDeviceReadings(null);
    setDeviceReadingsError(null);
    loadReadings();
    const timer = setInterval(loadReadings, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [loggedIn, sessionId, activeDeviceId, selectedSensor]);

  // Load movement history for the currently selected device.
  useEffect(() => {
    let cancelled = false;
    if (!loggedIn || !sessionId || !activeDeviceId) {
      setDeviceMovements(null);
      setDeviceMovementsError(null);
      return undefined;
    }

    async function loadMovements() {
      const params = new URLSearchParams({ sessionid: String(sessionId), limit: "100" });
      try {
        const response = await fetch(
          `/api/devices/${encodeURIComponent(activeDeviceId)}/movements?${params}`,
          { credentials: "include" }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
        if (!cancelled) {
          setDeviceMovements(Array.isArray(data) ? data : []);
          setDeviceMovementsError(null);
        }
      } catch (err) {
        if (!cancelled) setDeviceMovementsError(err.message);
      }
    }

    setDeviceMovements(null);
    setDeviceMovementsError(null);
    loadMovements();
    const timer = setInterval(loadMovements, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [loggedIn, sessionId, activeDeviceId]);

  const gridSize = useMemo(() => {
    const maxX = devices.reduce((max, device) => Math.max(max, Number(device.positionx) || 0), MIN_GRID_SIZE - 1);
    const maxY = devices.reduce((max, device) => Math.max(max, Number(device.positiony) || 0), MIN_GRID_SIZE - 1);
    return { columns: maxX + 1, rows: maxY + 1 };
  }, [devices]);

  const value = {
    sessions,
    sessionsLoading,
    sessionId,
    selectSession,
    devices,
    setDevices,
    loading,
    error,
    movementError,
    setMovementError,
    movingDevices,
    moveDevice,
    getPosition,
    gridSize,
    boardHeight,
    setBoardElementRef,
    fetchDevices,
    connectionStatus,
    simulationForm,
    setSimulationField,
    setSimulationSensorField,
    addSimulationSensor,
    removeSimulationSensor,
    simulationSubmitting,
    simulationFormError,
    simulations,
    simulationsError,
    startSimulation,
    stopSimulation,
    downloadSimulationConfig,
    activeDeviceId,
    setActiveDeviceId,
    selectedSensor,
    setSelectedSensor,
    deviceReadings,
    deviceReadingsError,
    deviceMovements,
    deviceMovementsError,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}