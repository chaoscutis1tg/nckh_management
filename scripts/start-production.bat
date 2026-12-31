@echo off
chcp 65001 >nul
title VHB IRIS (vhbiris.io.vn) - Production Server
cd /d "%~dp0\.."

echo ======================================================================
echo   VHB IRIS - TRUONG DAI HOC VICTORIA HOA BINH (https://vhbiris.io.vn)
echo   Che do van hanh: PRODUCTION (Single-Port Fullstack SPA + API)
echo ======================================================================
echo.

if not exist "backend\node_modules" (
  echo [1/3] Dang cai dat thu vien Backend...
  call npm --prefix backend install
)

if not exist "frontend\node_modules" (
  echo [1/3] Dang cai dat thu vien Frontend...
  call npm --prefix frontend install
)

echo [2/3] Dang dong goi giao dien Frontend Production (frontend/dist)...
call npm --prefix frontend run build
if errorlevel 1 (
  echo [LOI] Dong goi giao dien that bai. Vui long kiem tra lai!
  pause
  exit /b 1
)

echo.
echo [3/3] Dang khoi dong May chu Production NCKH VHB (Cong mac dinh: 3005)...
echo       Mo trinh duyet tren May tinh / Dien thoai cung mang LAN theo dia chi ben duoi:
echo.
set NODE_ENV=production
set PORT=3005
node backend/scripts/supervisor.js
pause
