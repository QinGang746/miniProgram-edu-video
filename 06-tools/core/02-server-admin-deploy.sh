#!/usr/bin/env bash
# 微课学堂后台管理系统（07-admin Next.js standalone）服务器端部署脚本
# 用法：
#   bash deploy-admin.sh /path/to/wechat-edu-admin-xxxx.tar.gz
#   bash deploy-admin.sh --status
#   bash deploy-admin.sh --restart
set -euo pipefail

REMOTE_BASE="${REMOTE_BASE:-/usr/qgTest_miniProgram/weChat-edu-video}"
ADMIN_DIR="${ADMIN_DIR:-$REMOTE_BASE/07-admin}"
BACKEND_DIR="${BACKEND_DIR:-$REMOTE_BASE/03-server}"
BACKEND_ENV="$BACKEND_DIR/.env"
INBOX="${INBOX:-$REMOTE_BASE/admin-inbox}"
BACKUP="${BACKUP:-$REMOTE_BASE/admin-backup}"
DONE="${DONE:-$REMOTE_BASE/admin-done}"

APP_NAME="${APP_NAME:-wechat-edu-admin}"
PORT="${PORT:-3200}"
HOSTNAME="${HOSTNAME:-127.0.0.1}"
BACKEND_BASE_URL="${BACKEND_BASE_URL:-http://127.0.0.1:3100}"
PUBLIC_URL="${PUBLIC_URL:-https://www.qg1601.top/admin/}"
PUBLIC_LOGIN_URL="${PUBLIC_LOGIN_URL:-https://www.qg1601.top/admin/login}"
PUBLIC_HEALTH_URL="${PUBLIC_HEALTH_URL:-https://www.qg1601.top/api/health}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
NPM_INSTALL_CMD="${NPM_INSTALL_CMD:-npm install --no-audit --no-fund --fetch-retries=2 --fetch-timeout=60000}"
NPM_REGISTRY="${NPM_REGISTRY:-}"
SOURCE_HASH="${SOURCE_HASH:-}"
FORCE_REBUILD="${FORCE_REBUILD:-0}"
NEED_RESTART_API=0

case "$KEEP_BACKUPS" in ''|*[!0-9]*) KEEP_BACKUPS=5 ;; esac

log() { printf '%s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*"; }

get_env_value() {
  local key="$1" file="${2:-$BACKEND_ENV}"
  [ -f "$file" ] || return 0
  grep -E "^${key}=" "$file" | tail -1 | cut -d= -f2- || true
}

gen_secret() {
  openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
}

ensure_backend_env() {
  if [ ! -f "$BACKEND_ENV" ]; then
    echo "[ERROR] 未找到后端环境文件：$BACKEND_ENV，请先部署 05-server 后端"
    exit 1
  fi
  local secret
  secret="$(get_env_value JWT_SECRET)"
  if [ -z "$secret" ]; then
    secret="$(gen_secret)"
    printf '\nJWT_SECRET=%s\n' "$secret" >> "$BACKEND_ENV"
    NEED_RESTART_API=1
    log "[OK] 后端 .env 已补充 JWT_SECRET"
  fi
  secret="$(get_env_value LOGIN_CODE_SECRET)"
  if [ -z "$secret" ]; then
    secret="$(gen_secret)"
    printf '\nLOGIN_CODE_SECRET=%s\nLOGIN_CODE_STEP_SECONDS=600\n' "$secret" >> "$BACKEND_ENV"
    NEED_RESTART_API=1
    log "[OK] 后端 .env 已补充 LOGIN_CODE_SECRET（后台登录验证码密钥）"
  fi
}

write_admin_env() {
  local db_host db_port db_user db_pass db_name jwt login_secret step
  db_host="$(get_env_value DB_HOST)"; db_host="${db_host:-127.0.0.1}"
  db_port="$(get_env_value DB_PORT)"; db_port="${db_port:-3306}"
  db_user="$(get_env_value DB_USER)"; db_user="${db_user:-root}"
  db_pass="$(get_env_value DB_PASSWORD)"
  db_name="$(get_env_value DB_NAME)"; db_name="${db_name:-weChat_edu}"
  jwt="$(get_env_value JWT_SECRET)"
  login_secret="$(get_env_value LOGIN_CODE_SECRET)"
  step="$(get_env_value LOGIN_CODE_STEP_SECONDS)"; step="${step:-600}"
  umask 077
  cat > "$ADMIN_DIR/.env.local" <<EOF
DB_HOST=${db_host}
DB_PORT=${db_port}
DB_USER=${db_user}
DB_PASSWORD=${db_pass}
DB_NAME=${db_name}

BACKEND_BASE_URL=${BACKEND_BASE_URL}
JWT_SECRET=${jwt}
LOGIN_CODE_SECRET=${login_secret}
LOGIN_CODE_STEP_SECONDS=${step}
SESSION_TTL_DAYS=7
SESSION_IDLE_HOURS=2
SESSION_COOKIE_NAME=wechat_edu_session
EOF
  chmod 600 "$ADMIN_DIR/.env.local"
  umask 022
  log "[OK] 已生成 $ADMIN_DIR/.env.local（与后端 .env 共享 JWT/验证码密钥）"
}

stop_old_service() {
  if command -v pm2 >/dev/null 2>&1; then
    if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
      pm2 delete "$APP_NAME" >/dev/null 2>&1 || true
      sleep 1
      if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
        warn "旧 PM2 进程删除后仍存在，稍后将尝试 restart"
      else
        log "[OK] 已停止并移除旧 PM2 进程：$APP_NAME"
      fi
    else
      log "[INFO] PM2 中无旧进程：$APP_NAME"
    fi
  fi
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${PORT}/tcp" >/dev/null 2>&1 || true
  elif command -v lsof >/dev/null 2>&1; then
    lsof -ti tcp:"$PORT" 2>/dev/null | xargs -r kill -9 2>/dev/null || true
  fi
  sleep 1
}

check_local_health() {
  local code="" i
  for i in $(seq 1 30); do
    code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:${PORT}/admin/login" 2>/dev/null || true)
    if [ "$code" = "200" ] || [ "$code" = "307" ] || [ "$code" = "308" ]; then
      log "[OK] 后台本地健康检查通过（HTTP $code）：http://127.0.0.1:${PORT}/admin/login"
      return 0
    fi
    sleep 1
  done
  warn "后台本地健康检查未通过（最后 HTTP ${code:-无响应}），最近日志："
  if command -v pm2 >/dev/null 2>&1; then
    pm2 logs "$APP_NAME" --lines 40 --nostream 2>/dev/null || true
  fi
  return 1
}

restart_backend_if_needed() {
  if [ "$NEED_RESTART_API" != "1" ]; then return 0; fi
  if command -v pm2 >/dev/null 2>&1 && pm2 describe wechat-edu-api >/dev/null 2>&1; then
    log "[INFO] 后端 .env 有新增密钥，重启 wechat-edu-api ..."
    pm2 restart wechat-edu-api --update-env >/dev/null 2>&1 || true
  else
    warn "后端 .env 已补充密钥，请手动重启后端服务加载新配置"
  fi
}

start_admin_pm2() {
  if [ ! -f "$ADMIN_DIR/start-standalone.sh" ]; then
    echo "[ERROR] 缺少启动脚本：$ADMIN_DIR/start-standalone.sh"
    exit 1
  fi
  chmod +x "$ADMIN_DIR/start-standalone.sh"
  if command -v pm2 >/dev/null 2>&1; then
    export PORT HOSTNAME NODE_ENV=production
    if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
      log "[INFO] PM2 已存在 $APP_NAME，执行 restart --update-env"
      pm2 restart "$APP_NAME" --update-env
    else
      pm2 start "$ADMIN_DIR/start-standalone.sh" --name "$APP_NAME" --interpreter bash
    fi
    pm2 save >/dev/null 2>&1 || true
  else
    mkdir -p "$ADMIN_DIR/logs"
    nohup bash "$ADMIN_DIR/start-standalone.sh" > "$ADMIN_DIR/logs/server.out" 2>&1 &
  fi
}

check_public_url() {
  local code=""
  log ""
  log "============================================================"
  log "  后台管理系统访问信息"
  log "============================================================"
  log "  后台地址：$PUBLIC_URL"
  log "  登录地址：$PUBLIC_LOGIN_URL"
  if command -v curl >/dev/null 2>&1; then
    local body_file body_ok
    body_file=$(mktemp)
    code=$(curl -k -s -L -o "$body_file" -w '%{http_code}' --max-time 10 "$PUBLIC_URL" 2>/dev/null || true)
    body_ok=0
    if [ -s "$body_file" ] && grep -q '_next/static' "$body_file"; then body_ok=1; fi
    rm -f "$body_file"
    if [ "$code" = "200" ] && [ "$body_ok" = "1" ]; then
      log "  公网检查：可访问后台页面（HTTP $code）"
    else
      warn "公网访问返回 HTTP ${code:-无响应} 且不是后台页面（可能被网页版 H5 的 SPA fallback 接管）；请确认 Nginx 已配置 /admin/ 反向代理："
      log "    location = /admin { return 301 /admin/; }"
      log "    location /admin/ {"
      log "        proxy_pass http://127.0.0.1:${PORT};"
      log "        proxy_http_version 1.1;"
      log "        proxy_set_header Host \$host;"
      log "        proxy_set_header X-Real-IP \$remote_addr;"
      log "        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;"
      log "        proxy_set_header X-Forwarded-Proto \$scheme;"
      log "        client_max_body_size 20m;"
      log "    }"
      log "  修改后执行：nginx -t && systemctl reload nginx"
    fi
    if [ -n "$PUBLIC_HEALTH_URL" ]; then
      local api_code
      api_code=$(curl -k -s -o /dev/null -w '%{http_code}' --max-time 8 "$PUBLIC_HEALTH_URL" 2>/dev/null || true)
      log "  后端接口：$PUBLIC_HEALTH_URL（HTTP ${api_code:-无响应}）"
    fi
  fi
  log "============================================================"
}

show_status() {
  log "============================================================"
  log " 微课学堂后台管理系统状态"
  log "============================================================"
  log "代码目录：$ADMIN_DIR"
  log "端口：$PORT"
  log "访问地址：$PUBLIC_URL"
  log ""
  log "PM2："
  if command -v pm2 >/dev/null 2>&1; then
    pm2 describe "$APP_NAME" 2>/dev/null | sed -n '1,25p' || log "未找到 PM2 应用：$APP_NAME"
  else
    log "pm2 未安装"
  fi
  log ""
  log "本地健康检查（http://127.0.0.1:${PORT}/admin/login）："
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' --max-time 5 "http://127.0.0.1:${PORT}/admin/login" 2>/dev/null || log "不可访问"
  log ""
  log "最近备份："
  ls -1t "$BACKUP"/admin-*.tar.gz 2>/dev/null | head -5 || true
  check_public_url
}

if [ "${1:-}" = "--status" ]; then
  show_status
  exit 0
fi

if [ "${1:-}" = "--restart" ]; then
  ensure_backend_env
  stop_old_service
  start_admin_pm2
  restart_backend_if_needed
  check_local_health || exit 1
  check_public_url
  exit 0
fi

ARCHIVE="${1:-}"
if [ -z "$ARCHIVE" ] || [ ! -f "$ARCHIVE" ]; then
  echo "[ERROR] 找不到后台部署包：$ARCHIVE"
  echo "用法：bash $0 /path/to/wechat-edu-admin-xxxx.tar.gz"
  exit 1
fi

STAMP=$(date +%Y%m%d-%H%M%S)
TMP=$(mktemp -d "/tmp/wechat-edu-admin-$STAMP-XXXX")
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

log "============================================================"
log " 微课学堂后台管理系统部署"
log " 时间：$(date '+%Y-%m-%d %H:%M:%S')"
log " 包：$ARCHIVE"
log " 目标目录：$ADMIN_DIR"
log "============================================================"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] 服务器缺少 node 或 npm（需要 Node.js 20+ 构建 Next.js）"
  exit 1
fi
log "[INFO] node $(node -v) / npm $(npm -v)"

ensure_backend_env

log "[1/7] 解压并校验"
tar -xzf "$ARCHIVE" -C "$TMP"
if [ ! -d "$TMP/07-admin" ] || [ ! -f "$TMP/07-admin/package.json" ] || [ ! -f "$TMP/07-admin/next.config.ts" ]; then
  echo "[ERROR] 包内缺少 07-admin/package.json 或 next.config.ts"
  exit 1
fi
mkdir -p "$ADMIN_DIR" "$INBOX" "$BACKUP" "$DONE"

# 源码未变化且服务健康时跳过安装/构建/重启（避免每次代码部署都重建 Next.js 拖垮小内存服务器）
if [ "$FORCE_REBUILD" != "1" ] && [ -n "$SOURCE_HASH" ] && [ -f "$ADMIN_DIR/.deploy-hash" ] && [ "$(cat "$ADMIN_DIR/.deploy-hash" 2>/dev/null || true)" = "$SOURCE_HASH" ]; then
  SKIP_HCODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:${PORT}/admin/login" 2>/dev/null || true)
  if [ "$SKIP_HCODE" = "200" ] || [ "$SKIP_HCODE" = "307" ] || [ "$SKIP_HCODE" = "308" ]; then
    log "[SKIP] 后台源码未变化（$SOURCE_HASH），跳过依赖安装/构建/重启"
    mv "$ARCHIVE" "$DONE/" 2>/dev/null || true
    check_public_url
    exit 0
  fi
fi

log "[2/7] 备份现有后台代码"
BACKUP_FILE="$BACKUP/admin-$STAMP.tar.gz"
if [ -d "$ADMIN_DIR" ] && [ -n "$(ls -A "$ADMIN_DIR" 2>/dev/null || true)" ]; then
  tar -czf "$BACKUP_FILE" -C "$REMOTE_BASE" \
    --exclude='07-admin/node_modules' --exclude='07-admin/.next' \
    --exclude='07-admin/.env.local' --exclude='07-admin/logs' \
    "07-admin" 2>/dev/null || true
  [ -f "$BACKUP_FILE" ] && log "[OK] 已备份：$BACKUP_FILE" || warn "备份失败，继续部署"
else
  log "[INFO] 首次部署，无需备份"
fi

log "[3/7] 停止旧后台服务"
stop_old_service

log "[4/7] 覆盖后台代码并生成环境配置"
mkdir -p "$ADMIN_DIR"
# 保留 node_modules / .next / .env.local / logs，只替换源码文件，减少重复安装依赖
find "$ADMIN_DIR" -mindepth 1 -maxdepth 1   ! -name node_modules ! -name .next ! -name .env.local ! -name logs   -exec rm -rf {} + 2>/dev/null || true
cp -a "$TMP/07-admin/." "$ADMIN_DIR/"
chmod +x "$ADMIN_DIR/start-standalone.sh" 2>/dev/null || true
write_admin_env
log "[OK] 代码已覆盖（保留服务器 .env 不受影响）"

log "[5/7] 安装依赖"
cd "$ADMIN_DIR"
LOCK_SHA=""
if [ -f package-lock.json ]; then LOCK_SHA=$(sha256sum package-lock.json | awk '{print $1}'); fi
NEED_INSTALL=1
if [ -d node_modules ] && [ -f node_modules/.lock-sha256 ] && [ -n "$LOCK_SHA" ] && [ "$(cat node_modules/.lock-sha256 2>/dev/null || true)" = "$LOCK_SHA" ]; then
  NEED_INSTALL=0
fi
if [ "$NEED_INSTALL" = "1" ]; then
  log "[INFO] 安装/更新依赖（复用 node_modules 缓存，优先离线包）"
  if [ -n "$NPM_REGISTRY" ]; then
    npm install --no-audit --no-fund --registry="$NPM_REGISTRY" --fetch-retries=2 --fetch-timeout=60000 --prefer-offline
  else
    # shellcheck disable=SC2086
    $NPM_INSTALL_CMD --prefer-offline
  fi
  if [ -n "$LOCK_SHA" ]; then echo "$LOCK_SHA" > node_modules/.lock-sha256; fi
else
  log "[SKIP] package-lock 未变化，复用已有 node_modules"
fi

log "[6/7] 构建 Next.js（next build --webpack）"
export NEXT_TELEMETRY_DISABLED=1
if ! npm run build; then
  echo "[ERROR] 后台构建失败，请查看上方日志（服务器需要 Node.js 20+ 与足够内存）"
  exit 1
fi
if [ ! -f "$ADMIN_DIR/.next/standalone/server.js" ]; then
  echo "[ERROR] 构建产物缺少 .next/standalone/server.js"
  exit 1
fi
mkdir -p "$ADMIN_DIR/.next/standalone/.next"
cp -a "$ADMIN_DIR/.next/static" "$ADMIN_DIR/.next/standalone/.next/static"
if [ -d "$ADMIN_DIR/public" ]; then
  cp -a "$ADMIN_DIR/public" "$ADMIN_DIR/.next/standalone/public"
fi
log "[OK] 构建完成"

log "[7/7] 启动服务并健康检查"
start_admin_pm2
restart_backend_if_needed
if ! check_local_health; then
  exit 1
fi
if [ -n "$SOURCE_HASH" ]; then echo "$SOURCE_HASH" > "$ADMIN_DIR/.deploy-hash"; fi

mv "$ARCHIVE" "$DONE/" 2>/dev/null || true
if [ "$KEEP_BACKUPS" -gt 0 ]; then
  ls -1t "$BACKUP"/admin-*.tar.gz 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f || true
fi

check_public_url
log "[OK] 后台管理系统部署完成"
