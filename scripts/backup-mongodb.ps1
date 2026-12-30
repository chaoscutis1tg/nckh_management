# Script sao lưu hằng ngày CSDL MongoDB & Minh chứng trên Windows Server / Local (Giữ đúng 5 bản gần nhất)
param(
  [string]$MongoUri = "mongodb://127.0.0.1:27017/nckh_vhb",
  [string]$BackupRoot = "$PSScriptRoot\..\backups",
  [int]$MaxBackups = 5
)

$ErrorActionPreference = "Stop"
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$TargetDir = Join-Path $BackupRoot "vhb_nckh_$Timestamp"
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

Write-Host "[Backup] Đang sao lưu cơ sở dữ liệu MongoDB nckh_vhb..."
if (Get-Command "mongodump" -ErrorAction SilentlyContinue) {
  & mongodump --uri="$MongoUri" --gzip --archive="$TargetDir\nckh_vhb.gz"
} else {
  docker exec vhb-nckh-mongodb mongodump --db=nckh_vhb --gzip --archive="/backups/nckh_vhb_$Timestamp.gz"
}

$UploadsDir = Join-Path $PSScriptRoot "..\backend\uploads"
if (Test-Path $UploadsDir) {
  Compress-Archive -Path "$UploadsDir\*" -DestinationPath "$TargetDir\uploads.zip" -Force -ErrorAction SilentlyContinue
}

# Chỉ giữ đúng 5 bản sao lưu gần nhất ($MaxBackups = 5), tự động xóa bản thứ 6 trở đi
Get-ChildItem -Path $BackupRoot -Directory -Filter "vhb_nckh_*" |
  Sort-Object CreationTime -Descending |
  Select-Object -Skip $MaxBackups |
  Remove-Item -Recurse -Force

Get-ChildItem -Path $BackupRoot -File -Filter "nckh_vhb_*.gz" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $MaxBackups |
  Remove-Item -Force

Write-Host "[Backup] Hoàn tất sao lưu tại: $TargetDir (Giữ tối đa $MaxBackups bản gần nhất)"
