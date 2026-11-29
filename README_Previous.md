# Robotics Simulation Data Management Platform

## Current architecture

This project is a web-based platform for creating simulated devices, collecting their sensor readings, and viewing device activity by user and simulation session.

The application currently has four main runtime parts:

1. **Frontend** — React, React Router, and Vite. It provides the user interface and calls the backend through `/api` requests. It receives live updates through `/ws`.
2. **API / manager service** — Node.js and Express. It handles authentication, sessions, device operations, telemetry persistence, and WebSocket connections.
3. **Simulator service** — A separate Node.js and Express process. It creates simulated device instances, registers them with the API, and periodically generates sensor readings.
4. **PostgreSQL** — Stores user accounts, authentication sessions, simulation sessions, devices, sensor definitions, and readings.

Docker Compose runs these services together for local integration. The frontend can also be run separately with Vite during development.

## Architecture and data flow

```text
Browser (React / Vite)
  |  HTTP: /api/*
  |  WebSocket: /ws
  v
API / Manager (Express)
  |                    \
  | SQL                  \ HTTP + internal service token
  v                        v
PostgreSQL             Simulator (Express)
                           |
                           | generates readings
                           v
                       API internal endpoints
                           |
                           v
                       PostgreSQL
```

### Creating a simulation

1. A signed-in user enters a device configuration in the frontend.
2. The frontend sends the configuration to `POST /api/simulations`.
3. The manager authenticates the user, checks that the requested session belongs to that user, and forwards the request to the simulator.
4. The simulator registers the generated device or devices through an internal manager endpoint.
5. The simulator periodically generates readings and sends them to the manager's internal telemetry endpoint.
6. The manager validates and stores the readings in PostgreSQL.

### Viewing devices and readings

- The frontend requests sessions, devices, and readings from the manager's REST API.
- The manager uses the authenticated user and selected session to scope database queries.
- The frontend opens an authenticated WebSocket connection at `/ws` for live events such as device movement and incoming telemetry.
- PostgreSQL is the persistent source of truth for application data.

## Repository layout

```text
.
├── frontend/                 # React application and Nginx configuration
│   ├── src/
│   │   ├── components/       # Reusable interface components
│   │   ├── context/          # Shared authentication and application state
│   │   ├── lib/              # Small frontend helpers
│   │   └── pages/            # Route-level pages
│   ├── Dockerfile
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── db/               # PostgreSQL connection pool
│   │   ├── middleware/       # Authentication and service checks
│   │   ├── routes/           # HTTP route definitions
│   │   ├── services/         # Database/business operations
│   │   ├── manager.js        # Main API and WebSocket server
│   │   └── simulator.js      # Device simulation service
│   ├── db/                   # Database initialization SQL
│   ├── Dockerfile
│   └── package.json
├── infrastructure/
│   ├── compose/              # Local Docker Compose configuration
│   └── kubernetes/           # Kubernetes manifests
└── client/                   # Separate Python client files
```

## Run the complete application with Docker Compose

Run these commands from the repository root:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up --build
```

This builds and starts PostgreSQL, the API manager, the simulator, and the Nginx-served frontend.

- Frontend: http://localhost:8080
- API: http://localhost:3000
- API health check: http://localhost:3000/health

The Compose file supplies local fallback values for `POSTGRES_PASSWORD` and `SIMULATOR_SERVICE_TOKEN` if they are not set. Those fallback values are for local development only. Use strong values in your local `.env` file and do not commit `.env` to Git.

To stop the stack:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml down
```

The PostgreSQL data is stored in the named `ece1779_postgres_data` volume. Do not add `-v` to the `down` command unless you intentionally want to delete the local database volume.

## Run the frontend with Vite

For frontend development with hot reload, start the database and backend services in one terminal:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up -d db api simulator
```

Then, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Vite serves the frontend at http://localhost:5173 and proxies `/api` and `/ws` to the manager on port `3000`.

## Notes

- `infrastructure/compose/compose.yaml` is the current local multi-service startup definition.
- Kubernetes manifests are kept under `infrastructure/kubernetes/`; review their image names, secrets, storage settings, and service configuration before using them in a cluster.
- The simulator keeps its active simulation runtime state in memory. PostgreSQL persists registered devices and their readings, but a simulator process restart does not restore its in-memory simulation timers.
- The `client/` directory contains a separate Python client. It is not one of the services started by the current Docker Compose file.

