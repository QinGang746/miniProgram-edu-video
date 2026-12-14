@echo off
setlocal
chcp 65001 >nul
title WeChat Edu - Pack SQL
set "DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%DIR%01-pack-sql.ps1" %*
set CODE=%ERRORLEVEL%
if "%1"=="" pause
exit /b %CODE%
