@echo off
setlocal
chcp 65001 >nul
title WeChat Edu - Local Test Tool (alias)
rem English alias for backward compatibility.
set "ACTION=%~1"
if "%ACTION%"=="" set "ACTION=menu"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0test-run.ps1" -Action "%ACTION%"
set "CODE=%ERRORLEVEL%"
if /I "%ACTION%"=="menu" pause
exit /b %CODE%
