#!/usr/bin/env bash
# Run this ON YOUR LOCAL MACHINE (Git Bash on Windows works fine) to ship the
# code to the AMD Developer Cloud MI300X Droplet and kick off provisioning.
#
# Skips GitHub entirely — packages the repo into a tarball and scp's it over,
# since this project isn't pushed anywhere yet and there's no time to set
# that up tonight. If you DO have a git remote, `git clone` on the droplet
# is simpler — just skip this script and run provision.sh directly there.
#
# Usage:
#   ./deploy-from-local.sh <droplet-ip> [ssh-user]
#
# Example:
#   ./deploy-from-local.sh 203.0.113.42 root

set -euo pipefail

DROPLET_IP="${1:?Usage: ./deploy-from-local.sh <droplet-ip> [ssh-user]}"
SSH_USER="${2:-root}"
REMOTE_DIR="/root/sovereignrag"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

if [ ! -f "$REPO_ROOT/.env" ]; then
  echo "ERROR: $REPO_ROOT/.env does not exist."
  echo "Copy .env.example to .env and fill in the CHANGE-ME values first."
  exit 1
fi

echo "==> Packaging repo (excluding .venv, node_modules, .next, __pycache__)..."
TARBALL="${TMPDIR:-/tmp}/sovereignrag-deploy-$$.tar.gz"
tar -czf "$TARBALL" \
  --exclude='.venv' \
  --exclude='node_modules' \
  --exclude='.next' \
  --exclude='__pycache__' \
  --exclude='*.pyc' \
  --exclude='.git' \
  -C "$REPO_ROOT" .

echo "==> Uploading to ${SSH_USER}@${DROPLET_IP}:${REMOTE_DIR} ..."
ssh "${SSH_USER}@${DROPLET_IP}" "mkdir -p ${REMOTE_DIR}"
scp "$TARBALL" "${SSH_USER}@${DROPLET_IP}:${REMOTE_DIR}/upload.tar.gz"
ssh "${SSH_USER}@${DROPLET_IP}" "tar -xzf ${REMOTE_DIR}/upload.tar.gz -C ${REMOTE_DIR} && rm ${REMOTE_DIR}/upload.tar.gz"
rm "$TARBALL"

echo "==> Code uploaded. Running provision.sh on the droplet..."
ssh -t "${SSH_USER}@${DROPLET_IP}" "cd ${REMOTE_DIR} && chmod +x infra/amd-devcloud/provision.sh && ./infra/amd-devcloud/provision.sh"
