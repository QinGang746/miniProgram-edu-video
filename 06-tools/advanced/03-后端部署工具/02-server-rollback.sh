#!/usr/bin/env bash
# 微课学堂回滚脚本（服务器端执行）
# 用法：
#   bash rollback.sh --list
#   bash rollback.sh --code [备份文件名，默认最近一次 backend-*.tar.gz]
#   bash rollback.sh --db   [备份文件名，默认最近一次 weChat_edu-*.sql]
set -euo pipefail

REMOTE_BASE="${REMOTE_BASE:-/usr/qgTest_miniProgram/weChat-edu-video}"
SERVER_DIR="$REMOTE_BASE/03-server"
WEB_DIR="$REMOTE_BASE/04-web-upload"
H5_DIR="$REMOTE_BASE/06-web-h5"
BACKUP="${BACKUP:-$REMOTE_BASE/backend-backup}"
SQL_BACKUP="${SQL_BACKUP:-$REMOTE_BASE/sql-backup}"

APP_NAME="${APP_NAME:-wechat-edu-api}"
PORT="${PORT:-3100}"
DB_NAME="${DB_NAME:-weChat_edu}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:-}"
MYSQL_BIN="${MYSQL_BIN:-mysql}"
MYSQLDUMP_BIN="${MYSQLDUMP_BIN:-mysqldump}"

log() { printf '%s\n' "$*"; }

stop_old_service() {
  if command -v pm2 >/dev/null 2>&1; then
    if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
      pm2 delete "$APP_NAME" >/dev/null 2>&1 || true
      log "[OK] 已停止旧 PM2 进程：$APP_NAME"
    fi
  fi
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${PORT}/tcp" >/dev/null 2>&1 || true
  elif command -v lsof >/dev/null 2>&1; then
    lsof -ti tcp:"$PORT" 2>/dev/null | xargs -r kill -9 2>/dev/null || true
  elif command -v pkill >/dev/null 2>&1; then
    pkill -f "node .*src/server.js" 2>/dev/null || true
  fi
  sleep 1
}

start_and_check() {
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
    mkdir -p logs
    nohup node src/server.js > logs/server.out 2>&1 &
  fi
  local ok=0 body=""
  for _ in $(seq 1 15); do
    sleep 1
    body=$(curl -sS --max-time 3 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null || true)
    if printf '%s' "$body" | grep -q '"db":true'; then
      ok=1
      break
    fi
  done
  log "健康检查：$body"
  if [ "$ok" != "1" ]; then
    log "[ERROR] 回滚后健康检查未通过，最近日志："
    if command -v pm2 >/dev/null 2>&1; then
      pm2 logs "$APP_NAME" --lines 40 --nostream 2>/dev/null || true
    else
      tail -40 "$SERVER_DIR/logs/server.out" 2>/dev/null || true
    fi
    exit 1
  fi
}

list_backups() {
  log "============================================================"
  log " 可用备份"
  log "============================================================"
  log "代码备份（$BACKUP）："
  ls -1t "$BACKUP"/backend-*.tar.gz 2>/dev/null | head -10 || log "  （无）"
  log ""
  log "数据库备份（$SQL_BACKUP）："
  ls -1t "$SQL_BACKUP"/*.sql 2>/dev/null | head -10 || log "  （无）"
}

ACTION="${1:---list}"
case "$ACTION" in
  --list)
    list_backups
    exit 0
    ;;
  --code)
    TARGET="${2:-}"
    if [ -z "$TARGET" ]; then
      TARGET=$(ls -1t "$BACKUP"/backend-*.tar.gz 2>/dev/null | head -1 || true)
    elif [ "${TARGET#/}" = "$TARGET" ]; then
      TARGET="$BACKUP/$TARGET"
    fi
    if [ -z "$TARGET" ] || [ ! -f "$TARGET" ]; then
      log "[ERROR] 找不到代码备份：$TARGET"
      exit 1
    fi
    STAMP=$(date +%Y%m%d-%H%M%S)
    TMP=$(mktemp -d "/tmp/wechat-edu-rollback-$STAMP-XXXX")
    cleanup() { rm -rf "$TMP"; }
    trap cleanup EXIT
    log "============================================================"
    log " 代码回滚"
    log " 使用备份：$TARGET"
    log "============================================================"
    tar -xzf "$TARGET" -C "$TMP"
    if [ ! -f "$TMP/03-server/src/server.js" ]; then
      log "[ERROR] 备份包内缺少 03-server/src/server.js"
      exit 1
    fi
    if [ -d "$SERVER_DIR" ] && [ -n "$(ls -A "$SERVER_DIR" 2>/dev/null || true)" ]; then
      ITEMS=(03-server 04-web-upload)
      [ -d "$REMOTE_BASE/06-web-h5" ] && ITEMS+=(06-web-h5)
      tar -czf "$BACKUP/pre-rollback-$STAMP.tar.gz" -C "$REMOTE_BASE" \
        --exclude='03-server/node_modules' \
        --exclude='03-server/storage' \
        --exclude='03-server/logs' \
        --exclude='03-server/.env' \
        "${ITEMS[@]}" 2>/dev/null || true
      log "[OK] 已备份当前代码：$BACKUP/pre-rollback-$STAMP.tar.gz"
    fi
    stop_old_service
    mkdir -p "$SERVER_DIR" "$WEB_DIR" "$H5_DIR"
    cp -a "$TMP/03-server/." "$SERVER_DIR/"
    if [ -d "$TMP/04-web-upload" ]; then cp -a "$TMP/04-web-upload/." "$WEB_DIR/"; fi
    if [ -d "$TMP/06-web-h5" ]; then cp -a "$TMP/06-web-h5/." "$H5_DIR/"; fi
    log "[OK] 代码已还原"
    start_and_check
    log "============================================================"
    log " 代码回滚完成"
    log "============================================================"
    exit 0
    ;;
  --db)
    TARGET="${2:-}"
    if [ -z "$TARGET" ]; then
      TARGET=$(ls -1t "$SQL_BACKUP"/${DB_NAME}-*.sql 2>/dev/null | grep -v 'pre-rollback' | head -1 || true)
    elif [ "${TARGET#/}" = "$TARGET" ]; then
      TARGET="$SQL_BACKUP/$TARGET"
    fi
    if [ -z "$TARGET" ] || [ ! -f "$TARGET" ]; then
      log "[ERROR] 找不到数据库备份：$TARGET"
      exit 1
    fi
    STAMP=$(date +%Y%m%d-%H%M%S)
    export MYSQL_PWD="$DB_PASSWORD"
    MYSQL=("$MYSQL_BIN" --default-character-set=utf8mb4 -h"$DB_HOST" -P"$DB_PORT" -u"$DB_USER")
    log "============================================================"
    log " 数据库回滚"
    log " 使用备份：$TARGET"
    log " 数据库：$DB_NAME"
    log "============================================================"
    SAFETY="$SQL_BACKUP/${DB_NAME}-pre-rollback-$STAMP.sql"
    "$MYSQLDUMP_BIN" --default-character-set=utf8mb4 --single-transaction --routines --triggers \
      -h"$DB_HOST" -P"$DB_PORT" -u"$DB_USER" "$DB_NAME" > "$SAFETY" || true
    if [ -s "$SAFETY" ]; then log "[OK] 已备份当前数据库：$SAFETY"; fi
    "${MYSQL[@]}" "$DB_NAME" < "$TARGET"
    TABLES=$("${MYSQL[@]}" -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME'")
    log "[OK] 数据库已还原，表数量：$TABLES"
    log "============================================================"
    log " 数据库回滚完成"
    log "============================================================"
    exit 0
    ;;
  *)
    log "用法：bash $0 --list | --code [备份文件名] | --db [备份文件名]"
    exit 1
    ;;
esac
