@echo off
rem ============================================================
rem  06-tools/SSH密钥配置.bat
rem  独立工具：按当前 config\部署配置.json 的服务器信息生成/检查 SSH 密钥并测试登录
rem    双击                         生成/检查并测试当前配置的密钥
rem    -TestOnly                    只测试 SSH，不生成不修改配置
rem    -KeyPath "~/.ssh/xxx"        指定私钥路径生成/检查并写入部署配置.local.json
rem    -BootstrapKeyFile "C:\path"  用已有可用私钥自动把新公钥安装到服务器
rem ============================================================
setlocal
chcp 65001 >nul
title WeChat Edu - SSH Key Setup
set "HERE=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%ssh-key-setup.ps1" %*
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo [OK] Done) else (echo [FAIL] Exit code %RC%)
echo Press any key to continue...
pause >nul
exit /b %RC%
