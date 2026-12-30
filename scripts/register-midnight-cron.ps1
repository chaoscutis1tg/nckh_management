# Đăng ký Windows Scheduled Task chạy tự động đúng 00:00 (12h đêm) hằng ngày để sao lưu MongoDB + thư mục uploads
$ErrorActionPreference = "Stop"
$TaskName = "VHB_NCKH_Midnight_Backup"
$ScriptPath = Resolve-Path (Join-Path $PSScriptRoot "backup-mongodb.ps1")

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`""
$Trigger = New-ScheduledTaskTrigger -Daily -At "00:00"
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Description "Sao lưu tự động CSDL & Minh chứng NCKH VHB lúc 00:00 hằng đêm" -Force | Out-Null
Write-Host "[Cron 00:00] Đã đăng ký tác vụ Windows Scheduled Task '$TaskName' chạy lúc 00:00 hằng đêm."
