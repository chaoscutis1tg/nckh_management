#!/usr/bin/env bash
# Đăng ký Linux Crontab chạy tự động đúng 00:00 (12h đêm) hằng ngày để sao lưu MongoDB + thư mục uploads
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_SCRIPT="${SCRIPT_DIR}/backup-mongodb.sh"
chmod +x "${BACKUP_SCRIPT}"

CRON_LINE="0 0 * * * ${BACKUP_SCRIPT} >> ${SCRIPT_DIR}/../backups/cron-backup.log 2>&1"
(crontab -l 2>/dev/null | grep -v "${BACKUP_SCRIPT}" || true; echo "${CRON_LINE}") | crontab -

echo "[Cron 00:00] Đã cài đặt crontab sao lưu tự động lúc 00:00 hằng đêm:"
echo "  ${CRON_LINE}"
