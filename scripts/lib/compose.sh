#!/usr/bin/env bash
# Resolve how to run docker compose on this machine.
# Sets COMPOSE_CMD array — use: "${COMPOSE_CMD[@]}" up -d
resolve_compose() {
  local root="${1:-.}"

  if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD=(docker compose)
    return 0
  fi

  if command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD=(docker-compose)
    return 0
  fi

  if [ -x "$root/scripts/bin/docker-compose" ]; then
    COMPOSE_CMD=("$root/scripts/bin/docker-compose")
    return 0
  fi

  # Fallback: run compose via official image (only needs Docker + socket)
  if docker info >/dev/null 2>&1; then
    COMPOSE_CMD=(
      docker run --rm
      -v /var/run/docker.sock:/var/run/docker.sock
      -v "$root:$root"
      -w "$root"
      lscr.io/linuxserver/docker-compose:latest
    )
    return 0
  fi

  return 1
}
