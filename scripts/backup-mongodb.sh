#!/usr/bin/env bash
# Script sao lưu tự động hằng đêm lúc 00:00 CSDL MongoDB & thư mục Minh chứng (Chỉ giữ đúng 5 bản gần nhất)
# Cài đặt cron trên Ubuntu LTS: 0 0 * * * /opt/nckh-vhb/scripts/backup-mongodb.sh

set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-./backups}"
MAX_BACKUPS="${MAX_BACKUPS:-5}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/vhb_nckh_${TIMESTAMP}"

mkdir -p "${TARGET_DIR}"

echo "[Backup] Đang sao lưu cơ sở dữ liệu MongoDB nckh_vhb..."
if command -v mongodump >/dev/null 2>&1; then
  mongodump --uri="${MONGODB_URI:-mongodb://127.0.0.1:27017/nckh_vhb}" --gzip --archive="${TARGET_DIR}/nckh_vhb.gz"
else
  docker exec vhb-nckh-mongodb mongodump --db=nckh_vhb --gzip --archive="/backups/nckh_vhb_${TIMESTAMP}.gz"
fi

if [ -d "./backend/uploads" ]; then
  tar -czf "${TARGET_DIR}/uploads.tar.gz" -C ./backend uploads
fi

# Xoay vòng nghiêm ngặt: Chỉ giữ đúng 5 bản sao lưu gần nhất
ls -1dt "${BACKUP_ROOT}"/vhb_nckh_* 2>/dev/null | tail -n +"$((MAX_BACKUPS + 1))" | xargs -r rm -rf
echo "[Backup] Hoàn tất sao lưu tại: ${TARGET_DIR} (Giữ tối đa ${MAX_BACKUPS} bản gần nhất)"
