#!/usr/bin/env bash
# Run this ON the AMD Developer Cloud MI300X Droplet, from the repo root
# (or let deploy-from-local.sh invoke it for you over SSH after uploading).
#
# Idempotent-ish: safe to re-run if something fails partway through.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

echo "==> Checking for .env ..."
if [ ! -f .env ]; then
  echo "ERROR: .env not found at $REPO_ROOT/.env"
  echo "Copy .env.example to .env and fill in the CHANGE-ME values, then re-run."
  exit 1
fi

if grep -q "CHANGE-ME" .env; then
  echo "ERROR: .env still has CHANGE-ME placeholder values. Fill them in first:"
  grep "CHANGE-ME" .env
  exit 1
fi

echo "==> Confirming the MI300X GPU is visible to this host ..."
if ! command -v rocm-smi >/dev/null 2>&1; then
  echo "ERROR: rocm-smi not found. This doesn't look like an AMD ROCm image."
  echo "Re-create the Droplet using a ROCm-preinstalled image on AMD Developer Cloud."
  exit 1
fi
rocm-smi --showproductname

echo "==> Checking Docker + Compose plugin ..."
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker not found — installing ..."
  apt-get update
  apt-get install -y ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    | tee /etc/apt/sources.list.d/docker.list > /dev/null
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "ERROR: 'docker compose' plugin not available even after install attempt."
  exit 1
fi

echo "==> Building images (this downloads a CPU-arch-matched torch ROCm wheel — a few minutes) ..."
docker compose -f infra/docker-compose.yml --env-file .env build

echo "==> Starting the stack ..."
docker compose -f infra/docker-compose.yml --env-file .env up -d

echo "==> Waiting for Postgres, Redis, Qdrant to report healthy ..."
for i in $(seq 1 30); do
  UNHEALTHY=$(docker compose -f infra/docker-compose.yml ps --format json \
    | grep -o '"Health":"[a-z]*"' | grep -v '"Health":"healthy"' | grep -v '"Health":""' || true)
  if [ -z "$UNHEALTHY" ]; then
    echo "All health-checked services are healthy."
    break
  fi
  sleep 5
  if [ "$i" -eq 30 ]; then
    echo "WARNING: some services still not healthy after 2.5 minutes. Check:"
    echo "  docker compose -f infra/docker-compose.yml ps"
  fi
done

echo "==> Waiting for vLLM to finish loading the model (first run downloads ~16GB — can take several minutes) ..."
VLLM_READY=0
for i in $(seq 1 90); do
  if curl -sf http://localhost:8001/v1/models >/dev/null 2>&1; then
    VLLM_READY=1
    break
  fi
  sleep 10
done

if [ "$VLLM_READY" -eq 1 ]; then
  echo "vLLM is serving. Model:"
  curl -s http://localhost:8001/v1/models | head -c 500
  echo
else
  echo "WARNING: vLLM did not become ready in 15 minutes. Tail its logs:"
  echo "  docker compose -f infra/docker-compose.yml logs -f vllm"
fi

echo "==> Smoke-testing the API ..."
if curl -sf http://localhost:8000/api/v1/health >/dev/null 2>&1; then
  echo "API health check: OK"
else
  echo "WARNING: API health check failed. Tail its logs:"
  echo "  docker compose -f infra/docker-compose.yml logs -f api"
fi

DROPLET_IP="$(curl -s -4 ifconfig.me || echo "<droplet-ip>")"

cat <<EOF

==================================================================
SovereignRAG is deployed.

  Web UI:        http://${DROPLET_IP}:3000
  API health:    http://${DROPLET_IP}:8000/api/v1/health
  API docs:      http://${DROPLET_IP}:8000/docs
  vLLM (local):  http://localhost:8001/v1/models

Next steps:
  1. Open the Web UI, register a tenant, upload a document.
  2. If anything looks off: docker compose -f infra/docker-compose.yml logs -f <service>
  3. GPU telemetry screen needs rocm-smi reachable from inside the api
     container — it already has GPU device passthrough, so /system should
     work out of the box.
==================================================================
EOF
