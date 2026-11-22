
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const DataContext = createContext(null);

const SESSION_ID = 1;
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
  const [sessionId] = useState(SESSION_ID);
  const [devices, setDevices] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [movementError, setMovementError] = useState(null);
  const [movingDevices, setMovingDevices] = useState({});

  const [boardHeight, setBoardHeight] = useState(null);
  const [boardElement, setBoardElement] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState("connecting");

  // Fetch the initial device list or reconcile state after reconnecting.
  const fetchDevices = useCallback(async () => {
    try {
      const response = await fetch(`/api/devices?sessionid=${sessionId}`);

      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }

      const data = await response.json();

      setDevices(Array.isArray(data) ? data : []);
      setError(null);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  // Establish a persistent WebSocket connection.
  useEffect(() => {
    let socket;
    let reconnectTimer;
    let reconnectDelay = 1000;
    let disposed = false;

    async function connect() {
      if (disposed) return;

      setConnectionStatus("connecting");

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socketUrl = `${protocol}//${window.location.host}/ws`;

      socket = new WebSocket(socketUrl);

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }

        reconnectDelay = 1000;
        setConnectionStatus("connected");
        setError(null);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          // Ignore events belonging to a different session.
          if (Number(message.sessionid) !== sessionId) return;

          if (message.type === "device_moved") {
            setDevices((current) =>
              current.map((device) =>
                device.deviceid === message.deviceid
                  ? {
                      ...device,
                      positionx: message.positionx,
                      positiony: message.positiony,
                    }
                  : device
              )
            );
          }
        } catch (err) {
          console.error("Invalid WebSocket message:", err);
        }
      };

      socket.onerror = () => {
        socket.close();
      };

      socket.onclose = () => {
        if (disposed) return;

        setConnectionStatus("disconnected");

        reconnectTimer = setTimeout(async () => {
          if (disposed) return;

          // Retrieve any changes that happened while disconnected.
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
  }, [fetchDevices, sessionId]);

  // Measure the simulation board to constrain the device panel height.
  useEffect(() => {
    if (!boardElement) return;

    const updateHeight = () => {
      setBoardHeight(boardElement.getBoundingClientRect().height);
    };

    const observer = new ResizeObserver(updateHeight);
    observer.observe(boardElement);
    updateHeight();

    return () => observer.disconnect();
  }, [boardElement]);

  const setBoardElementRef = useCallback((element) => {
    setBoardElement(element);
  }, []);

  const getPosition = useCallback((device) => ({
    x: Number(device.positionx) || 0,
    y: Number(device.positiony) || 0,
  }), []);

  // Send a movement request to the Manager API.
  const moveDevice = useCallback(async (deviceId, direction) => {
    const device = devices.find((item) => item.deviceid === deviceId);
    const change = movementDirections[direction];

    if (!device || !device.ismobile || !change || movingDevices[deviceId]) {
      return;
    }

    const currentX = Number(device.positionx) || 0;
    const currentY = Number(device.positiony) || 0;
    const nextX = currentX + change.dx;
    const nextY = currentY + change.dy;

    if (nextX < 0 || nextY < 0) return;

    setMovingDevices((current) => ({
      ...current,
      [deviceId]: true,
    }));

    setMovementError(null);

    try {
      const response = await fetch(
        `/api/devices/${encodeURIComponent(deviceId)}/position?sessionid=${sessionId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            positionx: nextX,
            positiony: nextY,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || `Movement failed (${response.status})`);
      }

      // The WebSocket event also updates this state.
      // This response update ensures the initiating browser is updated too.
      setDevices((current) =>
        current.map((item) =>
          item.deviceid === deviceId
            ? {
                ...item,
                positionx: result.positionx ?? nextX,
                positiony: result.positiony ?? nextY,
              }
            : item
        )
      );
    } catch (err) {
      setMovementError(`${device.devicename}: ${err.message}`);
    } finally {
      setMovingDevices((current) => ({
        ...current,
        [deviceId]: false,
      }));
    }
  }, [devices, movingDevices, sessionId]);

  const gridSize = useMemo(() => {
    const maxX = devices.reduce(
      (max, device) => Math.max(max, Number(device.positionx) || 0),
      MIN_GRID_SIZE - 1
    );

    const maxY = devices.reduce(
      (max, device) => Math.max(max, Number(device.positiony) || 0),
      MIN_GRID_SIZE - 1
    );

    return {
      columns: maxX + 1,
      rows: maxY + 1,
    };
  }, [devices]);

  const value = {
    sessionId,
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

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}
