#!/usr/bin/env bash
# 微课学堂 SQL 服务器升级脚本（03-sql 顶层全部 .sql）
# 用法：bash sql-upgrade.sh /path/to/wechat-edu-sql-xxxx.zip
#       bash sql-upgrade.sh --status
set -euo pipefail

DB_NAME="${DB_NAME:-weChat_edu}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:-}"
MYSQL_BIN="${MYSQL_BIN:-mysql}"
MYSQLDUMP_BIN="${MYSQLDUMP_BIN:-mysqldump}"
SQL_INBOX="${SQL_INBOX:-/usr/qgTest_miniProgram/weChat-edu-video/sql-inbox}"
SQL_BACKUP="${SQL_BACKUP:-/usr/qgTest_miniProgram/weChat-edu-video/sql-backup}"
SQL_DONE="${SQL_DONE:-/usr/qgTest_miniProgram/weChat-edu-video/sql-done}"
RESTART_CMD="${RESTART_CMD:-}"
KEEP_PACKS="${KEEP_PACKS:-10}"
case "$KEEP_PACKS" in
  ''|*[!0-9]*) KEEP_PACKS=10 ;;
esac

mkdir -p "$SQL_INBOX" "$SQL_BACKUP" "$SQL_DONE"
export MYSQL_PWD="$DB_PASSWORD"

MYSQL=("$MYSQL_BIN" --default-character-set=utf8mb4 -h"$DB_HOST" -P"$DB_PORT" -u"$DB_USER")

mysql_query() {
  "${MYSQL[@]}" -N -B -e "$1"
}

show_status() {
  echo "============================================================"
  echo " 微课学堂 SQL 状态"
  echo "============================================================"
  echo "数据库：$DB_NAME"
  echo "备份目录：$SQL_BACKUP"
  echo "待执行包："
  ls -1t "$SQL_INBOX"/*.zip 2>/dev/null | head -5 || true
  echo "已执行包："
  ls -1t "$SQL_DONE"/*.zip 2>/dev/null | head -5 || true
  echo "最近备份："
  ls -1t "$SQL_BACKUP"/*.sql 2>/dev/null | head -5 || true
  echo ""
  local exists
  exists=$(mysql_query "SELECT SCHEMA_NAME FROM information_schema.schemata WHERE schema_name='$DB_NAME'" || true)
  if [ -n "$exists" ]; then
    echo "表数量：$(mysql_query "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME'")"
    echo "用户数：$(mysql_query "SELECT COUNT(*) FROM \`$DB_NAME\`.\`weChat_user\`" 2>/dev/null || echo '?')"
    echo "视频数：$(mysql_query "SELECT COUNT(*) FROM \`$DB_NAME\`.\`weChat_video\`" 2>/dev/null || echo '?')"
    echo "班级数：$(mysql_query "SELECT COUNT(*) FROM \`$DB_NAME\`.\`weChat_class\`" 2>/dev/null || echo '?')"
  else
    echo "数据库 $DB_NAME 还未创建。"
  fi
}

if [ "${1:-}" = "--status" ]; then
  show_status
  exit 0
fi

PACK="${1:-}"
if [ -z "$PACK" ] || [ ! -f "$PACK" ]; then
  echo "[ERROR] 找不到 SQL 包：$PACK"
  echo "用法：bash $0 /path/to/wechat-edu-sql-xxxx.zip"
  exit 1
fi

STAMP=$(date +%Y%m%d-%H%M%S)
LOG="$SQL_BACKUP/sql-upgrade-$STAMP.log"
exec > >(tee -a "$LOG") 2>&1

echo "============================================================"
echo " 微课学堂 SQL 部署"
echo " 时间：$(date '+%Y-%m-%d %H:%M:%S')"
echo " 包：$PACK"
echo " 数据库：$DB_NAME"
echo "============================================================"

if ! command -v unzip >/dev/null 2>&1; then
  echo "[ERROR] 服务器没有 unzip，请先安装：yum install -y unzip / apt-get install -y unzip"
  exit 1
fi

TMP=$(mktemp -d "/tmp/wechat-edu-sql-$STAMP-XXXX")
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

unzip -q "$PACK" -d "$TMP"
MANIFEST="$TMP/manifest.tsv"
if [ ! -f "$MANIFEST" ]; then
  echo "[ERROR] SQL 包缺少 manifest.tsv"
  exit 1
fi

DB_EXISTS=$(mysql_query "SELECT SCHEMA_NAME FROM information_schema.schemata WHERE schema_name='$DB_NAME'" || true)
if [ -n "$DB_EXISTS" ]; then
  echo "[1/3] 备份数据库 $DB_NAME"
  DUMP_FILE="$SQL_BACKUP/${DB_NAME}-${STAMP}.sql"
  "$MYSQLDUMP_BIN" --default-character-set=utf8mb4 --single-transaction --routines --triggers \
    -h"$DB_HOST" -P"$DB_PORT" -u"$DB_USER" "$DB_NAME" > "$DUMP_FILE"
  echo "[OK] 已备份：$DUMP_FILE"
else
  echo "[1/3] 数据库不存在，按全新安装处理，跳过备份"
fi

echo "[2/3] 按文件名顺序执行 SQL 文件"
mkdir -p "$SQL_DONE"
APPLIED=0
SKIPPED=0
while IFS=$'\t' read -r rel name short || [ -n "${rel:-}" ]; do
  [ -z "${rel:-}" ] && continue
  rel="${rel%$'\r'}"
  name="${name%$'\r'}"
  short="${short%$'\r'}"
  file="$TMP/$rel"
  if [ ! -f "$file" ]; then
    echo "[ERROR] 包内缺少文件：$rel"
    exit 1
  fi
  marker="$SQL_DONE/${name}.${short}.applied"
  if [ -f "$marker" ]; then
    echo "[SKIP] $name（已执行过）"
    SKIPPED=$((SKIPPED + 1))
    continue
  fi
  echo "[RUN ] $name"
  "${MYSQL[@]}" < "$file"
  touch "$marker"
  APPLIED=$((APPLIED + 1))
  echo "[OK  ] $name"
done < "$MANIFEST"

echo "[3/3] 验证"
TABLE_COUNT=$(mysql_query "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME'")
USER_COUNT=$(mysql_query "SELECT COUNT(*) FROM \`$DB_NAME\`.\`weChat_user\`")
VIDEO_COUNT=$(mysql_query "SELECT COUNT(*) FROM \`$DB_NAME\`.\`weChat_video\`")
CLASS_COUNT=$(mysql_query "SELECT COUNT(*) FROM \`$DB_NAME\`.\`weChat_class\`")
echo "本次执行：$APPLIED 个，跳过已执行：$SKIPPED 个"
echo "表数量：$TABLE_COUNT"
echo "用户：$USER_COUNT / 视频：$VIDEO_COUNT / 班级：$CLASS_COUNT"
if [ "$TABLE_COUNT" -lt 1 ]; then
  echo "[ERROR] 表数量异常"
  exit 1
fi

mv "$PACK" "$SQL_DONE/"
echo "[OK] 包已归档到 $SQL_DONE/$(basename "$PACK")"

if [ -n "$RESTART_CMD" ]; then
  echo "[RESTART] $RESTART_CMD"
  eval "$RESTART_CMD"
fi

# 只保留最近 N 个升级包
if [ "$KEEP_PACKS" -gt 0 ]; then
  ls -1t "$SQL_DONE"/*.zip 2>/dev/null | tail -n +$((KEEP_PACKS + 1)) | xargs -r rm -f || true
fi

echo "============================================================"
echo " SQL 部署完成"
echo " 日志：$LOG"
echo "============================================================"
