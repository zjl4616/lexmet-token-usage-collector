#!/bin/sh
set -eu
echo "LexMet: signed updates default to on. To disable: token-usage auto-update off"

PERSONAL=""
PAIR_CODE=""
REPAIR=""
ANTIGRAVITY=""
ANTIGRAVITY_ONLY=""
NO_ANTIGRAVITY=""
T3_PROFILE=""
ANTIGRAVITY_SINCE=""
ASSET_BASE="https://www.lexmet.com/collector"
INSTALL_DIR="${TOKEN_USAGE_DATA_DIR:-${HOME}/.token-usage}/app"
COLLECTOR_SHA256="6167429c474c20f4f895061ae43b8bdcacf24cf984e5021cd4e04165f4fb7db9"

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --pair|--antigravity-t3-profile|--antigravity-since)
      case "${2:-}" in
        ""|--*) echo "Missing value for $1." >&2; exit 1 ;;
      esac
      case "$1" in
        --pair) PAIR_CODE="$2" ;;
        --antigravity-t3-profile) T3_PROFILE="$2" ;;
        --antigravity-since) ANTIGRAVITY_SINCE="$2" ;;
      esac
      shift 2
      ;;
    --repair-antigravity)
      REPAIR=1
      shift
      ;;
    --personal) PERSONAL=1; shift ;;
    --antigravity)
      ANTIGRAVITY=1
      shift
      ;;
    --antigravity-only)
      ANTIGRAVITY_ONLY=1
      shift
      ;;
    --no-antigravity)
      NO_ANTIGRAVITY=1
      shift
      ;;
    *)
      echo "Unsupported installer option: $1" >&2
      exit 1
      ;;
  esac
done

if [ -n "$REPAIR" ] && [ -n "$PAIR_CODE" ]; then
  echo "Use --repair-antigravity for the existing pairing or --pair for a new pairing." >&2
  exit 1
fi
if [ -z "$REPAIR" ] && [ -z "$PAIR_CODE" ]; then
  echo "Pairing code required. Get a code from the LexMet website or use --repair-antigravity." >&2
  exit 1
fi
if [ -n "$NO_ANTIGRAVITY" ] && [ -n "$REPAIR$ANTIGRAVITY$ANTIGRAVITY_ONLY$T3_PROFILE$ANTIGRAVITY_SINCE" ]; then
  echo "Use --no-antigravity on its own to turn off Antigravity for this pairing." >&2
  exit 1
fi

download_exact() {
  URL="$1"
  TARGET="$2"
  case "$URL" in
    "$ASSET_BASE/token-usage-collector.mjs"|"$ASSET_BASE/token-usage-collector.mjs.sha256")
      ;;
    *)
      echo "Download URL is outside the fixed allowlist. Installation stopped." >&2
      exit 1
      ;;
  esac
  HTTP_STATUS="$(curl --disable \
    --proto '=https' \
    --max-redirs 0 \
    --fail \
    --silent \
    --show-error \
    --write-out '%{http_code}' \
    --output "$TARGET" \
    "$URL")"
  case "$HTTP_STATUS" in
    2[0-9][0-9]) ;;
    *) echo "Unexpected download status: $HTTP_STATUS. Installation stopped." >&2; exit 1 ;;
  esac
}

is_bootstrap_node() {
  [ -n "$1" ] && [ -x "$1" ] &&
    "$1" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' >/dev/null 2>&1
}

find_bootstrap_node() {
  for CANDIDATE in "$(command -v node || true)" \
    /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node /opt/local/bin/node \
    "$HOME/.local/bin/node" "${NVM_DIR:-$HOME/.nvm}"/versions/node/*/bin/node \
    "$HOME"/.volta/tools/image/node/*/bin/node; do
    if is_bootstrap_node "$CANDIDATE"; then
      printf '%s\n' "$CANDIDATE"
      return 0
    fi
  done
  REMAINING_PATH="${PATH:-}:"
  while [ -n "$REMAINING_PATH" ]; do
    DIRECTORY="${REMAINING_PATH%%:*}"
    REMAINING_PATH="${REMAINING_PATH#*:}"
    if [ -n "$DIRECTORY" ] && is_bootstrap_node "$DIRECTORY/node"; then
      printf '%s\n' "$DIRECTORY/node"
      return 0
    fi
  done
  return 1
}

if ! NODE_BIN="$(find_bootstrap_node)"; then
  echo "Install Node.js 18 or newer before running this installer." >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR"
STAGE_DIR="$(mktemp -d "$INSTALL_DIR/.install.XXXXXX")"
trap 'rm -rf "$STAGE_DIR"' EXIT
trap 'exit 1' HUP INT TERM
COLLECTOR="$INSTALL_DIR/token-usage-collector.mjs"
STAGED_COLLECTOR="$STAGE_DIR/token-usage-collector.mjs"
download_exact "$ASSET_BASE/token-usage-collector.mjs" "$STAGED_COLLECTOR"
download_exact "$ASSET_BASE/token-usage-collector.mjs.sha256" "$STAGED_COLLECTOR.sha256"

PUBLISHED_EXPECTED="$(awk '{print $1}' "$STAGED_COLLECTOR.sha256")"
ACTUAL="$(sha256_file "$STAGED_COLLECTOR")"
if [ "$PUBLISHED_EXPECTED" != "$COLLECTOR_SHA256" ]; then
  echo "Published collector checksum mismatch. Installation stopped." >&2
  exit 1
fi
if [ "$COLLECTOR_SHA256" != "$ACTUAL" ]; then
  echo "Collector checksum verification failed. Installation stopped." >&2
  exit 1
fi

if [ -n "$PERSONAL" ]; then
  NODE_BIN="$("$NODE_BIN" "$STAGED_COLLECTOR" resolve-runtime --personal)"
elif [ -n "$NO_ANTIGRAVITY" ]; then
  NODE_BIN="$("$NODE_BIN" "$STAGED_COLLECTOR" resolve-runtime --no-antigravity)"
elif [ -n "$REPAIR$ANTIGRAVITY$ANTIGRAVITY_ONLY$T3_PROFILE" ]; then
  NODE_BIN="$("$NODE_BIN" "$STAGED_COLLECTOR" resolve-runtime --antigravity)"
else
  NODE_BIN="$("$NODE_BIN" "$STAGED_COLLECTOR" resolve-runtime)"
fi

if [ -n "$REPAIR" ]; then
  set -- repair-antigravity
else
  set -- pair --code "$PAIR_CODE"
  if [ -n "$PERSONAL" ]; then set -- "$@" --personal; fi
fi
if [ -n "$ANTIGRAVITY" ]; then
  set -- "$@" --antigravity
fi
if [ -n "$ANTIGRAVITY_ONLY" ]; then
  set -- "$@" --antigravity-only
fi
if [ -n "$NO_ANTIGRAVITY" ]; then
  set -- "$@" --no-antigravity
fi
if [ -n "$T3_PROFILE" ]; then
  set -- "$@" --antigravity-t3-profile "$T3_PROFILE"
fi
if [ -n "$ANTIGRAVITY_SINCE" ]; then
  set -- "$@" --antigravity-since "$ANTIGRAVITY_SINCE"
fi

if [ -n "$REPAIR" ]; then
  "$NODE_BIN" "$STAGED_COLLECTOR" "$@" --check
fi
mv -f "$STAGED_COLLECTOR" "$COLLECTOR"
mv -f "$STAGED_COLLECTOR.sha256" "$COLLECTOR.sha256"
"$NODE_BIN" "$COLLECTOR" "$@"
if [ -z "$REPAIR" ]; then
  "$NODE_BIN" "$COLLECTOR" finish-install
fi
