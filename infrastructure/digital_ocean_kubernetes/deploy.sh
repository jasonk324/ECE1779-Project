#!/usr/bin/env bash
# Deploys the platform to the current kubectl context (DigitalOcean Kubernetes).
# Creates the schema ConfigMap and the secrets (only if they don't exist yet), then applies
# every manifest in dependency order and waits for the rollouts.
#
#   POSTGRES_PASSWORD / SIMULATOR_SERVICE_TOKEN / GATEWAY_SIGNING_KEY  optional; random values are generated otherwise.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd ../.. && pwd)"

echo "==> Context: $(kubectl config current-context)"

kubectl create configmap postgres-init --from-file=init.sql="$ROOT/backend/db/init.sql" \
  --dry-run=client -o yaml | kubectl apply -f -

if ! kubectl get secret postgres-connection >/dev/null 2>&1; then
  kubectl create secret generic postgres-connection \
    --from-literal=PGHOST=postgres \
    --from-literal=PGPORT=5432 \
    --from-literal=PGDATABASE=ece1779 \
    --from-literal=PGUSER=ece1779 \
    --from-literal=PGPASSWORD="${POSTGRES_PASSWORD:-$(openssl rand -hex 16)}"
fi
if ! kubectl get secret simulator-service-token >/dev/null 2>&1; then
  kubectl create secret generic simulator-service-token \
    --from-literal=token="${SIMULATOR_SERVICE_TOKEN:-$(openssl rand -hex 24)}"
fi
# The device gateway signs device tokens with a 32-byte key shared by all gateway replicas.
if ! kubectl get secret device-gateway-signing >/dev/null 2>&1; then
  kubectl create secret generic device-gateway-signing \
    --from-literal=signing-key="${GATEWAY_SIGNING_KEY:-$(openssl rand -base64 32)}"
fi

kubectl apply -f pvc.yaml -f postgresql.yaml -f mqtt.yaml
kubectl rollout status statefulset/postgres --timeout=180s
kubectl rollout status deployment/mqtt --timeout=120s

kubectl apply -f ingester.yaml
kubectl rollout status deployment/ingester --timeout=180s
kubectl apply -f readings-retention.yaml
kubectl apply -f api.yaml
kubectl rollout status deployment/api --timeout=180s
kubectl apply -f simulator.yaml -f ui.yaml
kubectl rollout status deployment/simulator --timeout=120s
kubectl rollout status deployment/ui --timeout=120s
kubectl apply -f device-gateway.yaml
kubectl rollout status deployment/device-gateway --timeout=120s
kubectl apply -f prometheus.yaml
kubectl rollout status deployment/prometheus --timeout=120s

kubectl get pods,svc,pvc,hpa,cronjobs
