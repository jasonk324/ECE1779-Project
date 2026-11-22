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

          if (message.type === "device_moved") {
            setDevices((current) => current.map((device) =>
              device.deviceid === message.deviceid
                ? { ...device, positionx: message.positionx, positiony: message.positiony }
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
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
