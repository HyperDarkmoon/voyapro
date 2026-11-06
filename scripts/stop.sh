#!/usr/bin/env bash
# Stop the VoyaPro Docker stack. The mongo_data volume is preserved unless
# --remove-data is set, in which case all VoyaPro data is permanently deleted.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./scripts/stop.sh [options]

Options:
  --remove-data  Also delete the mongo_data volume (irreversible)
  --force        Skip the confirmation prompt for --remove-data
  -h, --help     Show this help
EOF
}

REMOVE_DATA=0
FORCE=0

for arg in "$@"; do
  case "$arg" in
    --remove-data) REMOVE_DATA=1 ;;
    --force|-y) FORCE=1 ;;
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
warn() { printf '%s%s%s\n' "$C_WARN" "$1" "$C_RESET"; }
fail() {
  printf '%sERROR: %s%s\n' "$C_ERR" "$1" "$C_RESET" >&2
  exit 1
}

if ! command -v docker >/dev/null 2>&1; then
  fail "Docker is not installed."
fi

if ! docker info >/dev/null 2>&1; then
  warn "Docker is not running: nothing to stop."
  exit 0
fi

compose_args=(compose down --remove-orphans)

if [ "$REMOVE_DATA" -eq 1 ]; then
  if [ "$FORCE" -ne 1 ]; then
    warn "This deletes the mongo_data volume and all VoyaPro data permanently."
    printf "Type 'yes' to continue: "
    answer=""
    if ! read -r answer; then
      answer=""
    fi
    if [ "$answer" != "yes" ]; then
      printf 'Cancelled.\n'
      exit 0
    fi
  fi
  compose_args+=(--volumes)
  step "Stopping the stack and deleting data"
else
  step "Stopping the stack (data is kept)"
fi

if ! docker "${compose_args[@]}"; then
  fail "docker compose down failed."
fi

printf '%sVoyaPro is stopped.%s\n' "$C_OK" "$C_RESET"
if [ "$REMOVE_DATA" -ne 1 ]; then
  printf 'Restart with ./scripts/start.sh.\n'
fi
