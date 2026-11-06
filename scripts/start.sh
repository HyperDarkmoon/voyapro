#!/usr/bin/env bash
# Build and start the complete VoyaPro stack: MongoDB, Mongo Express and the
# Next.js app (front-end and API in the same container).
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./scripts/start.sh [options]

Options:
  --no-build    Reuse the existing image instead of rebuilding it
  --no-browser  Do not open the app in the default browser
  --logs        Follow the app logs after startup (Ctrl+C detaches)
  -h, --help    Show this help
EOF
}

NO_BUILD=0
NO_BROWSER=0
FOLLOW_LOGS=0

for arg in "$@"; do
  case "$arg" in
    --no-build) NO_BUILD=1 ;;
    --no-browser) NO_BROWSER=1 ;;
    --logs|--follow) FOLLOW_LOGS=1 ;;
    -h|--help) usage; exit 0 ;;
    *)
      printf 'Unknown option: %s\n\n' "$arg" >&2
      usage >&2
      exit 1
      ;;
  esac
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [ -t 1 ]; then
  C_STEP=$'\033[36m'
  C_OK=$'\033[32m'
  C_WARN=$'\033[33m'
  C_ERR=$'\033[31m'
  C_RESET=$'\033[0m'
else
  C_STEP=''
  C_OK=''
  C_WARN=''
  C_ERR=''
  C_RESET=''
fi

step() { printf '%s==> %s%s\n' "$C_STEP" "$1" "$C_RESET"; }
ok() { printf '%s    %s%s\n' "$C_OK" "$1" "$C_RESET"; }
warn() { printf '%s    %s%s\n' "$C_WARN" "$1" "$C_RESET"; }
fail() {
  printf '%sERROR: %s%s\n' "$C_ERR" "$1" "$C_RESET" >&2
  exit 1
}

env_file_value() {
  local key="$1" value
  [ -f .env ] || return 0

  value="$(grep -E "^[[:space:]]*${key}[[:space:]]*=" .env | tail -n 1 || true)"
  [ -n "$value" ] || return 0

  value="${value#*=}"
  value="$(printf '%s' "$value" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  value="${value%\"}"
  value="${value#\"}"
  value="${value%\'}"
  value="${value#\'}"
  printf '%s' "$value"
}

setting() {
  local key="$1" default="$2" value
  value="$(printenv "$key" || true)"
  if [ -z "$value" ]; then
    value="$(env_file_value "$key")"
  fi
  printf '%s' "${value:-$default}"
}

step "Checking Docker"
if ! command -v docker >/dev/null 2>&1; then
  fail "Docker is not installed. Install Docker Desktop: https://www.docker.com/products/docker-desktop/"
fi

if ! docker info >/dev/null 2>&1; then
  if [ "$(uname -s)" = "Darwin" ] && [ -d "/Applications/Docker.app" ]; then
    warn "Docker Desktop is not running. Starting it..."
    open -a Docker >/dev/null 2>&1 || true
    deadline=$(( $(date +%s) + 180 ))
    while [ "$(date +%s)" -lt "$deadline" ]; do
      if docker info >/dev/null 2>&1; then
        break
      fi
      sleep 3
    done
  fi
fi

if ! docker info >/dev/null 2>&1; then
  fail "Docker daemon is not reachable. Start Docker Desktop (macOS) or dockerd (Linux), then retry."
fi
ok "Docker is running."

if ! docker compose version >/dev/null 2>&1; then
  fail "Docker Compose v2 is required (the 'docker compose' command)."
fi

step "Preparing configuration"
if [ ! -f .env ]; then
  cp .env.example .env
  warn "No .env found: created one from .env.example (development defaults)."
else
  ok "Using the existing .env file."
fi

APP_PORT_VALUE="$(setting APP_PORT 3000)"
MONGO_PORT_VALUE="$(setting MONGO_PORT 27017)"
MONGO_EXPRESS_PORT_VALUE="$(setting MONGO_EXPRESS_PORT 8081)"
MONGO_EXPRESS_USER_VALUE="$(setting MONGO_EXPRESS_USER admin)"
MONGO_EXPRESS_PASSWORD_VALUE="$(setting MONGO_EXPRESS_PASSWORD voyapro_admin)"
ADMIN_EMAIL_VALUE="$(setting DEFAULT_ADMIN_EMAIL admin@admin.com)"
ADMIN_PASSWORD_VALUE="$(setting DEFAULT_ADMIN_PASSWORD admin)"

APP_URL="http://localhost:${APP_PORT_VALUE}"
HEALTH_URL="${APP_URL}/api/health"

step "Starting containers (MongoDB, Mongo Express, app + API)"
compose_args=(compose up -d --remove-orphans)
if [ "$NO_BUILD" -eq 0 ]; then
  compose_args+=(--build)
fi

if ! docker "${compose_args[@]}"; then
  printf '\n'
  docker compose ps || true
  fail "docker compose up failed. Check the output above."
fi

step "Waiting for the app to become healthy"
deadline=$(( $(date +%s) + 240 ))
healthy=0
while [ "$(date +%s)" -lt "$deadline" ]; do
  if command -v curl >/dev/null 2>&1; then
    if curl -fsS --max-time 3 "$HEALTH_URL" >/dev/null 2>&1; then
      healthy=1
      break
    fi
  else
    container_id="$(docker compose ps -q app 2>/dev/null || true)"
    if [ -n "$container_id" ]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_id" 2>/dev/null || true)"
      if [ "$status" = "healthy" ] || [ "$status" = "running" ]; then
        healthy=1
        break
      fi
    fi
  fi
  sleep 2
done

if [ "$healthy" -ne 1 ]; then
  printf '\n'
  printf '%s--- Container status ---%s\n' "$C_WARN" "$C_RESET"
  docker compose ps || true
  printf '\n'
  printf '%s--- Last 60 app log lines ---%s\n' "$C_WARN" "$C_RESET"
  docker compose logs --tail 60 app || true
  fail "The app did not answer on $HEALTH_URL within 4 minutes."
fi
ok "The API answered on $HEALTH_URL."

printf '\n%sVoyaPro is running.%s\n' "$C_OK" "$C_RESET"
printf '  App + API      : %s\n' "$APP_URL"
printf '  Sign in        : %s/login\n' "$APP_URL"
printf '  MongoDB        : localhost:%s\n' "$MONGO_PORT_VALUE"
printf '  Mongo Express  : http://localhost:%s (%s / %s)\n' \
  "$MONGO_EXPRESS_PORT_VALUE" "$MONGO_EXPRESS_USER_VALUE" "$MONGO_EXPRESS_PASSWORD_VALUE"
printf '  App logs       : docker compose logs -f app\n'
printf '  Stop           : ./scripts/stop.sh\n'

if [ "$ADMIN_PASSWORD_VALUE" = "admin" ]; then
  printf '\n'
  warn "Default admin account: ${ADMIN_EMAIL_VALUE} / admin"
  warn "Change DEFAULT_ADMIN_PASSWORD before exposing this stack."
fi

open_browser() {
  local url="$1"
  if [ "$(uname -s)" = "Darwin" ] && command -v open >/dev/null 2>&1; then
    open "$url" >/dev/null 2>&1 && return 0
  fi
  if command -v xdg-open >/dev/null 2>&1 && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    xdg-open "$url" >/dev/null 2>&1 && return 0
  fi
  if grep -qi microsoft /proc/version 2>/dev/null && command -v powershell.exe >/dev/null 2>&1; then
    powershell.exe -NoProfile -Command "Start-Process '$url'" >/dev/null 2>&1 && return 0
  fi
  return 1
}

if [ "$NO_BROWSER" -eq 0 ]; then
  if ! open_browser "$APP_URL"; then
    warn "Could not open the browser automatically. Open $APP_URL manually."
  fi
fi

if [ "$FOLLOW_LOGS" -eq 1 ]; then
  printf '\n'
  step "Following app logs (Ctrl+C detaches; containers keep running)"
  docker compose logs -f --tail 80 app
fi
