# Backend

## 1. Overview

The backend is built using **Node.js, Express.js, PostgreSQL, and an MQTT broker (Mosquitto)**. It is divided into three separate services:

1. **Manager (`manager.js`)** – The main backend API. It handles authentication, user sessions, device registration, device movement, database queries for the frontend, and WebSocket communication.
2. **Ingester (`ingester.js`)** – Ingestion workers that receive sensor readings from the MQTT broker and store them in PostgreSQL. Run several replicas: the broker load-balances messages across them with an MQTT shared subscription.
3. **Simulator (`simulator.js`)** – Generates simulated devices. Each device registers through the Manager over HTTP, then publishes its sensor readings to the MQTT broker.

PostgreSQL is the persistent database used to store user accounts, sessions, devices, sensor information, sensor readings, and device movement history.

The Manager is the central point of communication for the frontend. Sensor readings do not pass through the Manager: devices publish them to MQTT and the ingesters store them, so ingestion can be scaled independently by adding ingester replicas.

## 2. Backend Structure

```text
backend/
├── db/
│   └── init.sql
│
├── src/
│   ├── db/
│   │   └── pool.js
│   │
│   ├── middleware/
│   │   └── auth.js
│   │
│   ├── routes/
│   │   ├── auth.js
│   │   ├── sessions.js
│   │   ├── devices.js
│   │   ├── simulations.js
│   │   └── internal.js
│   │
│   ├── services/
│   │   ├── deviceService.js
│   │   ├── sessionService.js
│   │   ├── telemetryService.js
│   │   └── validation.js
│   │
│   ├── mqtt/
│   │   ├── mqtt.js
│   │   └── liveEvents.js
│   │
│   ├── manager.js
│   ├── ingester.js
│   └── simulator.js
│
├── Dockerfile
└── package.json
```

### Main Application Files

| File | Responsibility |
|---|---|
| `manager.js` | Starts the main Express API, registers routes, manages WebSocket connections, and coordinates backend operations. |
| `ingester.js` | Ingestion worker: consumes telemetry from MQTT (shared subscription), stores it in PostgreSQL, and publishes live events. Exposes `/health` and `/metrics` on port `5000`. |
| `simulator.js` | Generates simulated devices and periodically publishes their sensor readings over MQTT. |
| `mqtt/mqtt.js` | Shared MQTT topics and the ingester readiness handshake used during device registration. |
| `mqtt/liveEvents.js` | Lets each Manager replica forward ingester events to its own WebSocket clients. |
| `db/pool.js` | Creates and manages the PostgreSQL connection pool. |
| `middleware/auth.js` | Handles authentication cookies, session validation, token hashing, and simulator service authentication. |

### Routes

The routes directory separates the API endpoints according to their responsibilities.

| File | Responsibility |
|---|---|
| `auth.js` | User registration, login, logout, and authentication checks. |
| `sessions.js` | Retrieves sessions belonging to the authenticated user. |
| `devices.js` | Device registration, device information, sensor readings, movement, and movement history. |
| `simulations.js` | Forwards simulation requests from the frontend to the Simulator service. |
| `internal.js` | Handles internal requests from the Simulator, including device registration and sensor data ingestion. |

### Services

The services directory contains reusable backend operations that are called by the route handlers.

| File | Responsibility |
|---|---|
| `deviceService.js` | Validates and registers devices in PostgreSQL, including their sensor configurations. |
| `sessionService.js` | Resolves and verifies that a session belongs to a particular user. |
| `telemetryService.js` | Validates incoming sensor readings and stores them in PostgreSQL. |
| `validation.js` | Contains validation rules for device IDs, session IDs, sensor types, and telemetry data. |

### Database

`db/init.sql` defines the PostgreSQL database schema.

The database currently contains the following tables:

- `users` – User account information and password hashes.
- `auth_sessions` – Authentication sessions and token expiration.
- `sessions` – Simulation sessions associated with individual users.
- `devices` – Registered devices and their configurations.
- `sensor_info` – Sensor definitions associated with devices.
- `sensor_readings` – Historical sensor readings and timestamps.
- `movement_history` – Historical device movement information.

The database schema is automatically initialized when the PostgreSQL container is created for the first time.

---

## 3. API Endpoints

The main API is exposed through the Manager service on port `3000`.

The endpoints are organized into the following groups.

### 3.1 Authentication

Base path: `/api/auth`

Authentication uses an HTTP-only cookie named `sid`. The cookie is issued when a user logs in and is used to authenticate subsequent requests.

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Not required | Creates a new user account and automatically creates a Default Session. |
| POST | `/api/auth/login` | Not required | Authenticates a user and creates an authentication session. |
| POST | `/api/auth/logout` | Not required | Invalidates the current authentication session and clears the authentication cookie. |
| GET | `/api/auth/me` | Required | Checks whether the current user is authenticated and returns their account information. |

**Registration request:**

```json
{
  "username": "example",
  "password": "password123"
}
```

**Login request:**

```json
{
  "username": "example",
  "password": "password123"
}
```

Passwords are hashed using bcrypt before being stored in PostgreSQL. Authentication tokens are stored as hashes in the `auth_sessions` table.

### 3.2 Sessions

Base path: `/api/sessions`

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| GET | `/api/sessions` | Required | Retrieves all simulation sessions belonging to the authenticated user. |

The response includes the session ID, name, status, creation timestamp, start time, and end time.

The session ID is used by the device and simulation endpoints to associate devices and their collected data with a particular session.

### 3.3 Devices

Base path: `/api/devices`

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/api/devices/register` | Required | Registers a device and its sensor configuration. |
| GET | `/api/devices?sessionid={id}` | Required | Retrieves all devices belonging to a particular session, including their latest sensor readings. |
| POST | `/api/devices/:deviceid/readings` | Required | Receives sensor readings from an authenticated external device client. |
| GET | `/api/devices/:deviceid/readings` | Required | Retrieves historical sensor readings for a particular device. |
| PATCH | `/api/devices/:deviceid/position?sessionid={id}` | Required | Updates the position of a mobile device and records its movement history. |
| GET | `/api/devices/:deviceid/movements` | Required | Retrieves the movement history of a particular device. |

**Device registration request:**

```json
{
  "sessionid": 1,
  "deviceid": "robot_01",
  "devicename": "Robot 1",
  "ismobile": true,
  "positionx": 2,
  "positiony": 3,
  "updateintervalseconds": 1,
  "sensors": [
    {
      "sensorname": "Temperature",
      "unit": "r",
      "unitname": "Celsius"
    }
  ]
}
```

**Sensor readings request:**

```json
{
  "sessionid": 1,
  "readings": [
    {
      "sensorname": "Temperature",
      "event_id": "550e8400-e29b-41d4-a716-446655440000",
      "recorded_at": "2026-11-22T12:00:00.000Z",
      "value": 25.5
    }
  ]
}
```

The readings endpoint accepts up to 500 readings per request. Each reading has a unique event ID to prevent duplicate records from being inserted.

**Device movement request:**

```json
{
  "positionx": 3,
  "positiony": 3
}
```

Movement is restricted to mobile devices. Successful movements are stored in `movement_history` and broadcast to connected users through WebSockets.

**Optional query parameters:**

- `sessionid` – Identifies the session associated with the device.
- `sensor` – Filters historical readings by sensor name.
- `limit` – Limits the number of returned readings or movement records. The maximum is 1,000.

### 3.4 Simulations

Base path: `/api/simulations`

These endpoints allow the frontend to interact with the Simulator service through the Manager.

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/api/simulations` | Required | Starts a new simulation using the supplied device configuration. |
| GET | `/api/simulations?sessionid={id}` | Required | Retrieves the running simulations associated with a particular session. |
| DELETE | `/api/simulations/:id?sessionid={id}` | Required | Stops and removes a running simulation. |

**Simulation creation request:**

```json
{
  "sessionid": 1,
  "copies": 10,
  "config": {
    "deviceid": "robot",
    "devicename": "Simulated Robot",
    "ismobile": true,
    "positionx": 2,
    "positiony": 3,
    "updateintervalseconds": 1,
    "sensors": [
      {
        "sensorname": "Temperature",
        "unit": "r",
        "unitname": "Celsius"
      }
    ]
  }
}
```

The Manager verifies that the requested session belongs to the authenticated user before forwarding the request to the Simulator.

The Simulator creates the requested number of devices, registers them through the Manager, and begins generating sensor readings at the configured update interval.

The simulation response includes its ID, session ID, status, configuration, number of copies, registration progress, successful readings, failed readings, target data rate, and start time.

### 3.5 Internal Endpoints

These endpoints are intended for communication between the Simulator and Manager. They are not intended to be called directly by the frontend.

They are protected using the `x-simulator-token` HTTP header.

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/api/registerclient` | Simulator service token | Registers a simulated device and its sensor configuration. |
| POST | `/api/internal/devices/:deviceid/readings` | Simulator service token | HTTP fallback for storing readings. The Simulator now publishes readings over MQTT instead. |

The Simulator uses these endpoints to communicate with the Manager without requiring an individual user authentication cookie.

The Manager validates the incoming data, checks device ownership and session associations where applicable, stores the information in PostgreSQL, and broadcasts relevant updates.

### 3.6 Health and Compatibility Endpoints

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| GET | `/health` | Not required | Checks that the Manager is running and can communicate with PostgreSQL. |
| GET | `/api/click` | Not required | Lightweight compatibility endpoint that returns a simple API response. |

The Simulator also exposes its own `GET /health` endpoint on port `4000` for container health checks.

---

## 4. WebSocket Communication

The Manager also maintains a WebSocket endpoint:

`ws://localhost:3000/ws`

The WebSocket connection uses the same HTTP-only authentication cookie as the REST API.

Once authenticated, the connection is associated with the user's account. The Manager broadcasts relevant events only to WebSocket connections belonging to that user.

The following events are currently supported:

| Event | Description |
|---|---|
| `device_registered` | Broadcast when a new device is registered. |
| `sensor_reading` | Broadcast when new sensor readings are successfully inserted. |
| `device_moved` | Broadcast when a mobile device changes position. |

WebSockets provide real-time updates to connected clients without requiring the frontend to continuously request the latest information.

PostgreSQL remains the persistent source of truth. The frontend can retrieve the latest state through the REST API if it disconnects and misses an event.

---

## 5. How the Backend Services Work Together

The backend uses two separate services to distinguish between application management and device simulation.

### Manager

The Manager is responsible for:

- Handling frontend HTTP requests.
- Authenticating users and validating access to their sessions.
- Managing device registration and movement.
- Communicating with PostgreSQL.
- Storing sensor readings.
- Managing WebSocket connections and broadcasting events.
- Forwarding simulation requests to the Simulator.

### Simulator

The Simulator is responsible for:

- Creating simulated devices.
- Generating sensor values based on their configured data types.
- Sending device registration requests to the Manager.
- Periodically publishing sensor readings to the MQTT broker (one connection per simulated device).
- Tracking simulation progress and stopping simulation timers when requested.

The Simulator does not connect directly to PostgreSQL. Registration goes through the Manager; readings go through MQTT to the ingesters.

### MQTT Telemetry Pipeline

Registration (`POST /api/devices/register` or the internal `POST /api/registerclient`) stores the device and then performs a readiness handshake with the ingesters over MQTT. The response includes the MQTT details the device should publish to:

```json
{ "deviceid": "device-001", "sessionid": 1,
  "mqtt": { "endpoint": "mqtt://localhost:1883", "topic": "devices/1/device-001/telemetry", "qos": 1 } }
```

| Topic | Publisher | Subscriber | Payload |
|---|---|---|---|
| `devices/<sessionId>/<deviceId>/telemetry` | Devices / Simulator | Ingesters (`$share/ingesters/...`) | `{ "readings": [ ... ] }` (same format as the HTTP readings endpoint) |
| `ingestion/initialize` → `ingestion/ready/<uuid>` | Manager → Ingester | Ingester → Manager | Readiness handshake during registration |
| `events/users/<userId>` | Ingesters | Manager replicas with that user's WebSocket open | WebSocket event (e.g. `sensor_reading`) |

- **Load balancing:** the shared subscription delivers each telemetry message to exactly one ingester.
- **Reliability:** an ingester acknowledges a message only after its readings are committed. If PostgreSQL is unavailable it keeps retrying, so the broker holds the backlog. Duplicate deliveries are ignored through the `(sensor_id, event_id)` unique constraint.
- **Graceful shutdown:** on `SIGTERM` an ingester unsubscribes, finishes in-flight messages, then exits, so scaling down does not drop readings.
- **Live updates across replicas:** each Manager replica subscribes to `events/users/<userId>` only while that user has a WebSocket open on it, so dashboards update no matter which replica they are connected to.

### Data Flow

```text
   Frontend ──HTTP / WebSocket──▶ Manager ──▶ PostgreSQL (queries, registration, movement)
                                     ▲
                                     │ live events (MQTT)
   Simulator / devices ──MQTT──▶ Mosquitto ──▶ Ingester × N ──▶ PostgreSQL (sensor readings)
           │                                (shared subscription)
           └──HTTP registration──▶ Manager
```

This separation allows the Manager, Ingesters, and Simulator to be developed, deployed, and scaled independently. Scale ingestion locally with `docker compose up -d --scale ingester=N`; in Kubernetes the `ingester` HorizontalPodAutoscaler scales it on CPU.

**Current implementation note:** Simulation runtime information, including active simulation timers and progress counters, is stored in the Simulator's memory. PostgreSQL stores the registered devices and generated sensor readings. Consequently, restarting the Simulator stops its active simulations, and its in-memory simulation list is not persistent.

---

## 6. Running the Backend

The backend is containerized using Docker and Docker Compose.

The Compose configuration is located at:

`infrastructure/compose/compose.yaml`

It defines four services:

| Service | Responsibility | Port |
|---|---|---|
| `db` | PostgreSQL database | 5432 (internal) |
| `api` | Manager Express API | 3000 |
| `simulator` | Device simulation service | 4000 (internal) |
| `frontend` | Nginx frontend | 8080 |

### Prerequisites

- Docker Desktop
- Docker Compose
- A configured `.env` file in the project root

The `.env` file should define the following values:

```env
POSTGRES_PASSWORD=your_database_password
SIMULATOR_SERVICE_TOKEN=your_random_service_token
```

The database password must match the existing PostgreSQL volume credentials. Changing the environment variable does not automatically change the password of an already initialized database.

### Start the Backend

From the project root, run:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up --build db api simulator
```

This builds the backend image and starts PostgreSQL, the Manager, and Simulator services.

To start the entire application, including the frontend, run:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up --build
```

### Check Running Containers

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml ps
```

### View Logs

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml logs -f api
```

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml logs -f simulator
```

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml logs -f db
```

### Stop the Services

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml down
```

The PostgreSQL data is stored in a named Docker volume called `ece1779_postgres_data`. Stopping the containers does not delete the database records.

To remove the database volume as well, Docker Compose supports:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml down -v
```

**Warning:** This deletes the persistent PostgreSQL data.

---

## 7. Development

The backend uses ES modules and defines the following npm scripts in `package.json`:

| Command | Description |
|---|---|
| `npm start` | Starts the Manager service. |
| `npm run start:simulator` | Starts the Simulator service. |
| `npm run check` | Runs Node.js syntax checks on the Manager and Simulator entry points. |

For local development, PostgreSQL must be running and the required database environment variables must be configured.

The backend Dockerfile is used to build both the Manager and Simulator images. Docker Compose starts each service using its respective entry point.