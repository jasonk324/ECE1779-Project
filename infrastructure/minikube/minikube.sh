#!/usr/bin/env bash
# Local Kubernetes: starts minikube, builds the images inside it, deploys, and prints the URL.
#   ./minikube.sh            build + deploy
#   ./minikube.sh --restart  also restart deployments so they pick up rebuilt images
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd ../.. && pwd)"

# Dedicated minikube profile for this project. Its size must fit inside Docker Desktop's memory
# limit (Settings > Resources); override with e.g. MINIKUBE_START_ARGS="--cpus=2 --memory=3500".
PROFILE="${MINIKUBE_PROFILE:-ece1779}"
# shellcheck disable=SC2086
minikube status -p "$PROFILE" >/dev/null 2>&1 ||
  minikube start -p "$PROFILE" ${MINIKUBE_START_ARGS:---cpus=4 --memory=6g}
kubectl config use-context "$PROFILE" >/dev/null
minikube addons enable metrics-server -p "$PROFILE" >/dev/null   # required by the ingester HPA

echo "==> Building images and loading them into minikube"
docker build -t ece1779-api:2.0 -f "$ROOT/backend/Dockerfile" "$ROOT"
docker build -t ece1779-ui:2.0 -f "$ROOT/frontend/Dockerfile" "$ROOT"
# minikube image load -p "$PROFILE" --overwrite=true ece1779-api:2.0 ece1779-ui:2.0
minikube image load -p "$PROFILE" --overwrite=true ece1779-api:2.0
minikube image load -p "$PROFILE" --overwrite=true ece1779-ui:2.0

./deploy.sh

if [[ "${1:-}" == "--restart" ]]; then
  kubectl rollout restart deployment/ingester deployment/api deployment/simulator deployment/ui
  kubectl rollout status deployment/api --timeout=180s
fi

echo
echo "==> Open the app with:  kubectl port-forward service/ui 8081:80   then http://localhost:8081"
