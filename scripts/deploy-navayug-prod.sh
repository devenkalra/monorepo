#!/usr/bin/env bash
set -euo pipefail

# Deploy only the navayug.com app in production from monorepo root.
#
# Usage:
#   ./scripts/deploy-navayug-prod.sh
#   ./scripts/deploy-navayug-prod.sh --with-edge

WITH_EDGE=0
for arg in "$@"; do
  case "$arg" in
    --with-edge) WITH_EDGE=1 ;;
    -h|--help)
      echo "Usage: $0 [--with-edge]"
      echo "  --with-edge     Recreate edge-nginx with the multi-domain config"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: $0 [--with-edge]" >&2
      exit 1
      ;;
  esac
done

PROD_COMPOSE_FILE="docker-compose.production.yml"
EDGE_COMPOSE_FILE="docker-compose.edge.yml"
EDGE_CONF="./scripts/nginx/multi-domain-edge-example.conf"

if [[ ! -f "$PROD_COMPOSE_FILE" ]]; then
  echo "Missing $PROD_COMPOSE_FILE. Run from monorepo root." >&2
  exit 1
fi

if [[ ! -f "navayug.com/Dockerfile" ]]; then
  echo "Missing navayug.com/Dockerfile. Ensure repo is up to date." >&2
  exit 1
fi

echo "[deploy] Pulling latest changes"
git pull --ff-only

ENV_FILE="navayug.com/backend/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "[deploy] Missing $ENV_FILE. Copy navayug.com/backend/.env.template and fill in DJANGO_SECRET_KEY." >&2
  exit 1
fi

DB_FILE="navayug.com/backend/db.sqlite3"
if [[ -d "$DB_FILE" ]]; then
  echo "[deploy] REFUSING TO DEPLOY: $DB_FILE is a directory (broken bind mount)." >&2
  exit 1
fi
if [[ ! -f "$DB_FILE" ]]; then
  echo "[deploy] First deploy: creating empty $DB_FILE before container mount"
  touch "$DB_FILE"
else
  STAMP=$(date +%Y%m%d%H%M%S)
  BACKUP_FILE="${DB_FILE}.bak-${STAMP}"
  echo "[deploy] Backing up SQLite ($(du -h "$DB_FILE" | cut -f1)) to $BACKUP_FILE"
  cp -a "$DB_FILE" "$BACKUP_FILE"
fi

echo "[deploy] Building and recreating navayug-app"
docker compose -p data-backend -f "$PROD_COMPOSE_FILE" up -d --build --force-recreate --no-deps navayug-app

echo "[deploy] Current navayug-app status"
docker compose -p data-backend -f "$PROD_COMPOSE_FILE" ps navayug-app

if [[ "$WITH_EDGE" -eq 1 ]]; then
  if [[ ! -f "$EDGE_COMPOSE_FILE" ]]; then
    echo "Missing $EDGE_COMPOSE_FILE. Skipping edge update." >&2
    exit 1
  fi

  echo "[deploy] Recreating edge-nginx with production config"
  EDGE_NGINX_CONF="$EDGE_CONF" docker compose -p edge -f "$EDGE_COMPOSE_FILE" up -d --force-recreate --no-deps edge-nginx

  echo "[deploy] Current edge-nginx status"
  docker compose -p edge -f "$EDGE_COMPOSE_FILE" ps edge-nginx
fi

echo "[deploy] Done"
