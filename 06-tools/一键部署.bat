@echo off
rem ============================================================
rem  06-tools/一键部署.bat
rem  微课学堂一键部署入口：
rem    双击          进入菜单（本地部署 / 线上部署 / 本地状态 / 线上状态）
rem    --local       本地部署菜单
rem    --local-full / --local-code / --local-sql / --local-restart / --local-admin / --local-status
rem    --online      线上部署/升级菜单
rem    --online-full / --online-code / --online-sql / --online-restart
rem    --online-status / --online-rollback
rem    --pack        只打包代码 + SQL 到 release/（不上传不部署）
rem    --config      查看/编辑部署配置（切换服务器 / 测试 SSH）
rem    --config-status / --config-test-ssh
rem    --ssh         独立 SSH 密钥配置/生成工具
rem    --help
rem ============================================================
setlocal
chcp 65001 >nul
title WeChat Edu - One Click Deploy
set "HERE=%~dp0"
set "PSARGS="
if /I "%~1"=="--local" set "PSARGS=-Action local"
if /I "%~1"=="--local-full" set "PSARGS=-Action local-full"
if /I "%~1"=="--local-code" set "PSARGS=-Action local-code"
if /I "%~1"=="--local-sql" set "PSARGS=-Action local-sql"
if /I "%~1"=="--local-restart" set "PSARGS=-Action local-restart"
if /I "%~1"=="--local-admin" set "PSARGS=-Action local-admin"
if /I "%~1"=="--local-status" set "PSARGS=-Action local-status"
if /I "%~1"=="--online" set "PSARGS=-Action online"
if /I "%~1"=="--online-full" set "PSARGS=-Action online-full"
if /I "%~1"=="--online-code" set "PSARGS=-Action online-code"
if /I "%~1"=="--online-sql" set "PSARGS=-Action online-sql"
if /I "%~1"=="--online-restart" set "PSARGS=-Action online-restart"
if /I "%~1"=="--online-status" set "PSARGS=-Action online-status"
if /I "%~1"=="--online-rollback" set "PSARGS=-Action online-rollback"
if /I "%~1"=="--pack" set "PSARGS=-Action pack"
if /I "%~1"=="--config" set "PSARGS=-Action config"
if /I "%~1"=="--config-status" set "PSARGS=-Action config-status"
if /I "%~1"=="--config-test-ssh" set "PSARGS=-Action config-test-ssh"
if /I "%~1"=="--ssh" set "PSARGS=-Action ssh"
if /I "%~1"=="--status" set "PSARGS=-Action status"
if /I "%~1"=="--help" set "PSARGS=-Action help"
if /I "%~1"=="-h" set "PSARGS=-Action help"
if "%PSARGS%"=="" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%一键部署.ps1"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%一键部署.ps1" %PSARGS%
)
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo [OK] Done) else (echo [FAIL] Exit code %RC%)
echo Press any key to continue...
pause >nul
exit /b %RC%
