#!/usr/bin/env bash
# 微课学堂后台管理系统（Next.js standalone）启动脚本
# 用法：由 PM2 调用（interpreter: bash），或手动 bash start-standalone.sh
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STANDALONE="$DIR/.next/standalone"

if [ ! -f "$STANDALONE/server.js" ]; then
  echo "[ERROR] 未找到 $STANDALONE/server.js，请先执行 next build" >&2
  exit 1
fi

export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-3200}"
export HOSTNAME="${HOSTNAME:-127.0.0.1}"

cd "$STANDALONE"
if [ -f "$DIR/.env.local" ] && node --env-file="$DIR/.env.local" -e "process.exit(0)" >/dev/null 2>&1; then
  exec node --env-file="$DIR/.env.local" server.js
fi
if [ -f "$DIR/.env.local" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$DIR/.env.local"
  set +a
fi
exec node server.js
