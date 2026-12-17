#!/usr/bin/env bash
# 微课学堂后端部署脚本（服务器端执行）
# 用法：bash deploy-backend.sh /path/to/wechat-edu-backend-xxxx.tar.gz
#       bash deploy-backend.sh --status
set -euo pipefail

REMOTE_BASE="${REMOTE_BASE:-/usr/qgTest_miniProgram/weChat-edu-video}"
SERVER_DIR="$REMOTE_BASE/03-server"
WEB_DIR="$REMOTE_BASE/04-web-upload"
H5_DIR="$REMOTE_BASE/06-web-h5"
INBOX="${INBOX:-$REMOTE_BASE/backend-inbox}"
BACKUP="${BACKUP:-$REMOTE_BASE/backend-backup}"
DONE="${DONE:-$REMOTE_BASE/backend-done}"
MEDIA_ROOT="${MEDIA_ROOT:-/usr/qgTest_miniProgram/edu}"
PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-https://www.qg1601.top}"
WEB_UPLOAD_URL="${WEB_UPLOAD_URL:-https://www.qg1601.top/upload}"

APP_NAME="${APP_NAME:-wechat-edu-api}"
PORT="${PORT:-3100}"
NODE_ENV="${NODE_ENV:-production}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:-}"
DB_NAME="${DB_NAME:-weChat_edu}"
AUTH_MODE="${AUTH_MODE:-mock}"
TEACHER_INVITE_CODE="${TEACHER_INVITE_CODE:-EDU2026}"
AUTO_APPROVE_TEACHER="${AUTO_APPROVE_TEACHER:-true}"
MOCK_PAY="${MOCK_PAY:-true}"
KEEP_BACKUPS="${KEEP_BACKUPS:-10}"
JWT_SECRET="${JWT_SECRET:-}"

case "$KEEP_BACKUPS" in
  ''|*[!0-9]*) KEEP_BACKUPS=10 ;;
esac

log() { printf '%s\n' "$*"; }

stop_old_service() {
  if command -v pm2 >/dev/null 2>&1; then
    if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
      pm2 delete "$APP_NAME" >/dev/null 2>&1 || true
      log "[OK] 已停止并移除旧 PM2 进程：$APP_NAME"
    else
      log "[INFO] PM2 中无旧进程：$APP_NAME"
    fi
  fi
  # 兜底：释放端口上残留的旧进程
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${PORT}/tcp" >/dev/null 2>&1 || true
  elif command -v lsof >/dev/null 2>&1; then
    lsof -ti tcp:"$PORT" 2>/dev/null | xargs -r kill -9 2>/dev/null || true
  elif command -v pkill >/dev/null 2>&1; then
    pkill -f "node .*src/server.js" 2>/dev/null || true
  fi
  sleep 1
}

show_status() {
  log "============================================================"
  log " 微课学堂后端状态"
  log "============================================================"
  log "代码目录：$SERVER_DIR"
  log "上传页目录：$WEB_DIR"
  log "网页版目录：$H5_DIR"
  log "媒体目录：$MEDIA_ROOT"
  log "端口：$PORT"
  log ""
  log "PM2："
  if command -v pm2 >/dev/null 2>&1; then
    pm2 describe "$APP_NAME" 2>/dev/null | sed -n '1,25p' || log "未找到 PM2 应用：$APP_NAME"
  else
    log "pm2 未安装"
  fi
  log ""
  log "健康检查："
  curl -sS --max-time 5 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null || log "API 不可访问"
  log ""
  log "目录："
  ls -la "$SERVER_DIR" 2>/dev/null | head -20 || true
  log ""
  log "最近备份："
  ls -1t "$BACKUP"/*.tar.gz 2>/dev/null | head -5 || true
}

if [ "${1:-}" = "--status" ]; then
  show_status
  exit 0
fi

if [ "${1:-}" = "--restart" ]; then
  log "============================================================"
  log " 微课学堂 · 重启服务"
  log "============================================================"
  if [ ! -f "$SERVER_DIR/src/server.js" ]; then
    echo "[ERROR] 未找到后端代码：$SERVER_DIR/src/server.js"
    exit 1
  fi
  log "[1/3] 停止旧服务"
  stop_old_service
  log "[2/3] 启动服务"
  cd "$SERVER_DIR"
  if command -v pm2 >/dev/null 2>&1; then
    if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
      pm2 restart "$APP_NAME" --update-env
    else
      pm2 start ecosystem.config.js --only "$APP_NAME" --env production
    fi
    pm2 save >/dev/null 2>&1 || true
  else
    mkdir -p logs
    nohup node src/server.js > logs/server.out 2>&1 &
  fi
  log "[3/3] 健康检查"
  HEALTH_OK=0
  BODY=""
  for _ in $(seq 1 15); do
    sleep 1
    BODY=$(curl -sS --max-time 3 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null || true)
    if printf '%s' "$BODY" | grep -q '"db":true'; then
      HEALTH_OK=1
      break
    fi
  done
  log "响应：$BODY"
  if [ "$HEALTH_OK" != "1" ]; then
    log "[ERROR] 重启后健康检查未通过，最近日志："
    if command -v pm2 >/dev/null 2>&1; then
      pm2 logs "$APP_NAME" --lines 40 --nostream 2>/dev/null || true
    else
      tail -40 "$SERVER_DIR/logs/server.out" 2>/dev/null || true
    fi
    exit 1
  fi
  log "============================================================"
  log " 重启服务完成"
  log "============================================================"
  exit 0
fi

ARCHIVE="${1:-}"
if [ -z "$ARCHIVE" ] || [ ! -f "$ARCHIVE" ]; then
  echo "[ERROR] 找不到后端包：$ARCHIVE"
  echo "用法：bash $0 /path/to/wechat-edu-backend-xxxx.tar.gz"
  exit 1
fi

STAMP=$(date +%Y%m%d-%H%M%S)
TMP=$(mktemp -d "/tmp/wechat-edu-backend-$STAMP-XXXX")
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

log "============================================================"
log " 微课学堂后端部署"
log " 时间：$(date '+%Y-%m-%d %H:%M:%S')"
log " 包：$ARCHIVE"
log " 代码目录：$SERVER_DIR"
log "============================================================"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] 服务器缺少 node 或 npm"
  exit 1
fi
log "[INFO] node $(node -v) / npm $(npm -v)"

log "[1/7] 解压并校验"
tar -xzf "$ARCHIVE" -C "$TMP"
if [ ! -f "$TMP/03-server/src/server.js" ]; then
  echo "[ERROR] 包内缺少 03-server/src/server.js"
  exit 1
fi
if [ ! -f "$TMP/04-web-upload/index.html" ]; then
  echo "[ERROR] 包内缺少 04-web-upload/index.html"
  exit 1
fi
if [ ! -f "$TMP/06-web-h5/index.html" ]; then
  echo "[ERROR] 包内缺少 06-web-h5/index.html"
  exit 1
fi
mkdir -p "$SERVER_DIR" "$WEB_DIR" "$H5_DIR" "$INBOX" "$BACKUP" "$DONE" "$MEDIA_ROOT"

log "[2/7] 备份现有代码"
BACKUP_FILE="$BACKUP/backend-$STAMP.tar.gz"
if [ -d "$SERVER_DIR" ] && [ -n "$(ls -A "$SERVER_DIR" 2>/dev/null || true)" ]; then
  BACKUP_ITEMS=(03-server 04-web-upload)
  [ -d "$REMOTE_BASE/06-web-h5" ] && BACKUP_ITEMS+=(06-web-h5)
  tar -czf "$BACKUP_FILE" -C "$REMOTE_BASE" \
    --exclude='03-server/node_modules' \
    --exclude='03-server/storage' \
    --exclude='03-server/logs' \
    --exclude='03-server/.env' \
    "${BACKUP_ITEMS[@]}" 2>/dev/null || true
  if [ -f "$BACKUP_FILE" ]; then
    log "[OK] 已备份：$BACKUP_FILE"
  else
    log "[WARN] 备份失败，继续部署"
  fi
else
  log "[INFO] 首次部署，无需备份"
fi

log "[3/7] 停止旧服务"
stop_old_service

log "[4/7] 覆盖代码"
cp -a "$TMP/03-server/." "$SERVER_DIR/"
cp -a "$TMP/04-web-upload/." "$WEB_DIR/"
cp -a "$TMP/06-web-h5/." "$H5_DIR/"
mkdir -p "$SERVER_DIR/logs"
find "$SERVER_DIR" -path "$SERVER_DIR/node_modules" -prune -o -type f -exec chmod 644 {} +
find "$SERVER_DIR" -path "$SERVER_DIR/node_modules" -prune -o -type d -exec chmod 755 {} +
find "$WEB_DIR" -type f -exec chmod 644 {} +
find "$WEB_DIR" -type d -exec chmod 755 {} +
find "$H5_DIR" -type f -exec chmod 644 {} +
find "$H5_DIR" -type d -exec chmod 755 {} +
log "[OK] 代码已覆盖（后端 + 上传页 + 网页版）；服务器 .env 不会被覆盖"

log "[5/7] 生成或保留 .env"
if [ -f "$SERVER_DIR/.env" ]; then
  log "[OK] 保留已有 .env"
  if ! grep -q '^LOGIN_CODE_SECRET=' "$SERVER_DIR/.env"; then
    CODE_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
    printf '\nLOGIN_CODE_SECRET=%s\nLOGIN_CODE_STEP_SECONDS=600\n' "$CODE_SECRET" >> "$SERVER_DIR/.env"
    log "[OK] .env 已补充 LOGIN_CODE_SECRET（用于后台登录验证码）"
  fi
else
  if [ -z "$JWT_SECRET" ]; then
    JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  fi
  CODE_SECRET="${LOGIN_CODE_SECRET:-$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")}"
  umask 077
  {
    printf 'NODE_ENV=%s\n' "$NODE_ENV"
    printf 'PORT=%s\n' "$PORT"
    printf 'TRUST_PROXY=0\n'
    printf 'PUBLIC_BASE_URL=%s\n' "$PUBLIC_BASE_URL"
    printf 'WEB_UPLOAD_URL=%s\n' "$WEB_UPLOAD_URL"
    printf 'DB_HOST=%s\n' "$DB_HOST"
    printf 'DB_PORT=%s\n' "$DB_PORT"
    printf 'DB_USER=%s\n' "$DB_USER"
    printf 'DB_PASSWORD=%s\n' "$DB_PASSWORD"
    printf 'DB_NAME=%s\n' "$DB_NAME"
    printf 'DB_POOL_SIZE=10\n'
    printf 'JWT_SECRET=%s\n' "$JWT_SECRET"
    printf 'JWT_EXPIRES_IN=7d\n'
    printf 'JWT_UPLOAD_EXPIRES_IN=30m\n'
    printf 'LOGIN_CODE_SECRET=%s\n' "$CODE_SECRET"
    printf 'LOGIN_CODE_STEP_SECONDS=600\n'
    printf 'AUTH_MODE=%s\n' "$AUTH_MODE"
    printf 'TEACHER_INVITE_CODE=%s\n' "$TEACHER_INVITE_CODE"
    printf 'AUTO_APPROVE_TEACHER=%s\n' "$AUTO_APPROVE_TEACHER"
    printf 'MOCK_PAY=%s\n' "$MOCK_PAY"
    printf 'MEDIA_ROOT=%s\n' "$MEDIA_ROOT"
    printf 'AI_PROVIDER=mock\n'
  } > "$SERVER_DIR/.env"
  chmod 600 "$SERVER_DIR/.env"
  umask 022
  log "[OK] 已生成 $SERVER_DIR/.env"
fi

log "[6/7] 安装依赖并启动服务"
cd "$SERVER_DIR"
npm install --omit=dev --no-audit --no-fund

if command -v pm2 >/dev/null 2>&1; then
  if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
    pm2 restart "$APP_NAME" --update-env
  else
    pm2 start ecosystem.config.js --only "$APP_NAME" --env production
  fi
  pm2 save >/dev/null 2>&1 || true
else
  log "[WARN] 未安装 pm2，使用 nohup 启动"
  mkdir -p logs
  nohup node src/server.js > logs/server.out 2>&1 &
fi

log "[7/7] 健康检查"
HEALTH_OK=0
BODY=""
for _ in $(seq 1 15); do
  sleep 1
  BODY=$(curl -sS --max-time 3 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null || true)
  if printf '%s' "$BODY" | grep -q '"db":true'; then
    HEALTH_OK=1
    break
  fi
done
log "响应：$BODY"
if [ "$HEALTH_OK" != "1" ]; then
  log "[ERROR] 健康检查未通过，最近日志："
  if command -v pm2 >/dev/null 2>&1; then
    pm2 logs "$APP_NAME" --lines 40 --nostream 2>/dev/null || true
  else
    tail -40 "$SERVER_DIR/logs/server.out" 2>/dev/null || true
  fi
  exit 1
fi

mv "$ARCHIVE" "$DONE/"
log "[OK] 包已归档：$DONE/$(basename "$ARCHIVE")"

if [ "$KEEP_BACKUPS" -gt 0 ]; then
  ls -1t "$BACKUP"/*.tar.gz 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f || true
fi

log "============================================================"
log " 后端部署完成"
log " 健康检查：$BODY"
log " 访问：$PUBLIC_BASE_URL/api/health"
log "============================================================"
