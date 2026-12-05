## Technical Stack 

The application uses a containerized architecture orchestrated by DigitalOcean Kubernetes (DOKS) on cloud and locally with Minikube. Each applicaion component runs independently within their own Kubernetes workload communicate with Kubernetes Services. The frontend provides the user interface made with React.js, while the Manager API made with express.js cordinates all functionalities related to user visualization and interactions, managing interactions with other backend components and the database. 

The following diagram illustrates the main communication paths:

```mermaid
flowchart TB
    U[User Browser]
    LB[DigitalOcean LoadBalancer]
    UI[Frontend - Nginx]
    API[Manager API]
    SIM[Simulator]
    MQTT[Mosquitto MQTT Broker]
    ING[Ingester Replicas]
    DB[(PostgreSQL)]
    PROM[Prometheus]

    U -->|HTTP :80| LB
    LB --> UI
    UI -->|REST API / WebSocket :3000| API

    API -->|HTTP :4000| SIM
    API -->|MQTT :1883| MQTT
    API -->|SQL :5432| DB

    SIM -->|HTTP :3000| API
    SIM -->|MQTT :1883| MQTT

    MQTT -->|Shared MQTT Subscription| ING
    ING -->|SQL :5432| DB
    ING -->|User Events| MQTT
    MQTT -->|Live Events| API

    PROM -.->|Scrape /metrics/prometheus| API
    PROM -.->|Scrape /metrics/prometheus| ING
    PROM -.->|Scrape /metrics/prometheus| SIM
```
The primary telemety flow of data within this architecture is made to service data collection from the devices and make it easily accessible to the user, this is done as follow:

1. **Simulated device** from Simulator sends data to the MQTT broker
2. **MQTT Broker** handles delegation to a specific ingestor pod 
3. **Ingestor** handles data delivery to the PostgreSQL database
4. **PostgreSQL** initiates a MQTT event to notify the manager API 
5. **Manager API** detects the change and users websockets to notify frontend 
6. **Frontend** recieves update from the manager to display the change in data

This flow helps decouple the data ingestion flow from the manager so that data ingestion can be easily **scaled indepedently** of the manager's adminstrative services for the user interface. This  Each of the services are made available using the following internal endpoints:

| Component | Container Image | Kubernetes Workload | Service Type | Internal Endpoint |
|---|---|---|---|---|
| Frontend | `ece1779-api:ui-2.0` | Deployment | LoadBalancer | `ui:80` |
| Manager API | `ece1779-api:2.1` | Deployment | ClusterIP | `api:3000` |
| Simulator | `ece1779-api:2.0` | Deployment | ClusterIP | `simulator:4000` |
| Ingester | `ece1779-api:2.0` | Deployment (2–8 replicas) | No Service | Pod IP:`5000` |
| PostgreSQL | `postgres:17` | StatefulSet | ClusterIP | `postgres:5432` |
| MQTT Broker | `eclipse-mosquitto:2` | Deployment | ClusterIP | `mqtt:1883` |
| Prometheus | `prom/prometheus:v3.13.5` | Deployment | ClusterIP | `prometheus:9090` |

The only `LoadBalencer` service type is the frontend to be accessible to end users whereas the rest are `ClusterIP` as they are only meant to be accessible internally within Kubernetes. The frontend's Nginx server proxies for `api` and `ws` (for **web socket** endpoints) request the internal Manager API at `api:3000` to allow the users within the browser to interact with and view information from the backend components. 

When creating the images for each each docker component, Manager API, Simulator and Simulator share the same `ece177-api` backend image when built, although within this image different Node.js endpoints are still executed separtely. This is to avoid creating separate iamges that share all the same application dependencies. As well, mentioned in the table the **persistent database** PostgreSQL uses a StatefulSet and a DigitalOcean Block Storage PVC, allowing the database to retain its state independently of individual Pod lifecycles.

### Component Specifics 

#### Manager API

The Manager API endpoint handles all user interactive functionalities and its endpoints are documented in the following table:

| HTTP | Endpoint | Authentication | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a new user account |
| `POST` | `/api/auth/login` | Public | Authenticate and create a user session |
| `POST` | `/api/auth/logout` | Session | Invalidate the current session |
| `GET` | `/api/auth/me` | Session | Retrieve the authenticated user |
| `GET` | `/api/sessions` | Session | Retrieve the user's simulation sessions |
| `POST` | `/api/devices/register` | Session | Register a device |
| `GET` | `/api/devices?sessionid={id}` | Session | Retrieve devices belonging to a session |
| `POST` | `/api/devices/{deviceid}/readings` | Session | Submit sensor readings through HTTP |
| `GET` | `/api/devices/{deviceid}/readings` | Session | Retrieve historical sensor readings |
| `GET` | `/api/simulations` | Session | Retrieve active simulations |
| `POST` | `/api/simulations` | Session | Start a device simulation |
| `DELETE` | `/api/simulations/{id}` | Session | Stop a device simulation |
| `GET` | `/api/system` | Session | Retrieve system monitoring information |
| `GET` | `/api/system/retention` | Session | Retrieve telemetry retention settings |
| `PUT` | `/api/system/retention` | Retention administrator | Update telemetry retention settings |
| `GET` | `/health` | API and database health check |
| `GET` | `/metrics/prometheus` | Exposes API metrics for Prometheus |

#### Simulator Service

The simulator is responsible for generating virtual devices with the Manager API (which also validating that the request has a `SIMULATOR_SERVICE_TOKEN`) and publishing its simulated sensor reading through the the MQTT broker. The following endpoints are documented in the following table:

| HTTP Method | Endpoint | Authentication | Description |
|---|---|---|---|
| `GET` | `/simulations` | Internal service token | Retrieve active simulations |
| `POST` | `/simulations` | Internal service token | Create and start a simulation |
| `DELETE` | `/simulations/{id}` | Internal service token | Stop a running simulation |
| `GET` | `/health` | Public within service | Simulator health check |
| `GET` | `/metrics/prometheus` | Internal monitoring | Expose simulator metrics |

#### MQTT Broker 

The Mostquitto provides MQTT messaging between simulated devices, ingestors and Manager API. The following endpoints it supports are documented below:

| MQTT Topic | Publisher | Subscriber | Purpose |
|---|---|---|---|
| `devices/{sessionId}/{deviceId}/telemetry` | Devices / Simulator | Ingester replicas | Transmit sensor readings |
| `$share/ingesters/devices/+/+/telemetry` | MQTT broker | Ingester replicas | Distribute telemetry across workers |
| `ingestion/initialize` | Manager API | Ingester replicas | Verify ingestion readiness |
| `ingestion/ready/{requestId}` | Ingester | Manager API | Respond to readiness requests |
| `events/users/{userId}` | Ingester | Manager API | Deliver user-specific live events |
| `metrics/{role}/{instanceId}` | Backend services | Monitoring services | Publish service statistics |

#### Ingestor Service

The ingestor processes incoming request to the MQTT broker to store data into PostgreSQL. Each replica exposes a light weight endpoint for health monitoring which are documented in the following table:

| HTTP Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Checks MQTT connectivity and worker availability |
| `GET` | `/metrics` | Returns ingestion statistics in JSON format |
| `GET` | `/metrics/prometheus` | Exposes ingestion metrics for Prometheus |

#### Prometheus 

Prometheus provides infrastructure metrics for the Manager API, Simulator, and Ingester services. Discovered Post labelled `api`, `ingester`, and `simulator` will be scraped at the allocated interval and provide visibility into performance, telemetry and resource utiliaztion.

| Configuration | Value |
|---|---|
| Kubernetes Service | `prometheus` |
| Internal hostname | `prometheus` |
| Port | `9090` |
| Image | `prom/prometheus:v3.13.5` |
| Scrape interval | 15 seconds |
| Metrics endpoint | `/metrics/prometheus` |
| Discovery mechanism | Kubernetes Pod service discovery |
| Retention | 24 hours / 256 MB |

#### Client Application 

TODO - Abdi

#### PostgreSQL Database Scheme

The application uses PostgreSQL to maintain relational data persistence across users, simulation sessions, devices, and sensor telemetry. The database schema is defined in `backend/db/init.sql` and automatically initialized when PostgreSQL starts with an empty data directory. The summary of each table is documented in the following table:

| Table | Primary Key | Foreign Keys | Purpose |
|---|---|---|---|
| `users` | `id` | — | Stores registered user accounts and hashed passwords. |
| `sessions` | `id` | `user_id → users.id` | Stores user-owned simulation sessions, including their status and timestamps. |
| `devices` | `id` | `session_id → sessions.id` | Stores device configurations, floor coordinates, and telemetry update intervals. |
| `sensor_info` | `id` | `device_id → devices.id` | Defines the sensors associated with each device, including their data types and measurement units. |
| `sensor_readings` | `id` | `sensor_id → sensor_info.id` | Stores historical sensor readings, timestamps, event identifiers, and JSON-formatted values. |
| `auth_sessions` | `id` | `user_id → users.id` | Stores hashed authentication tokens and their expiration timestamps. |
