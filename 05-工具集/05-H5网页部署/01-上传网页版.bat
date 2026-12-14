@echo off
rem ============================================================
rem  01-deploy-web.bat - upload 06-web-h5 to server
rem  Usage:
rem    double click / no args : deploy
rem    --dry-run               preview only
rem ============================================================
setlocal
chcp 65001 >nul
title WeChat Edu - Deploy Web H5
set "HERE=%~dp0"
set "PSARGS="
if /I "%~1"=="--dry-run" set "PSARGS=-DryRun"
if "%PSARGS%"=="" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%01-deploy-web.ps1"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%01-deploy-web.ps1" %PSARGS%
)
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo [OK] Web deploy finished) else (echo [FAIL] Exit code %RC%)
echo Press any key to continue...
pause >nul
exit /b %RC%
