#!/usr/bin/env bash
# Start the full parking system (all microservices + frontend + gateway) with Docker.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=scripts/lib/compose.sh
source "$ROOT/scripts/lib/compose.sh"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[parking-docker]${NC} $*"; }
warn() { echo -e "${YELLOW}[parking-docker]${NC} $*"; }
err()  { echo -e "${RED}[parking-docker]${NC} $*" >&2; }

if ! command -v docker >/dev/null 2>&1; then
  err "Docker is not installed. Install Docker and try again."
  exit 1
fi

if ! resolve_compose "$ROOT"; then
  err "Could not find a way to run Docker Compose."
  exit 1
fi

log "Using: ${COMPOSE_CMD[*]}"
log "Building and starting all microservices, frontend, and API gateway..."
"${COMPOSE_CMD[@]}" up --build -d

log "Waiting for the app to respond (up to 3 minutes)..."
TRIES=0
MAX_TRIES=60
until curl -sf -o /dev/null "http://localhost" 2>/dev/null; do
  TRIES=$((TRIES + 1))
  if [ "$TRIES" -ge "$MAX_TRIES" ]; then
    warn "Startup timed out. Services may still be building."
    warn "Check: ${COMPOSE_CMD[*]} ps"
    warn "Logs:  ${COMPOSE_CMD[*]} logs -f"
    break
  fi
  sleep 3
done

echo ""
log "=========================================="
log "  XWZ Parking System is running (Docker)"
log "=========================================="
echo ""
echo "  App:           http://localhost"
echo "  API (auth):    http://localhost/api/auth"
echo "  RabbitMQ UI:   http://localhost:15672  (guest / guest)"
echo ""
echo "  Admin:         admin@xwz.com / Admin@123"
echo "  Attendant:     attendant@xwz.com / Attendant@123"
echo ""
echo "  Stop:          ./scripts/stop-docker.sh"
echo "  Logs:          ${COMPOSE_CMD[*]} logs -f"
echo ""
