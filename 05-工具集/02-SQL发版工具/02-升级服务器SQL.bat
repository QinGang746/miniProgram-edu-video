@echo off
setlocal
chcp 65001 >nul
title WeChat Edu - Upgrade Server SQL
set "DIR=%~dp0"
set "PSARGS=%*"
if "%~1"=="--status" set "PSARGS=-Status"
if "%~1"=="--dry-run" set "PSARGS=-DryRun"
powershell -NoProfile -ExecutionPolicy Bypass -File "%DIR%02-server-sql-upgrade.ps1" %PSARGS%
set CODE=%ERRORLEVEL%
echo.
echo Exit code: %CODE%
pause
exit /b %CODE%
