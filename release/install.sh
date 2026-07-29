#!/bin/sh
set -eu

PAIR_CODE=""
ASSET_BASE="https://www.lexmet.com/collector"
INSTALL_DIR="${HOME}/.token-usage/app"
COLLECTOR_SHA256="f1c2af9408f44f414f2aa74565f658f3dba9a2ee2cf393a0cbe0548dfef0f06f"

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --pair)
      PAIR_CODE="${2:-}"
      shift 2
      ;;
    *)
      echo "不支持的安装参数：$1" >&2
      exit 1
      ;;
  esac
done

if [ -z "$PAIR_CODE" ]; then
  echo "缺少配对码，请在词元用量网站重新生成。" >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR"

download_exact() {
  URL="$1"
  TARGET="$2"
  case "$URL" in
    "$ASSET_BASE/token-usage-collector.mjs"|"$ASSET_BASE/token-usage-collector.mjs.sha256")
      ;;
    *)
      echo "下载目标不在固定白名单中，已停止安装。" >&2
      exit 1
      ;;
  esac
  curl \
    --proto '=https' \
    --max-redirs 0 \
    --fail \
    --silent \
    --show-error \
    "$URL" \
    --output "$TARGET"
}

if ! command -v node >/dev/null 2>&1; then
  echo "需要预先安装 Node.js 18 或更新版本；本脚本不会访问其他网站代为安装。" >&2
  exit 1
fi
NODE_BIN="$(command -v node)"
NODE_MAJOR="$("$NODE_BIN" -p 'Number(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "当前 Node.js 版本过低，需要 Node.js 18 或更新版本。" >&2
  exit 1
fi

COLLECTOR="$INSTALL_DIR/token-usage-collector.mjs"
download_exact "$ASSET_BASE/token-usage-collector.mjs" "$COLLECTOR"
download_exact "$ASSET_BASE/token-usage-collector.mjs.sha256" "$COLLECTOR.sha256"

PUBLISHED_EXPECTED="$(awk '{print $1}' "$COLLECTOR.sha256")"
ACTUAL="$(sha256_file "$COLLECTOR")"
if [ "$PUBLISHED_EXPECTED" != "$COLLECTOR_SHA256" ]; then
  echo "采集器发布校验值不一致，已停止安装。" >&2
  exit 1
fi
if [ "$COLLECTOR_SHA256" != "$ACTUAL" ]; then
  echo "采集器完整性校验失败，已停止安装。" >&2
  exit 1
fi

CLI_DIR="${HOME}/.local/bin"
CLI="$CLI_DIR/token-usage"
mkdir -p "$CLI_DIR"
cat > "$CLI" <<EOF
#!/bin/sh
exec "$NODE_BIN" "$COLLECTOR" "\$@"
EOF
chmod 0755 "$CLI"

"$NODE_BIN" "$COLLECTOR" pair --code "$PAIR_CODE"
"$NODE_BIN" "$COLLECTOR" service install
"$NODE_BIN" "$COLLECTOR" run --once
"$NODE_BIN" "$COLLECTOR" status
echo "管理命令：$CLI status"
