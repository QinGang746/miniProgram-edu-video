@echo off
rem ============================================================
rem  01-security.bat - security mode / test port
rem  Double click : menu
rem   --status    show current mode / port
rem   --on        start backend, open test port
rem   --off       stop backend, close test port
rem   --test      mock login + auto approve + mock pay
rem   --secure    wx login + no auto approve + no mock pay
rem ============================================================
setlocal
chcp 65001 >nul
title WeChat Edu - Security and Test Port
set "HERE=%~dp0"
set "PSARGS="
if /I "%~1"=="--status" set "PSARGS=-Action status"
if /I "%~1"=="--on" set "PSARGS=-Action port-on"
if /I "%~1"=="--off" set "PSARGS=-Action port-off"
if /I "%~1"=="--test" set "PSARGS=-Action test-mode"
if /I "%~1"=="--secure" set "PSARGS=-Action secure-mode"
if /I "%~1"=="--set-wx" set "PSARGS=-Action set-wx"
if /I "%~1"=="--set-wx-only" set "PSARGS=-Action set-wx-only"
if "%PSARGS%"=="" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%01-安全与端口.ps1"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%01-安全与端口.ps1" %PSARGS%
)
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo [OK] Finished) else (echo [FAIL] Exit code %RC%)
echo Press any key to continue...
pause >nul
exit /b %RC%
