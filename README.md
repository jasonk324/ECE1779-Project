To build locally use: docker compose -f infrastructure/compose/compose.yaml up --build

Built images using with minikube:

- minikube image build -t robot-api:1.0 ./services/api
- minikube image build -t robot-worker:1.0 ./services/simulation_worker
- minikube image build -t robot-frontend:1.0 ./frontend

This way we don't need to publish to docker hub or other registries for local testing purposes and can be called from minikube image env. Then can use kubectl to deploy using (note order here matters because items depend on each other):

- kubectl apply -f infrastructure/kubernetes/base/worker.yaml
- kubectl apply -f infrastructure/kubernetes/base/api.yaml
- kubectl apply -f infrastructure/kubernetes/base/frontend.yaml
- kubectl apply -f infrastructure/kubernetes/base/postgres.yaml (do not need to build the image because it used installed from Kubernetes)

Verify using:

- kubectl get pods
- kubectl get pvc
- kubectl get services
- kubectl get deployments

Can restart containers when changes are made using:

- kubectl rollout restart deployment/{name that appears from `kubectl get services`}

Kubernetes services are only accessible in the cluster and to port forward to windows of mac machines you need:

- kubectl port-forward service/robot-api 3000:3000
- kubectl port-forward service/robot-frontend 5173:5173

Can view all pods running using (good to view scaling):

- kubectl apply -f infrastructure/kubernetes/base/worker.yaml
- kubectl get endpointslices (shows all the replicas)

NAME                      ADDRESSTYPE   PORTS   ENDPOINTS                          AGE
kubernetes                IPv4          8443    192.168.49.2                       8h
robot-api-kdbzt           IPv4          3000    10.244.0.4                         9m43s
robot-frontend-hp46r      IPv4          5173    10.244.0.5                         9m39s
simulation-worker-7jrl8   IPv4          8001    10.244.0.6,10.244.0.8,10.244.0.7   9m47s
# ECE1779-Project
