# Frontend

## Overview

The frontend is a React application built with Vite. React Router handles page navigation, and the application uses context providers to share authentication and application data between pages and components.

The frontend does not connect directly to PostgreSQL or to the simulator service. It communicates with the manager API using HTTP requests under `/api` and receives live events over the `/ws` WebSocket endpoint.

## Folder structure

```text
frontend/
├── src/
│   ├── components/
│   │   ├── CreateForm.jsx          # Device/simulation configuration form
│   │   ├── DeviceGrid.jsx          # Grid representation of devices
│   │   ├── DeviceList.jsx          # Device list UI
│   │   ├── HomeDeviceWidget.jsx    # Device summary and controls on Home
│   │   ├── HomeEnv.jsx             # Home environment section
│   │   └── Navbar.jsx              # Main navigation
│   ├── context/
│   │   ├── AuthContext.jsx         # Login state and authenticated user
│   │   ├── DataContext.jsx         # Shared sessions, devices, simulation and readings state
│   │   └── DigitalOceanContext.jsx # DigitalOcean-related shared state
│   ├── lib/
│   │   └── api.js                  # Value/time formatting helpers (and a polling hook)
│   ├── pages/
│   │   ├── Home.jsx                # Main environment/dashboard page
│   │   ├── CreateDevice.jsx        # Create/configure a simulated device
│   │   ├── Devices.jsx             # All devices for the selected session
│   │   ├── Device.jsx              # Selected device details and readings
│   │   ├── Login.jsx               # Login page
│   │   └── Register.jsx            # Registration page
│   ├── App.jsx                     # Routes and application providers/layout
│   ├── main.jsx                    # React entry point
│   └── index.css                   # Global styles
├── index.html
├── package.json
├── vite.config.js
├── nginx.compose.conf
└── Dockerfile
```

## How the frontend is organized

### Pages

Files in `src/pages/` represent route-level screens. They coordinate the page layout and use components for UI sections that are reused or substantial enough to keep separate.

- `Home.jsx` is the main environment view.
- `CreateDevice.jsx` hosts the device/simulation creation workflow and uses `CreateForm`.
- `Devices.jsx` lists devices in the currently selected session.
- `Device.jsx` shows one device and its recent readings.
- `Login.jsx` and `Register.jsx` handle account access.

### Components

Files in `src/components/` contain interface pieces used by pages. For example, `HomeDeviceWidget` displays a device summary and movement controls, while `CreateForm` contains the simulation configuration inputs.

### Context

- `AuthContext.jsx` owns authentication state and the current user.
- `DataContext.jsx` owns shared application data: sessions, selected session, devices, movement state, simulation form values, simulation status, selected device/sensor, and device readings. Pages and components access these values through `useData()` rather than keeping duplicate copies of application state locally.
- `DigitalOceanContext.jsx` contains the DigitalOcean-related context.

### `lib/api.js`

Despite its filename, this file currently does not contain the frontend's API request layer. The components/pages make their `fetch()` calls directly. `api.js` is still imported by `HomeDeviceWidget.jsx`, `Device.jsx`, and `Devices.jsx` for the `formatValue()` and `formatTime()` helpers.

It also exports `usePolling()`, but the current frontend source does not import or use that hook. The file therefore still has value for formatting, while `usePolling()` is currently unused. A future cleanup could rename the file to something like `format.js` and remove the unused hook, but that is not required to run the app.

## Run locally with Vite

The frontend expects the manager API to be available at `http://127.0.0.1:3000`. The Vite configuration proxies `/api` and `/ws` to that address.

First, from the repository root, start PostgreSQL, the manager API, and the simulator:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml up -d db api simulator
```

Then open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally http://localhost:5173).

Stop the backend services from the repository root with:

```bash
docker compose --env-file .env -f infrastructure/compose/compose.yaml down
```

## Build the frontend

From the `frontend/` directory:

```bash
npm run build
```

Vite writes the production build to `frontend/dist/`. To preview that build locally:

```bash
npm run preview
```

## Frontend in Docker

The frontend Dockerfile builds the Vite application and copies the production files into Nginx. The Compose configuration serves it at http://localhost:8080 and proxies API/WebSocket traffic to the manager service.
