# Backend

## Overview

The backend is split into two Node.js services that have different responsibilities:

1. **Manager API (`manager.js`)** — the main application server. It handles user-facing HTTP requests, authentication, database access, and WebSocket connections.
2. **Simulator (`simulator.js`)** — generates simulated devices and sensor readings. It does not connect directly to PostgreSQL; it sends registration and telemetry requests to the manager over internal HTTP endpoints.

PostgreSQL is the persistent database used by the manager.

## Folder structure

```text
backend/
├── src/
│   ├── db/
│   │   └── pool.js                 # PostgreSQL connection pool
│   ├── middleware/
│   │   └── auth.js                 # User and simulator-service authentication
│   ├── routes/
│   │   ├── auth.js                 # Registration, login, logout and user session routes
│   │   ├── sessions.js             # Simulation session endpoints
│   │   ├── devices.js              # Device and device-reading endpoints
│   │   ├── simulations.js          # Authenticated proxy to the simulator service
│   │   └── internal.js             # Internal simulator registration/telemetry endpoints
│   ├── services/
│   │   ├── deviceService.js        # Device registration and device operations
│   │   ├── sessionService.js       # Session lookup and ownership checks
│   │   ├── telemetryService.js     # Reading validation and database storage
│   │   └── validation.js           # Shared request validation
│   ├── manager.js                  # Main Express API and WebSocket server
│   └── simulator.js                # Independent simulation process
├── db/
│   └── init.sql                    # PostgreSQL schema/initialization
├── Dockerfile
└── package.json
```

## Why the backend is split this way

### Manager API

`manager.js` creates the Express application, connects the route modules, configures request handling, and hosts the WebSocket server.

The route files define the HTTP endpoints. They delegate database/business operations to the service files so the route handlers do not need to contain all SQL and validation logic.

The manager also authenticates WebSocket connections using the same session cookie used by the REST API. Connected sockets are associated with a user so updates can be sent to that user's connected clients.

### Routes

- `auth.js` handles account registration, login, logout, and authentication-related requests.
- `sessions.js` handles the user's simulation sessions.
- `devices.js` handles device queries, position updates, and reading queries.
- `simulations.js` receives authenticated simulation requests from the frontend, verifies session ownership, and forwards them to the simulator service.
- `internal.js` exposes manager endpoints used by the simulator to register devices and submit readings. These routes require the simulator service token rather than a browser login.

### Services

The service files contain operations shared by route handlers:

- `deviceService.js` contains device registration and related device operations.
- `sessionService.js` resolves sessions and checks that they belong to the authenticated user.
- `telemetryService.js` validates and stores sensor readings.
- `validation.js` contains shared input validation helpers.

### Simulator service

`simulator.js` validates a simulation configuration, creates the requested number of simulated device IDs, registers devices with the manager, and schedules sensor-reading generation.

The simulator sends requests to the manager using the internal service token. The manager is responsible for database writes, so the simulator does not need PostgreSQL credentials.

Active simulation objects and their timers are held in the simulator process's memory. Registered device information and telemetry are persisted by the manager in PostgreSQL.

### Database connection

`db/pool.js` creates the PostgreSQL connection pool used by the manager. The initial schema is in `backend/db/init.sql` and is mounted into the PostgreSQL container by Docker Compose when the database volume is first initialized.

## Run with Docker Compose

The recommended way to start the backend and its database locally is through the root Compose file. Run this command from the repository root:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up --build
```

This starts:

- `db` — PostgreSQL
- `api` — manager API on port `3000`
- `simulator` — simulation service on internal port `4000`
- `frontend` — Nginx frontend on port `8080`

The manager waits for PostgreSQL to pass its health check. The simulator waits for the manager API to pass its health check.

Useful URLs:

- Manager health: http://localhost:3000/health
- Frontend: http://localhost:8080

To run only the database and backend services (for example, while running Vite separately):

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up --build -d db api simulator
```

To stop the Compose services, run from the repository root:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml down
```

PostgreSQL uses the named `ece1779_postgres_data` volume. `docker compose down` preserves that volume; `docker compose down -v` deletes it and should only be used when you intentionally want to reset the local database.

## Run Node processes directly (optional)

The backend package defines:

```bash
npm start
npm run start:simulator
npm run check
```

Run these commands from `backend/`. Direct execution requires PostgreSQL and the simulator's manager API URL, service token, and database environment variables to be configured. For that reason, Docker Compose is the simpler local startup path.

## Configuration

The Compose file supplies the service configuration, including:

- PostgreSQL host, port, database, username, and password
- `SIMULATOR_URL` for the manager to reach the simulator
- `API_URL` for the simulator to reach the manager
- `SIMULATOR_SERVICE_TOKEN` shared by the manager and simulator
- `ALLOWED_ORIGINS` for the manager's browser-origin checks

The Compose file includes local fallback credentials for convenience. Replace them with strong local development values in `.env` and do not commit that file.
