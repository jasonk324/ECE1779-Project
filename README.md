# Device Floor Plan Data Congregation 

> **Course:** ECE1779 – Introduction to Cloud Computing (Fall 2026)  
> **Deployment:** DigitalOcean Kubernetes (DOKS)  
> **Live application:** [http://152.42.144.238/](http://152.42.144.238/)

---

## Team Information

| Team member | Student number | Preferred email |
|---|---|---|
| **[Team Member 1]** | [Student number] | [Active email address] |
| **[Team Member 2]** | [Student number] | [Active email address] |
| **Jason Khuu** | 500972154 | jason.khuu@mail.utoronto.ca |

---

## Motivation

Workplace environments such as hospitals and warehouses are examples of institutions that depend on a wide variety of interconnected devices and use software platforms to monitor and manage their operations. However, the range of devices can be developed by different manufacturers and can operate independently of each other. As a result, there is a lack of a unified view of the workplace layout that captures all the relevant real-time information that workers need to effectively do their work. One method some will try to correct this is purchasing all equipment from a single manufacturer that may offer a unified solution, but this method is not always practical given different equipment requirements and existing infrastructure. Therefore, there is a need for a centralized platform that is capable of integrating data from a range of different systems and being monitored through a single interface. 

---

## Objectives

The objective of this project is to address this issue by developing a cloud-based data management platform capable of ingesting and consolidating real-time data from independent systems. A virtualized version of the workplace environment will be created to demonstrate an example workplace floor plan and the existing devices throughout the space collecting information. By centralizing the data intake and presentation of the information, this provides consumers of the information a simplified method to monitor the floor they are responsible for and to react sooner and more efficiently. 

---

## Technical Stack 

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

---

## Features

### Core Features

#### 1. Virtual Floor Plan and Device Visualization 

The dashboard provides a visualized representation of a workplace floor where registered devices are displayed according to their allocated X and Y coordinates. Users can view device locations, identify multiple devices in the same position and click on a device to see its specific data. This is presented next to a summary panel containing the real-time telemetry of each device. 

#### 2. Device Simulation and Workload Generation

A built-in simulation page provides users a method to specify virtual devices and generate hypothetical values for the purpose of testing the platform's functionality at scale. Users can configure sensor-specific information, update intervals and the number of devices, up to 2000 at a time. The simulator will publish its readings from the respective devices through MQTT to demonstrate a practical example of the platform's data ingestion pipeline for different numbers of devices and workloads. 

#### 3. Client Application 

TODO - Abdi 

#### 4. Sensor Telemetry Collection and Historical Data

Aside from viewing only the real-time metrics of a device, a user can also view the historic data of an individual device. All incoming data that passes through the MQTT data ingestors is stored within a PostgreSQL database, which can be presented back to the user in the form of a trend graph or tabular format. 

#### 5. System Monitoring and Data Management 

The platform includes a dedicated system monitoring dashboard that provides visibility into the health and activity of all the backend components. The user can inspect database connectivity, ingestor quantity and utilization, manager and simulator health, message processing rates, processing latency and resource utilization. Additionally, the data retention policy is displayed to show how long historical sensor readings are stored, with an automatic clean-up that runs every 10 minutes and deletes readings older than 24 hours by default (required for submission purposes, otherwise the database on DigitalOcean would get full quickly).

### Advanced Features

#### 1. Security Enhancements (Account Registration and Authentication)

Users can register their own accounts, and all devices and telemetry data will be directly tied to that user's credentials. When passwords are created, they are hashed using `bcrypt` before being stored in the database, and a successful login creates a 7-day `sid` cookie whose token is stored as a hash in the `auth_sessions` table so that the session can be verified without the original token. All incoming requests get validated against the `auth_sessions` table, and logging out clears the saved cookie. Similarly, browser pages are protected such that without logging in, a user cannot access any of the browser pages containing telemetry.

#### 2. Real-Time Functionality

The dashboard contains real-time synchronization with the database through WebSockets so that all information collected from the MQTT ingestors is reflected in real time. Simulated devices publish their sensor readings to the MQTT broker using `devices/{sessionID}/{deviceID}/telemetry`, and the telemetry is stored in PostgreSQL. During this flow, the ingestors publish events that the manager forwards to the authenticated WebSocket connection. This way, newly registered devices can display their real-time information without polling the database or refreshing the page.


#### 3. Auto-scaling and High Availability 

Kubernetes Horizontal Pod Autoscaling (HPA) was used to dynamically change the number of ingestor replicas based on CPU utilization. The ingestors are initially deployed with 2 replicas, and as the number of devices increases, the MQTT broker load balances between them. Once 70% CPU utilization is reached, a new ingestor is created to support the incoming telemetry.

---

## User Guide

Open the application at http://152.42.144.238/

### 1. Register and Login

The initial page of the application will be the login page. New users click "Create an Account" and enter their account credentials. 

![Login](project-images/Login.png) 

![Create Account](project-images/CreateAccount.png)

Once authenticated, users will be redirected to the home page. 

### 2. Home and Floor View

The home page provides the session ID assigned to that user's information, a 2D visualization of the floor plan layout showing where devices are positioned, and a summary of the live telemetry for each device. Using the persistent navigation bar, the user can toggle between different pages.

![Home Page](project-images/Home.png)

### 3. Simulate Device

Using the "Simulate" button within the navigation bar, devices can be configured based on:

- **Device ID**: Unique identifier for the device
- **Device Name**: Reference name
- **(X, Y) Position**: Position on the floor plan
- **Update Interval**: How often sensor information will be retrieved 
- **Number of Copies**: How many copies of the device to simulate
- **Sensor Configuration**: Select the specific sensor reading, data type and units.

The bottom of the page also summarizes the existing sets of devices that have been created and some high-level summary metrics associated with them. 

![Simulate](project-images/Simulate.png)

### 4. Browse Devices

All the individual devices that are connected can be reviewed in the "Devices" tab:

![Devices](project-images/Devices.png)

By clicking on a row item for a device, a specific telemetry page for that device will be displayed. This screen contains all static and dynamic information on the device, including the live telemetry being received and the health of the connection. The following image displays the static information summary along with the live metrics received from the system using WebSockets.

![Device1](project-images/Device1.png)

The following section of the page captures the trend data of the historic metrics information, plotted using polled data instead of WebSockets since trend visualization is less latency-sensitive. Further below, the same page also contains the same information in tabular format.

![Device2](project-images/Device2.png)

### 5. Monitor System Information

Opening the "System" page on the navigation bar will show the latency, API activity, active ingestors and their load share, and database storage information.

![System1](project-images/System1.png)

Further down the page the user can also review the health of the additional backend components such as the manager, simulator and PostgreSQL.

![System2](project-images/System2.png)

---

## Development Guide 

There were three notable component workflows in the development process:

1. **Frontend & Backend:** When developing the frontend and backend separately from each other. 
2. **Full Project Docker Compose:** Building the project all together. 
3. **Minikube:** Converting the project into image format to deploy locally before putting it onto the cloud.

|                         | Workflow 1: Docker Backend + Local Frontend | Workflow 2: Full Docker Compose | Workflow 3: Full Minikube |
|-------------------------|---------------------------------------------|---------------------------------|---------------------------|
| **Frontend**            | Local Vite                                  | Docker                          | Kubernetes                |
| **API**                 | Docker                                      | Docker                          | Kubernetes                |
| **Simulator**           | Docker                                      | Docker                          | Kubernetes                |
| **Ingester**            | Docker                                      | Docker                          | Kubernetes                |
| **PostgreSQL**          | Docker                                      | Docker                          | Kubernetes                |
| **MQTT**                | Docker                                      | Docker                          | Kubernetes                |
| **Hot reload**          | Yes, frontend                               | No                              | No                        |
| **Orchestration**       | Docker Compose                              | Docker Compose                  | Kubernetes                |
| **HPA**                 | No                                          | No                              | Yes                       |
| **Persistent storage**  | Docker volume                               | Docker volume                   | Kubernetes PVC            |


`
Note: The following section is written and validated using the Windows operating system. On Linux / Mac, instructions can vary slightly. 
`

### Workflow 1: Frontend & Backend Locally 

During the development stages, it was practically easier to segment the frontend and backend. As a result, the backend was able to form a black box around the endpoints, and by defining these components, the frontend would only need to call the accurate port location and could be developed mostly independently. To run the backend in detached mode (containers running in the background), the `-d` flag was used with all containers excluding the frontend:

```
docker compose -f infrastructure/compose/compose.yaml up --build -d db mqtt ingester api simulator
```

Afterwards, a separate terminal could be used to set up the React project in development mode. This could be done by first navigating into the `frontend` folder:

```
cd frontend
```

Installing the correct Node.js dependencies using the existing `package.json`:

```
npm install 
```

Then the frontend server could be started using:

```
npm run dev
```

Using this, the server is accessible from [http://localhost:5173](http://localhost:5173 "Hover text"). This frontend server is capable of connecting with Docker due to the `frontend/vite.config.js` file, which contains a proxy to communicate with the Express.js backend service at [http://localhost:3000](http://localhost:3000 "Hover text"). That way, the frontend code is capable of defining generic endpoints for APIs, and specific ports do not need to be updated throughout the project when using Docker Compose or minikube. When specific backend components needed to be updated, this was performed using:

```
docker compose -f infrastructure/compose/compose.yaml up --build -d {SERVICE_NAME}
```

### Workflow 2: Full Project Docker Compose Locally

After the frontend and backend were in a satisfactory state, they were tested together by building the entire project at once and running all components inside Docker:

```
docker compose -f infrastructure/compose/compose.yaml up --build
```

From the browser, the frontend should then be accessible using [http://localhost:8080](http://localhost:8080 "Hover text"). Here the internal port changes: instead of using the paths for the frontend defined in `frontend/vite.config.js`, it gets the path from `frontend/nginx.compose.conf`, which points to [http://api:3000](http://api:3000 "Hover text"). These services can then be monitored using:

```
docker compose -f infrastructure/compose/compose.yaml ps
```

Then taken down using:

```
docker compose -f infrastructure/compose/compose.yaml down
```

### Workflow 3: Minikube 

The following section describes the flow to validate Kubernetes locally on the system. After validating and testing locally, the project was then deployed onto DigitalOcean Kubernetes, but during development it was run locally using Minikube. To begin running a Kubernetes cluster locally, the following commands were used:

```
minikube start -p ece1779 --driver=docker --cpus=4 --memory=6g
minikube addons enable metrics-server -p ece1779
```

The first command creates the cluster named `ece1779` using Docker Desktop as the driver with 4 allocated CPU cores and 6 GB of RAM. The second command enables the metrics server to support running HPA. To ensure that metrics-server is enabled, reference `minikube addons list -p ece1779` to verify. The status of the cluster could then be confirmed using `minikube status -p ece1779`. `kubectl` could then be configured to use the context of this cluster and view the `Ready` status:

```
kubectl config use-context ece1779
kubectl get nodes
```

After setting up the cluster, the frontend and backend images could be built from the parent directory of the project using:

```
docker build -t ece1779-api:2.0 -f backend/Dockerfile .
docker build -t ece1779-ui:2.0 -f frontend/Dockerfile .
```

Verifying that the application images were created could be done using `docker images`. The images could then be transferred into minikube using:

```
minikube image load -p ece1779 --overwrite=true ece1779-api:2.0
minikube image load -p ece1779 --overwrite=true ece1779-ui:2.0
```

Verifying that the images were successfully transferred could be done using `minikube image ls -p ece1779`. Afterwards, the images could be deployed locally using the following shell script:

```
bash -x infrastructure/minikube/deploy.sh
```

This script contains all the needed commands to create the project in the correct dependency order. This includes creating the PostgreSQL ConfigMap and then Secret, the simulator authentication secret and the PostgreSQL PVC, deploying the database, deploying all the backend services (MQTT, ingestor, API and simulator), deploying the frontend and lastly Prometheus. The status of each of the pods could be monitored using:

```
kubectl get pods
kubectl get pvc
kubectl get hpa
```

The project could then be quickly tested on Windows and Mac at (http://localhost:8081) using:

```
kubectl port-forward service/ui 8081:80
```

This will validate that the project is working, but to test the LoadBalancer component specifically (since all other services use ClusterIP), the frontend's LoadBalancer can be tested by creating a tunnel to the cluster and opening the available `EXTERNAL-IP`:

```
minikube tunnel -p ece1779
kubectl get svc ui
```

#### Demonstrating Database Persistence

The most effective method 

#### Horizontal Pod Autoscaling (HPA)

`infrastructure/minikube/ingester.yaml` specifies the HPA scaling behavior, which can be reviewed using:

```
kubectl get hpa
kubectl describe hpa ingester
```

To assess this functionality, the simplest method is navigating to the UI, opening the "Simulate" tab and simulating 2000+ devices. Going into the System page afterwards, the system information can be reviewed, and the number of ingestors will gradually increase to accommodate the new device connections as they get created.

## Deployment Information

Live URL on DigitalOcean: http://152.42.144.238/

After validating the application locally with Minikube, the project was deployed onto DigitalOcean Kubernetes (DOKS). Although the majority of the project could be ported over directly, a few modifications, specifically to some of the `.yaml` files in the `/infrastructure` folder, were required. Hence, the simplest solution was to maintain them separately:

- `/infrastructure/minikube`: For local minikube development
- `/infrastructure/digital_ocean_kubernetes`: To deploy to cloud containing minor modifications from the minikube folder

### Authenticating and Initializing DigitalOcean Kubernetes

The initial step to get the project deployed was initializing and authenticating the DigitalOcean CLI. To do this, a personal API token was created in DigitalOcean using Full Access and then initialized using the following:

```
doctl auth init
doctl account get
```

Afterwards, within the DigitalOcean dashboard, a Kubernetes cluster was created and named "ece1779-final-cluster", located in Toronto (TOR1) with 2 virtual CPU cores and 4GB of RAM on Kubernetes version 1.37.2-do.0. The cluster could then be inspected with doctl using:

```
doctl kubernetes cluster list 
doctl kubernetes cluster get ece1779-final-cluster
```

This process provides `doctl` communication with DigitalOcean, but afterwards a separate Kubernetes configuration is needed to allow `kubectl` access to the remote cluster. This was done using:

```
doctl kubernetes cluster kubeconfig save ece1779-final-cluster

# To further verify
kubectl config get-contexts
kubectl config current-context
kubectl get nodes
```

By this point, kubectl was configured with the `do-tor1-ece1779-final-cluster` context, and `get nodes` reported `Ready` status to proceed with deployment.

### Container Registry

Unlike Minikube, the cluster cannot directly access the Docker images that were built locally on the system. Therefore, the DigitalOcean Container Registry (DOCR) was used to host the application images created locally. Navigating into the DigitalOcean dashboard, the container registry section was accessed, and `ece1779-registry` was created using 500MiB of storage (the final images required 170.33MiB). The registry was then authenticated in `doctl` using:

```
doctl registry login 

# To further verify 
doctl registry get 
doctl registry repository list
```

Recall that within the Development Guide section on Minikube, the images for the backend and frontend were built. These can be reviewed using:

```
docker image ls
```

The images could then be tagged and pushed to the remote registry using:

```
docker tag ece1779-api:2.0 registry.digitalocean.com/ece1779-registry/ece1779-api:2.0
docker tag ece1779-ui:2.0 registry.digitalocean.com/ece1779-registry/ece1779-api:ui-2.0
docker push registry.digitalocean.com/ece1779-registry/ece1779-api:2.0
docker push registry.digitalocean.com/ece1779-registry/ece1779-api:ui-2.0

# To further verify 
doctl registry repository list
doctl registry repository list-tags ece1779-api
```

### Configuring Persistent Storage

For local Minikube development, PostgreSQL used a Kubernetes PersistentVolumeClaim, and on DigitalOcean the claim is backed by Volumes Block Storage. This volume is created automatically from the claim and set to 5GB, which could be inspected using:

```
kubectl get storageclass
```

The `infrastructure/digital_ocean_kubernetes/pvc.yaml` was also changed from Minikube to use the storage class `do-block-storage-retain`. The database could then be configured using `backend/db/init.sql`:

```
kubectl create configmap postgres-init --from-file=init.sql=backend/db/init.sql --dry-run=client -o yaml | kubectl apply -f -
```

### Deploying the Application Services 

The final deployment could then be completed using the `deploy.sh` script, which will create and configure all the needed components, the same as with Minikube.

```
bash infrastructure/digital_ocean_kubernetes/deploy.sh
```

## AI Assistance & Verification 

## Individual Contributions

## Lessons Learned and Concluding Remarks