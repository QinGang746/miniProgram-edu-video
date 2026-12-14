@echo off
setlocal
chcp 65001 >nul
title WeChat Edu - SSH Key Setup
set "DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%DIR%00-ssh-setup.ps1" %*
set CODE=%ERRORLEVEL%
echo.
echo Exit code: %CODE%
pause
exit /b %CODE%
