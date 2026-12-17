@echo off
rem ============================================================
rem  00-server-upgrade.bat
rem  Database + backend upgrade with menu
rem
rem  Double click : menu
rem   --all       database + backend
rem   --sql       database only
rem   --backend   backend only
rem   --status    show server status
rem   --ssh       configure SSH key / public key document
rem   --security  security mode / test port
rem   --help      show tool overview
rem ============================================================
setlocal
chcp 65001 >nul
title WeChat Edu - Server Upgrade
set "HERE=%~dp0"
set "PSARGS="
if /I "%~1"=="--all" set "PSARGS=-Action all"
if /I "%~1"=="--sql" set "PSARGS=-Action sql"
if /I "%~1"=="--backend" set "PSARGS=-Action backend"
if /I "%~1"=="--status" set "PSARGS=-Action status"
if /I "%~1"=="--ssh" set "PSARGS=-Action ssh"
if /I "%~1"=="--security" set "PSARGS=-Action security"
if /I "%~1"=="--help" set "PSARGS=-Action help"
if /I "%~1"=="-h" set "PSARGS=-Action help"
if "%PSARGS%"=="" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%00-服务器一键升级.ps1"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%00-服务器一键升级.ps1" %PSARGS%
)
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo [OK] Upgrade finished) else (echo [FAIL] Exit code %RC%)
echo Press any key to continue...
pause >nul
exit /b %RC%
