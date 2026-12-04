# Device Floor Plan Data Congregation 

---

## Team Information

### Team Member 1
- **Full Name**:
- **Student Number**: 
- **Email**:

### Team Member 2
- **Full Name**:
- **Student Number**: 
- **Email**:

### Team Member 3
- **Full Name**: Jason Khuu
- **Student Number**: 500972154
- **Email**: jason.khuu@mail.utoronto.ca

---

## Motivation

Workplace environments such as hospitals and warehouses are examples of institutions that depend on a wide variety of interconnected devices and use software platforms to monitor and manage their operations. However, the range of devices can be developed by different manufacturers and can operate independently of each other. As a result, there is a lack of unified view of the workplace layout that captures all the relevant real-time information that workers need to effectively do their work. A resolution method some will try to correct this is through purchasing all equipment from a single manufacturing that may offer a unified solution, but this method cannot always be practical given the need for different equipment requirements and existing infrastructure. Therefore, there is a need for a centralized platform that is capable of integrating data from a range of different systems and monitored through a single interface. 

The objective of this project is to address this issue by developing a cloud-based data management platform capable of ingesting data and consolidating real-time data from independent systems. A virtualized version of the workplace environment will be created to demonstrate an example workplace floor plan and the existing devices throughout the space collecting information. By centralizing the data intake and presentation of the information this provides consumers of the information a simplified method to monitor information on a floor they are responsible and able to react sooner and more efficiently. 

---

## Objectives

---

## Technical Stack 

---

## Features

---

## User Guide

---

## Development Guide 

There were three notable component workflows in the development process:

1. **Frontend & Backend:** When developing the frontend and backend separately of each other. 
2. **Full Project Docker Compose:** Building the project all together. 
3. **Minikube:** Converting the project into image format to deploy locally before putting onto cloud.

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
Note: The following section is written and validated using Windows Operating systems. On Linux / Mac instructions can vary slightly. 
`

### Workflow 1: Frontend & Backend Locally 

Developing the application practically during development stages was easier to segment the frontend and backend. As a result the backend was able to form a black box around the endpoints and by defining these components the frontend would only need to call the accurate port location and be developed mostly independently. To run the backend in detached mode (containers running in the backend) the `-d` flag was used with all container excluding the frontend:

```
docker compose -f infrastructure/compose/compose.yaml up --build -d db mqtt ingester api simulator
```

Afterwards, a separate terminal could be used to set up the read project in development mode. This could be done by first navigating into the `frontend` folder:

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

Using this the server could be accessible from [http://localhost:5173](http://localhost:5173 "Hover text"). The reason, that this frontend server is capable of connecting with Docker is due to the `frontend/vite.config.js` file which container a proxy to communicate with the Express.js backend service at [http://localhost:3000](http://localhost:3000 "Hover text"). That way, within the frontend code it is capable of defining generic endpoints for APIs and specific ports do not need to be updated all throughout the project when using Docker Compose or minikube. In the end that specific backend components would also need to be updated as well was performed using:

```
docker compose -f infrastructure/compose/compose.yaml up --build -d {SERVICE_NAME}
```

### Workflow 2: Full Project Docker Compose Locally

After the frontend and backend in a satisfactory state they are tested together by building the entire project at once and running all components inside Docker:

```
docker compose -f infrastructure/compose/compose.yaml up --build
```

From the browser, the frontend should then be accessible using [http://localhost:8080](http://localhost:8080 "Hover text"). Here the internal port change, instead of using the paths for the frontend defined in `frontend/view.config.js` it gets the path from `frontend/nginx.compose.conf` and points to [http://api:3000](http://api:3000 "Hover text"). These services can then be monitored using:

```
docker compose -f infrastructure/compose/compose.yaml ps
```

Then taken down using:

```
docker compose -f infrastructure/compose/compose.yaml down
```

### Workflow 3: Minikube 

The following section describes the flow to validate Kubernetes locally on the system, after doing the validating and testing locally, the project was then deployed onto DigitalOcean Kubernetes but during development was run locally using Minikube. To begin running a Kubernetes cluster locally, the following command was used:

```
minikube start -p ece1779 --driver=docker --cpus=4 --memory=6g
minikube addons enable metrics-server -p ece1779
```

This command would create the cluster named `ece1779` using Docker Desktop as the driver with 4 allocated CPU cores and 6 GB of RAM. The second command helps enable the metrics server to support running HPA. To ensure that metrics-server is enabled reference `minikube addons list -p ece1779` to verify. The status of the cluster could then be confirmed using `minikube status -p ece1779`. `kubectl` could then be configured to use the context of this cluster and be capable of viewing see the `Ready` status:

```
kubectl config use-context ece1779
kubectl get nodes
```

After setting up the cluster the frontend and backend images could be built by from the parent directory of the project using:

```
docker build -t ece1779-api:2.0 -f backend/Dockerfile .
docker build -t ece1779-ui:2.0 -f frontend/Dockerfile .
```

To verify that the application images were created could be done using `docker images`. The images could then be transferred into minikube using:

```
minikube image load -p ece1779 --overwrite=true ece1779-api:2.0
minikube image load -p ece1779 --overwrite=true ece1779-ui:2.0
```

To verify that the images were successfully transferred could be done using `minikube image ls -p ece1779`. Afterwards, the images could be deployed locally by first navigating to:

```
cd infrastructure/kubernetes
```

Then using `git bash` could execute the following shell script:

```
bash -x ./deploy.sh
```

This script contains all the needed commands to the create the project in the correct dependency order. This include: creating the PostgreSQL ConfigMap and then Secret, simulator authentication secret, postgreSQl PVC, deploying the database, deploying all the backend services (MQTT, ingestor, API and simulator), deploying the frontend and lately Prometheus. Telemetry on each of the pods could be monitored using:

```
kubectl get pods
kubectl get pvc
kubectl get hpa
```

To make the project then accessible on Windows could be quickly tested using:

```
kubectl port-forward service/ui 8081:80
```

However, since all pods are written to use ClusterIP to test LoadBalencner of the frontend by creating a tunnel to the cluster and running the available `EXTERNAL-IP`:

```
minikube tunnel -p ece1779
kubectl get svc ui
```

#### Demonstrating Database Persistence

#### HPA Scaling 


## Deployment Information

Live URL for application on DigitalOcean: http://152.42.144.238/

## AI Assistance & Verification 

## Individual Contributions

## Lessons Learned and Concluding Remarks