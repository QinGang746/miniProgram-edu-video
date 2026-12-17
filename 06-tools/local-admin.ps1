param(
  [ValidateSet("deploy", "restart", "status")]
  [string]$Action = "deploy"
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$toolsDir = $PSScriptRoot
$projectRoot = Split-Path -Parent $toolsDir
$coreDir = Join-Path $toolsDir "core"
$configPath = Join-Path $toolsDir "config\部署配置.json"
$adminDir = Join-Path $projectRoot "07-admin"
$adminEnvFile = Join-Path $adminDir ".env.local"
$backendEnvFile = Join-Path $projectRoot "05-server\.env"
. (Join-Path $coreDir "deploy-config.ps1")

$cfg = $null
if (Test-Path -LiteralPath $configPath) {
  try { $cfg = Get-WechatEduDeployConfig -ConfigPath $configPath } catch { }
}
$adminPort = if ($cfg -and $cfg.admin -and $cfg.admin.port) { [int]$cfg.admin.port } else { 3200 }
$adminHost = if ($cfg -and $cfg.admin -and $cfg.admin.hostname) { [string]$cfg.admin.hostname } else { "127.0.0.1" }
$healthHost = if ($adminHost -eq "0.0.0.0" -or $adminHost -eq "::") { "127.0.0.1" } else { $adminHost }
$loginUrl = "http://" + $healthHost + ":" + $adminPort + "/admin/login"

$nodeExe = $null
$cmd = Get-Command node -ErrorAction SilentlyContinue
if ($cmd) { $nodeExe = $cmd.Source }
$npmExe = $null
$cmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if ($cmd) { $npmExe = $cmd.Source }
if (-not $npmExe) {
  $cmd = Get-Command npm -ErrorAction SilentlyContinue
  if ($cmd) { $npmExe = $cmd.Source }
}

function Write-Title([string]$text) {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  $text" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkCyan
}
function Info([string]$s) { Write-Host "      $s" -ForegroundColor Gray }
function Ok([string]$s) { Write-Host "      [OK] $s" -ForegroundColor Green }
function Warn([string]$s) { Write-Host "      [WARN] $s" -ForegroundColor Yellow }
function Fail([string]$s) { throw $s }

function Get-ListenPid([int]$Port) {
  try {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
    if ($conn) { return [int]$conn.OwningProcess }
  } catch { }
  $lines = netstat -ano | Select-String ":$Port\s+.*LISTENING"
  foreach ($line in $lines) {
    $parts = ($line.Line -split "\s+") | Where-Object { $_ -ne "" }
    if ($parts.Count -ge 5) { return [int]$parts[$parts.Count - 1] }
  }
  return $null
}

function Test-AdminHealth {
  try {
    $resp = Invoke-WebRequest -Uri $loginUrl -UseBasicParsing -TimeoutSec 15 -MaximumRedirection 3 -ErrorAction Stop
    if ($resp.StatusCode -eq 200) {
      $text = [string]$resp.Content
      if ($text -match '_next/static|微课学堂') { return $true }
    }
  } catch { }
  return $false
}

function Stop-AdminService {
  $owner = Get-ListenPid $adminPort
  if (-not $owner) { Info "后台管理：端口 $adminPort 当前没有监听进程，无需停止"; return }
  Info "后台管理：结束端口 $adminPort 进程 $owner"
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$owner" -ErrorAction SilentlyContinue
  $parentId = $null; $parentName = $null; $parentCmd = ""
  if ($proc) {
    $parentId = $proc.ParentProcessId
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$parentId" -ErrorAction SilentlyContinue
    if ($parent) { $parentName = $parent.Name; $parentCmd = [string]$parent.CommandLine }
  }
  # 兼容 npm run dev：结束父进程树
  if ($parentId -and $parentName -eq "node.exe" -and $parentCmd -match "npm") {
    & taskkill /PID $parentId /T /F 2>$null | Out-Null
  } else {
    & taskkill /PID $owner /T /F 2>$null | Out-Null
  }
  if (Get-ListenPid $adminPort) {
    try { Stop-Process -Id $owner -Force -ErrorAction Stop } catch {}
  }
  for ($i = 0; $i -lt 5; $i++) {
    Start-Sleep -Milliseconds 500
    if (-not (Get-ListenPid $adminPort)) { break }
  }
  if (Get-ListenPid $adminPort) { Fail "后台管理端口 $adminPort 释放失败，请手动结束后台进程后重试" }
  Ok "后台管理旧服务已停止（端口 $adminPort 已释放）"
}

function Get-BackendEnvValue([string]$Name, [string]$DefaultValue = "") {
  if (Test-Path -LiteralPath $backendEnvFile) {
    foreach ($line in Get-Content -LiteralPath $backendEnvFile -Encoding UTF8) {
      if ($line -match "^\s*$([regex]::Escape($Name))\s*=\s*(.*)\s*$") { return $Matches[1].Trim() }
    }
  }
  return $DefaultValue
}

function Ensure-AdminEnv {
  if (Test-Path -LiteralPath $adminEnvFile) { Ok "后台环境配置已存在：$adminEnvFile"; return }
  if (-not (Test-Path -LiteralPath $adminDir)) { Fail "后台源码目录不存在：$adminDir" }
  $dbHost = Get-BackendEnvValue "DB_HOST" "127.0.0.1"
  $dbPort = Get-BackendEnvValue "DB_PORT" "3306"
  $dbUser = Get-BackendEnvValue "DB_USER" "root"
  $dbPass = Get-BackendEnvValue "DB_PASSWORD" ""
  $dbName = Get-BackendEnvValue "DB_NAME" "weChat_edu"
  $jwt = Get-BackendEnvValue "JWT_SECRET" ""
  $loginSecret = Get-BackendEnvValue "LOGIN_CODE_SECRET" ""
  $step = Get-BackendEnvValue "LOGIN_CODE_STEP_SECONDS" "600"
  $backendPort = Get-BackendEnvValue "PORT" "3100"
  if (-not $jwt -or -not $loginSecret) {
    Fail "05-server/.env 缺少 JWT_SECRET 或 LOGIN_CODE_SECRET，无法生成后台环境配置；请先启动一次本地后端"
  }
  $lines = @(
    "DB_HOST=$dbHost",
    "DB_PORT=$dbPort",
    "DB_USER=$dbUser",
    "DB_PASSWORD=$dbPass",
    "DB_NAME=$dbName",
    "",
    "BACKEND_BASE_URL=http://127.0.0.1:$backendPort",
    "JWT_SECRET=$jwt",
    "LOGIN_CODE_SECRET=$loginSecret",
    "LOGIN_CODE_STEP_SECONDS=$step",
    "SESSION_TTL_DAYS=7",
    "SESSION_IDLE_HOURS=2",
    "SESSION_COOKIE_NAME=wechat_edu_session"
  )
  [IO.File]::WriteAllText($adminEnvFile, (($lines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding $false))
  Ok "已生成本地后台环境配置：$adminEnvFile"
}

function Invoke-AdminNpmInstall {
  $nodeModules = Join-Path $adminDir "node_modules"
  $nextCli = Join-Path $nodeModules "next\dist\bin\next"
  $needInstall = (-not (Test-Path -LiteralPath $nodeModules)) -or (-not (Test-Path -LiteralPath $nextCli))
  $lock = Join-Path $adminDir "package-lock.json"
  $installedLock = Join-Path $nodeModules ".package-lock.json"
  if (-not $needInstall -and (Test-Path -LiteralPath $lock) -and (Test-Path -LiteralPath $installedLock)) {
    if ((Get-Item -LiteralPath $lock).LastWriteTimeUtc -gt (Get-Item -LiteralPath $installedLock).LastWriteTimeUtc) { $needInstall = $true }
  }
  if (-not $needInstall) { Ok "后台依赖已是最新，跳过 npm install"; return }
  if (-not $npmExe) { Fail "未找到 npm，无法安装后台依赖" }
  Info "执行后台 npm install --prefer-offline ..."
  Push-Location $adminDir
  try {
    & $npmExe install --no-audit --no-fund --prefer-offline | Out-Host
    $code = $LASTEXITCODE
  } finally { Pop-Location }
  if ($code -ne 0) { Fail "后台 npm install 失败（退出码 $code）" }
  Ok "后台依赖安装完成"
}

function Start-AdminService {
  $nextCli = Join-Path $adminDir "node_modules\next\dist\bin\next"
  if (-not (Test-Path -LiteralPath $nextCli)) { Fail "找不到后台 next 可执行文件：$nextCli" }
  $logsDir = Join-Path $adminDir "logs"
  New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
  $outLog = Join-Path $logsDir "admin.log"
  $errLog = Join-Path $logsDir "admin-error.log"
  # 本地使用 next dev（启动快、热更新，无需生产构建）；线上仍使用 next build + standalone
  $args = @($nextCli, "dev", "--webpack", "-p", "$adminPort", "-H", "$adminHost")
  $proc = Start-Process -FilePath $nodeExe -ArgumentList $args -WorkingDirectory $adminDir `
    -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
  Set-Content -LiteralPath (Join-Path $logsDir "admin.pid") -Value $proc.Id -Encoding ASCII
  Info "已后台启动后台管理 next dev（PID $($proc.Id)），地址：http://127.0.0.1:$adminPort/admin/"
  Info "日志：$outLog"
  Info "错误日志：$errLog"
  $waitSeconds = 60
  for ($i = 1; $i -le $waitSeconds; $i++) {
    Start-Sleep -Seconds 1
    if (Test-AdminHealth) {
      Ok "后台健康检查通过：$loginUrl"
      return
    }
    if ($proc.HasExited) { break }
    if ($i % 5 -eq 0) { Info "等待后台编译/就绪... $i/$waitSeconds" }
  }
  Write-Host "--- admin.log 最近 25 行 ---" -ForegroundColor DarkGray
  if (Test-Path -LiteralPath $outLog) { Get-Content -LiteralPath $outLog -Tail 25 | ForEach-Object { Write-Host $_ } }
  Write-Host "--- admin-error.log 最近 25 行 ---" -ForegroundColor DarkGray
  if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Tail 25 | ForEach-Object { Write-Host $_ } }
  Fail "后台未在 $waitSeconds 秒内通过健康检查（$loginUrl）"
}

function Invoke-AdminDeploy {
  Write-Title "微课学堂 · 本地后台管理系统（07-admin）"
  if (-not (Test-Path -LiteralPath $adminDir)) { Fail "后台源码目录不存在：$adminDir" }
  if (-not $nodeExe) { Fail "未找到 node，请先安装 Node.js" }
  Info "源码目录：$adminDir"
  Info "访问地址：http://127.0.0.1:$adminPort/admin/"
  Ensure-AdminEnv
  Stop-AdminService
  Invoke-AdminNpmInstall
  Start-AdminService
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  后台管理部署完成" -ForegroundColor Green
  Write-Host "  后台地址：http://127.0.0.1:$adminPort/admin/" -ForegroundColor Green
  Write-Host "  登录地址：$loginUrl" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green
}

function Invoke-AdminRestart {
  Write-Title "微课学堂 · 重启本地后台管理系统（07-admin）"
  if (-not (Test-Path -LiteralPath $adminDir)) { Fail "后台源码目录不存在：$adminDir" }
  Ensure-AdminEnv
  Stop-AdminService
  Invoke-AdminNpmInstall
  Start-AdminService
}

function Show-AdminStatus {
  Write-Title "本地后台管理状态（07-admin）"
  $owner = Get-ListenPid $adminPort
  if ($owner) { Ok "端口 $adminPort 正在监听（PID $owner）" } else { Warn "端口 $adminPort 未监听" }
  if (Test-AdminHealth) { Ok "后台页面可访问：$loginUrl" } else { Warn "后台健康检查未通过：$loginUrl" }
  $log = Join-Path $adminDir "logs\admin.log"
  if (Test-Path -LiteralPath $log) {
    Info "最近日志（$log）："
    Get-Content -LiteralPath $log -Tail 5 -ErrorAction SilentlyContinue | ForEach-Object { Info "  $_" }
  }
}

try {
  switch ($Action) {
    "deploy" { Invoke-AdminDeploy; exit 0 }
    "restart" { Invoke-AdminRestart; exit 0 }
    "status" { Show-AdminStatus; exit 0 }
  }
} catch {
  Write-Host ""
  Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
