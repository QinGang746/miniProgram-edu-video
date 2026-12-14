@echo off
setlocal
chcp 65001 >nul
title WeChat Edu - Local Test Tool
set "TOOLS_DIR=%~dp0"
set "ACTION=%~1"
if "%ACTION%"=="" set "ACTION=menu"
powershell -NoProfile -ExecutionPolicy Bypass -File "%TOOLS_DIR%test-run.ps1" -Action "%ACTION%"
set "CODE=%ERRORLEVEL%"
if /I "%ACTION%"=="menu" pause
exit /b %CODE%
