#!/usr/bin/env bash
# Run frontend + all backend microservices locally (infra in Docker).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=scripts/lib/compose.sh
source "$ROOT/scripts/lib/compose.sh"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'
PIDS=()

log()  { echo -e "${GREEN}[parking-dev]${NC} $*"; }
warn() { echo -e "${YELLOW}[parking-dev]${NC} $*"; }
err()  { echo -e "${RED}[parking-dev]${NC} $*" >&2; }

cleanup() {
  echo ""
  log "Shutting down..."
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  "${COMPOSE_CMD[@]}" -p parking-dev -f docker-compose.infra.yml down 2>/dev/null || true
  log "Stopped."
}
trap cleanup EXIT INT TERM

copy_env_if_missing() {
  local dir="$1"
  local example="$dir/.env.example"
  local envfile="$dir/.env"
  if [ ! -f "$envfile" ] && [ -f "$example" ]; then
    cp "$example" "$envfile"
    log "Created $envfile from example"
  fi
}

wait_for_port() {
  local host="$1" port="$2" name="$3" max="${4:-60}"
  local i=0
  while ! (echo >/dev/tcp/"$host"/"$port") 2>/dev/null; do
    i=$((i + 1))
    if [ "$i" -ge "$max" ]; then
      err "$name did not become ready on $host:$port"
      return 1
    fi
    sleep 2
  done
}

if ! command -v docker >/dev/null 2>&1; then
  err "Docker is required for local databases (postgres, redis, rabbitmq)."
  exit 1
fi

if ! resolve_compose "$ROOT"; then
  err "Docker Compose is not available."
  exit 1
fi

# --- Dependencies ---
if [ ! -d "shared/node_modules" ]; then
  log "Installing dependencies (first run may take a few minutes)..."
  npm run install:all
fi

# --- Infra (use -p parking-dev to avoid clashing with run-docker.sh containers) ---
log "Starting infrastructure (PostgreSQL, Redis, RabbitMQ)..."
"${COMPOSE_CMD[@]}" -p parking-dev -f docker-compose.infra.yml down 2>/dev/null || true
"${COMPOSE_CMD[@]}" -p parking-dev -f docker-compose.infra.yml up -d

log "Waiting for databases..."
wait_for_port 127.0.0.1 5433 "postgres-auth" 90
wait_for_port 127.0.0.1 5434 "postgres-parking" 90
wait_for_port 127.0.0.1 5435 "postgres-vehicle" 90
wait_for_port 127.0.0.1 6379 "redis" 60
wait_for_port 127.0.0.1 5672 "rabbitmq" 90

# --- Env files (local ports) ---
copy_env_if_missing "backend/auth-service"
copy_env_if_missing "backend/parking-service"
copy_env_if_missing "backend/vehicle-service"
copy_env_if_missing "backend/report-service"

cat > backend/auth-service/.env <<'EOF'
PORT=3001
DATABASE_URL=postgresql://auth:auth_pass@127.0.0.1:5433/auth_db
JWT_ACCESS_SECRET=xwz-access-secret-key-2024
JWT_REFRESH_SECRET=xwz-refresh-secret-key-2024
JWT_ACCESS_EXPIRY=24h
JWT_REFRESH_EXPIRY=7d
RABBITMQ_URL=amqp://guest:guest@127.0.0.1:5672
CORS_ORIGIN=http://localhost:3000
EOF

cat > backend/parking-service/.env <<'EOF'
PORT=3002
DATABASE_URL=postgresql://parking:parking_pass@127.0.0.1:5434/parking_db
JWT_ACCESS_SECRET=xwz-access-secret-key-2024
REDIS_URL=redis://127.0.0.1:6379
RABBITMQ_URL=amqp://guest:guest@127.0.0.1:5672
INTERNAL_SERVICE_KEY=xwz-internal-key
CORS_ORIGIN=http://localhost:3000
EOF

cat > backend/vehicle-service/.env <<'EOF'
PORT=3003
DATABASE_URL=postgresql://vehicle:vehicle_pass@127.0.0.1:5435/vehicle_db
JWT_ACCESS_SECRET=xwz-access-secret-key-2024
PARKING_SERVICE_URL=http://127.0.0.1:3002
INTERNAL_SERVICE_KEY=xwz-internal-key
RABBITMQ_URL=amqp://guest:guest@127.0.0.1:5672
CORS_ORIGIN=http://localhost:3000
EOF

cat > backend/report-service/.env <<'EOF'
PORT=3004
JWT_ACCESS_SECRET=xwz-access-secret-key-2024
INTERNAL_SERVICE_KEY=xwz-internal-key
REDIS_URL=redis://127.0.0.1:6379
VEHICLE_SERVICE_URL=http://127.0.0.1:3003
PARKING_SERVICE_URL=http://127.0.0.1:3002
CORS_ORIGIN=http://localhost:3000
EOF

# Use Next.js rewrites (same-origin /api) — do not point at wrong ports like :5000
echo '# API proxied via next.config.ts rewrites' > frontend/.env.local

# --- Build shared + DB ---
log "Building shared package..."
npm run build:shared

log "Preparing databases..."
(
  cd backend/auth-service
  npx prisma generate
  npx prisma db push
  npx tsx prisma/seed.ts
) &
(
  cd backend/parking-service
  npx prisma generate
  npx prisma db push
  npx tsx prisma/seed.ts
) &
(
  cd backend/vehicle-service
  npx prisma generate
  npx prisma db push
) &
wait

# --- Start services ---
log "Starting microservices and frontend..."

npm run dev --prefix backend/auth-service > /tmp/parking-auth.log 2>&1 &
PIDS+=($!)
npm run dev --prefix backend/parking-service > /tmp/parking-parking.log 2>&1 &
PIDS+=($!)
npm run dev --prefix backend/vehicle-service > /tmp/parking-vehicle.log 2>&1 &
PIDS+=($!)
npm run dev --prefix backend/report-service > /tmp/parking-report.log 2>&1 &
PIDS+=($!)

sleep 3
npm run dev --prefix frontend > /tmp/parking-frontend.log 2>&1 &
PIDS+=($!)

log "Waiting for services to listen..."
wait_for_port 127.0.0.1 3001 "auth-service" 60
wait_for_port 127.0.0.1 3002 "parking-service" 60
wait_for_port 127.0.0.1 3003 "vehicle-service" 60
wait_for_port 127.0.0.1 3004 "report-service" 60
wait_for_port 127.0.0.1 3000 "frontend" 90

echo ""
log "=========================================="
log "  XWZ Parking System is running (local)"
log "=========================================="
echo ""
echo "  App:       http://localhost:3000"
echo "  Auth API:  http://localhost:3001/api/auth"
echo "  Logs:      /tmp/parking-*.log"
echo ""
echo "  Admin:     admin@xwz.com / Admin@123"
echo "  Attendant: attendant@xwz.com / Attendant@123"
echo ""
echo "  Press Ctrl+C to stop everything."
echo ""

# Keep script alive until Ctrl+C
wait
