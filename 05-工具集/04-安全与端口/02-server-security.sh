#!/usr/bin/env bash
# 微课学堂安全模式 / 测试端口控制（服务器端执行）
# 用法：
#   bash security.sh status
#   bash security.sh port-on
#   bash security.sh port-off
#   bash security.sh test-mode
#   bash security.sh secure-mode
#   WX_APPID=... WX_APP_SECRET=... ADMIN_OPENIDS=... bash security.sh set-wx
set -euo pipefail

SERVER_DIR="${SERVER_DIR:-/usr/qgTest_miniProgram/weChat-edu-video/03-server}"
ENV_FILE="$SERVER_DIR/.env"
APP_NAME="${APP_NAME:-wechat-edu-api}"
PORT="${PORT:-3100}"
HEALTH_RETRIES="${HEALTH_RETRIES:-8}"

WX_APPID="${WX_APPID:-}"
WX_APP_SECRET="${WX_APP_SECRET:-}"
ADMIN_OPENIDS="${ADMIN_OPENIDS:-}"

log() { printf '%s\n' "$*"; }

if [ ! -f "$ENV_FILE" ]; then
  echo "[ERROR] 找不到 $ENV_FILE，请先部署后端"
  exit 1
fi
if ! command -v pm2 >/dev/null 2>&1; then
  echo "[ERROR] 服务器没有 pm2"
  exit 1
fi

set_env() {
  local key="$1" value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k{print k"="v; next} {print}' "$ENV_FILE" > "$ENV_FILE.tmp"
    mv "$ENV_FILE.tmp" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
  chmod 600 "$ENV_FILE"
}

backup_env() {
  local b="$SERVER_DIR/.env.bak-$(date +%Y%m%d-%H%M%S)"
  cp -p "$ENV_FILE" "$b"
  chmod 600 "$b"
  log "[OK] 已备份 .env：$b"
}

start_app() {
  if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
    pm2 restart "$APP_NAME" --update-env >/dev/null
  else
    (cd "$SERVER_DIR" && pm2 start ecosystem.config.js --only "$APP_NAME" --env production >/dev/null)
  fi
  pm2 save >/dev/null 2>&1 || true
}

stop_app() {
  pm2 stop "$APP_NAME" >/dev/null 2>&1 || true
}

health_check() {
  local i body
  for i in $(seq 1 "$HEALTH_RETRIES"); do
    sleep 1
    body=$(curl -sS --max-time 3 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null || true)
    if printf '%s' "$body" | grep -q '"db":true'; then
      log "健康检查：$body"
      return 0
    fi
  done
  log "[ERROR] 健康检查未通过"
  pm2 logs "$APP_NAME" --lines 30 --nostream 2>/dev/null || true
  return 1
}

show_status() {
  log "============================================================"
  log " 微课学堂安全模式 / 测试端口"
  log "============================================================"
  log "服务器目录：$SERVER_DIR"
  log ".env 文件：$ENV_FILE"
  log "PM2 应用：$APP_NAME"
  log "端口：$PORT"
  log ""
  log "认证 / 支付配置："
  grep -E '^(NODE_ENV|AUTH_MODE|AUTO_APPROVE_TEACHER|MOCK_PAY|WX_APPID|ADMIN_OPENIDS)=' "$ENV_FILE" 2>/dev/null || true
  log ""
  wx_appid=$(grep -E '^WX_APPID=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)
  wx_secret=$(grep -E '^WX_APP_SECRET=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)
  admin_openids=$(grep -E '^ADMIN_OPENIDS=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)
  log "微信参数完整性："
  [ -n "$wx_appid" ] && log "  WX_APPID=SET" || log "  WX_APPID=EMPTY"
  [ -n "$wx_secret" ] && log "  WX_APP_SECRET=SET" || log "  WX_APP_SECRET=EMPTY"
  [ -n "$admin_openids" ] && log "  ADMIN_OPENIDS=SET" || log "  ADMIN_OPENIDS=EMPTY"
  log ""
  log "PM2 状态："
  pm2 describe "$APP_NAME" 2>/dev/null | grep -E 'status|restarts|uptime|script path' | head -6 || log "未找到 $APP_NAME"
  log ""
  log "端口监听："
  ss -lntp 2>/dev/null | grep ":$PORT " || log "端口 $PORT 未监听"
  log ""
  log "本机健康检查："
  curl -sS --max-time 3 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null || log "API 不可访问"
  log ""
}

case "${1:-status}" in
  status)
    show_status
    ;;
  port-on)
    log "[INFO] 启动后端，开启 $PORT 测试端口"
    start_app
    health_check
    log "[OK] 测试端口已开启"
    log "[提示] 外网是否可访问还取决于云安全组是否放行 TCP $PORT"
    ;;
  port-off)
    log "[INFO] 停止后端，关闭 $PORT 测试端口"
    stop_app
    sleep 1
    if ss -lntp 2>/dev/null | grep -q ":$PORT "; then
      log "[WARN] 端口 $PORT 仍在监听，请检查其他进程"
    else
      log "[OK] 端口 $PORT 已关闭"
    fi
    ;;
  test-mode)
    log "[INFO] 切换测试模式：mock 登录 + 自动审核 + 模拟支付"
    backup_env
    set_env AUTH_MODE mock
    set_env AUTO_APPROVE_TEACHER true
    set_env MOCK_PAY true
    start_app
    health_check
    log "[OK] 测试模式已开启"
    log "[警告] 公网可调用 dev-login，测试期请限制安全组来源 IP"
    ;;
  secure-mode)
    current_appid=$(grep -E '^WX_APPID=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)
    current_secret=$(grep -E '^WX_APP_SECRET=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)
    if [ -z "$current_appid" ] || [ -z "$current_secret" ]; then
      log "[ERROR] WX_APPID / WX_APP_SECRET 还没有配置，不能切安全模式"
      log "        请先用菜单 6 或 set-wx 配置微信参数"
      exit 1
    fi
    log "[INFO] 切换安全模式：wx 登录 + 关闭自动审核 + 关闭模拟支付"
    backup_env
    set_env AUTH_MODE wx
    set_env AUTO_APPROVE_TEACHER false
    set_env MOCK_PAY false
    start_app
    health_check
    log "[OK] 安全模式配置已写入"
    ;;
  set-wx)
    if [ -z "$WX_APPID" ] || [ -z "$WX_APP_SECRET" ]; then
      echo "[ERROR] 需要 WX_APPID 和 WX_APP_SECRET"
      exit 1
    fi
    log "[INFO] 写入微信参数并切换 wx 登录"
    backup_env
    set_env WX_APPID "$WX_APPID"
    set_env WX_APP_SECRET "$WX_APP_SECRET"
    if [ -n "$ADMIN_OPENIDS" ]; then
      set_env ADMIN_OPENIDS "$ADMIN_OPENIDS"
    fi
    set_env AUTH_MODE wx
    set_env AUTO_APPROVE_TEACHER false
    set_env MOCK_PAY false
    start_app
    health_check
    log "[OK] 微信参数已写入，AUTH_MODE=wx"
    ;;
  set-wx-only)
    if [ -z "$WX_APPID" ] || [ -z "$WX_APP_SECRET" ]; then
      echo "[ERROR] 需要 WX_APPID 和 WX_APP_SECRET"
      exit 1
    fi
    log "[INFO] 只写入微信参数，AUTH_MODE 保持不变"
    backup_env
    set_env WX_APPID "$WX_APPID"
    set_env WX_APP_SECRET "$WX_APP_SECRET"
    if [ -n "$ADMIN_OPENIDS" ]; then
      set_env ADMIN_OPENIDS "$ADMIN_OPENIDS"
    fi
    start_app
    health_check
    log "[OK] 微信参数已写入；AUTH_MODE 未改动"
    ;;
  *)
    echo "用法：bash $0 status|port-on|port-off|test-mode|secure-mode|set-wx|set-wx-only"
    exit 1
    ;;
esac
