#!/usr/bin/env bash
# Stop the full Docker stack.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=scripts/lib/compose.sh
source "$ROOT/scripts/lib/compose.sh"

if ! resolve_compose "$ROOT"; then
  echo "[parking-docker] Compose not found; trying docker compose down anyway..."
  docker compose down 2>/dev/null || true
  exit 0
fi

echo "[parking-docker] Stopping all containers..."
"${COMPOSE_CMD[@]}" down
echo "[parking-docker] Done."
