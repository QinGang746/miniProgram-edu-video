param(
  [ValidateSet("menu", "full", "code", "sql", "restart", "admin", "status", "deploy")]
  [string]$Action = "menu"
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$toolsDir = $PSScriptRoot
$projectRoot = Split-Path -Parent $toolsDir
$serverDir = Join-Path $projectRoot "05-server"
$sqlDir = Join-Path $projectRoot "03-sql"
$envFile = Join-Path $serverDir ".env"
$configPath = Join-Path $toolsDir "config\部署配置.json"
$adminDir = Join-Path $projectRoot "07-admin"
$cfg = $null
if (Test-Path -LiteralPath $configPath) {
  try { $cfg = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { }
}
$adminPort = if ($cfg -and $cfg.admin -and $cfg.admin.port) { [int]$cfg.admin.port } else { 3200 }

function Test-LocalAdminEnabled {
  if (-not $cfg -or -not $cfg.admin) { return $true }
  if ($null -eq $cfg.admin.includeInCodeDeploy) { return $true }
  return [bool]$cfg.admin.includeInCodeDeploy
}

function Quote-ProcArg([string]$s) {
  if ($null -eq $s) { return '""' }
  if ($s -notmatch '[\s"]') { return $s }
  $escaped = $s -replace '(\\*)"', '$1$1\"'
  $escaped = $escaped -replace '(\\+)$', '$1$1'
  return '"' + $escaped + '"'
}

function Invoke-LocalAdminScript([string]$AdminAction) {
  $script = Join-Path $toolsDir "local-admin.ps1"
  if (-not (Test-Path -LiteralPath $script)) { Fail "找不到本地后台管理脚本：$script" }
  $psExe = (Get-Command powershell -ErrorAction SilentlyContinue).Source
  if (-not $psExe) { $psExe = "powershell" }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $psExe
  $argList = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $script, "-Action", $AdminAction)
  $parts = @()
  foreach ($a in $argList) {
    if ($null -eq $a) { $parts += '""' }
    elseif ($a -notmatch '[\s"]') { $parts += $a }
    else { $parts += ('"' + ($a -replace '"', '\"') + '"') }
  }
  $psi.Arguments = ($parts -join ' ')
  $psi.UseShellExecute = $false
  $proc = [System.Diagnostics.Process]::Start($psi)
  $proc.WaitForExit()
  if ($proc.ExitCode -ne 0) { Fail "本地后台管理操作失败（$AdminAction，退出码 $($proc.ExitCode)）" }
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

function Get-EnvValue([string]$Name, [string]$DefaultValue = "") {
  if (Test-Path -LiteralPath $envFile) {
    foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
      if ($line -match "^\s*$([regex]::Escape($Name))\s*=\s*(.*)\s*$") { return $Matches[1].Trim() }
    }
  }
  return $DefaultValue
}

$port = [int](Get-EnvValue "PORT" "3100")
$healthUrl = "http://127.0.0.1:$port/api/health"
$uploadUrl = "http://127.0.0.1:$port/upload/"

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

function Assert-LocalEnvironment {
  if (-not (Test-Path -LiteralPath $serverDir)) { Fail "后端目录不存在：$serverDir" }
  if (-not (Test-Path -LiteralPath $sqlDir)) { Fail "SQL 目录不存在：$sqlDir" }
  if (-not (Test-Path -LiteralPath $envFile)) { Fail "缺少本地环境配置：$envFile" }
  if (-not $nodeExe) { Fail "未找到 node，请先安装 Node.js 18+" }
}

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

function Test-Health {
  try {
    $response = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 3 -ErrorAction Stop
    if ($response.code -eq 0 -and $response.data.db -eq $true) { return $true }
  } catch { }
  return $false
}

function Stop-LocalService {
  $owner = Get-ListenPid $port
  if (-not $owner) { Info "端口 $port 当前没有监听进程，无需停止"; return }
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$owner" -ErrorAction SilentlyContinue
  $parentId = $null
  $parentName = $null
  $parentCmd = ""
  if ($proc) {
    $parentId = $proc.ParentProcessId
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$parentId" -ErrorAction SilentlyContinue
    if ($parent) {
      $parentName = $parent.Name
      $parentCmd = [string]$parent.CommandLine
    }
  }
  # 兼容 npm run dev (node --watch) 启动：结束 watch 父进程树
  if ($parentId -and $parentName -eq "node.exe" -and $parentCmd -match "--watch") {
    Info "检测到 node --watch 父进程 $parentId，结束进程树"
    & taskkill /PID $parentId /T /F 2>$null | Out-Null
  } else {
    Info "结束端口 $port 进程 $owner"
    & taskkill /PID $owner /T /F 2>$null | Out-Null
  }
  if (Get-ListenPid $port) {
    try { Stop-Process -Id $owner -Force -ErrorAction Stop } catch {}
  }
  for ($i = 0; $i -lt 5; $i++) {
    Start-Sleep -Milliseconds 500
    if (-not (Get-ListenPid $port)) { break }
  }
  if (Get-ListenPid $port) { Fail "端口 $port 释放失败，请手动结束后端进程后重试" }
  Ok "旧服务已停止（端口 $port 已释放）"
}

function Invoke-NpmInstall {
  $nodeModules = Join-Path $serverDir "node_modules"
  $needInstall = -not (Test-Path -LiteralPath $nodeModules)
  $lock = Join-Path $serverDir "package-lock.json"
  $installedLock = Join-Path $nodeModules ".package-lock.json"
  if (-not $needInstall -and (Test-Path -LiteralPath $lock) -and (Test-Path -LiteralPath $installedLock)) {
    if ((Get-Item -LiteralPath $lock).LastWriteTimeUtc -gt (Get-Item -LiteralPath $installedLock).LastWriteTimeUtc) { $needInstall = $true }
  }
  if (-not $needInstall) { Ok "依赖已是最新，跳过 npm install"; return }
  if (-not $npmExe) { Fail "未找到 npm，无法安装后端依赖" }
  Info "执行 npm install ..."
  Push-Location $serverDir
  try {
    & $npmExe install --no-audit --no-fund | Out-Host
    $code = $LASTEXITCODE
  } finally { Pop-Location }
  if ($code -ne 0) { Fail "npm install 失败（退出码 $code）" }
  Ok "依赖安装完成"
}

function Invoke-LocalSql {
  if (-not (Test-Path -LiteralPath $sqlDir)) { Fail "SQL 目录不存在：$sqlDir" }
  $files = @(Get-ChildItem -LiteralPath $sqlDir -File -Filter "*.sql" -ErrorAction SilentlyContinue | Sort-Object Name)
  if (-not $files.Count) {
    Warn "03-sql 顶层没有待执行的 .sql 文件（已归档到 已执行/ 子目录），跳过本地 SQL 执行"
    return
  }
  Info "03-sql 顶层 SQL（$($files.Count) 个，按文件名排序，子目录已忽略）："
  foreach ($f in $files) { Info "  - $($f.Name)" }
  Push-Location $serverDir
  try {
    & $nodeExe "scripts/db.js" "upgrade" | Out-Host
    $code = $LASTEXITCODE
  } finally { Pop-Location }
  if ($code -ne 0) { Fail "本地 SQL 执行失败（退出码 $code）" }
  Ok "本地 SQL 执行完成"
}

function Start-LocalBackend {
  $logsDir = Join-Path $serverDir "logs"
  New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
  $outLog = Join-Path $logsDir "server.log"
  $errLog = Join-Path $logsDir "server-error.log"
  if (-not $nodeExe) { Fail "未找到 node，请先安装 Node.js 18+" }
  $proc = Start-Process -FilePath $nodeExe -ArgumentList "src/server.js" -WorkingDirectory $serverDir `
    -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
  Set-Content -LiteralPath (Join-Path $logsDir "server.pid") -Value $proc.Id -Encoding ASCII
  Info "已后台启动 node src/server.js（PID $($proc.Id)）"
  Info "日志：$outLog"
  Info "错误日志：$errLog"
  $waitSeconds = 20
  for ($i = 1; $i -le $waitSeconds; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Health) {
      Ok "健康检查通过：$healthUrl"
      return
    }
    if ($proc.HasExited) { break }
    Info "等待后端就绪... $i/$waitSeconds"
  }
  Write-Host "--- server.log 最近 20 行 ---" -ForegroundColor DarkGray
  if (Test-Path -LiteralPath $outLog) { Get-Content -LiteralPath $outLog -Tail 20 | ForEach-Object { Write-Host $_ } }
  Write-Host "--- server-error.log 最近 20 行 ---" -ForegroundColor DarkGray
  if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Tail 20 | ForEach-Object { Write-Host $_ } }
  Fail "后端未在 $waitSeconds 秒内通过健康检查"
}

function Invoke-LocalDeploy([string]$Mode) {
  if ($Mode -eq "admin") { Invoke-LocalAdminScript "deploy"; return }
  $titles = @{
    full = "本地升级：代码 + SQL（后端 + 后台管理）"
    code = "本地升级代码（后端 + 后台管理）"
    sql = "本地升级 SQL（03-sql 顶层全部 .sql）"
    restart = "本地重启服务（后端 + 后台管理）"
  }
  Write-Title ("微课学堂 · " + $titles[$Mode])

  Write-Host "[1] 检查环境与目录" -ForegroundColor Cyan
  Assert-LocalEnvironment
  $includeAdmin = (Test-LocalAdminEnabled) -and (Test-Path -LiteralPath $adminDir)
  if ((Test-LocalAdminEnabled) -and -not (Test-Path -LiteralPath $adminDir)) { Warn "未找到后台目录 $adminDir，本次跳过后台管理" }
  Ok "后端目录：$serverDir"
  Ok "SQL 目录：$sqlDir（仅顶层 .sql，子目录忽略）"
  Ok "端口：$port"
  if ($includeAdmin) { Ok "后台管理：$adminDir（端口 $adminPort）" }

  if ($Mode -eq "full" -or $Mode -eq "code" -or $Mode -eq "restart") {
    Write-Host "[2] 停止本地旧服务" -ForegroundColor Cyan
    Stop-LocalService
  }
  if ($Mode -eq "full" -or $Mode -eq "code") {
    Write-Host "[3] 安装/检查后端依赖" -ForegroundColor Cyan
    Invoke-NpmInstall
  }
  if ($Mode -eq "full" -or $Mode -eq "sql") {
    Write-Host "[4] 升级本地数据库 SQL" -ForegroundColor Cyan
    Invoke-LocalSql
  }
  if ($Mode -eq "full" -or $Mode -eq "code" -or $Mode -eq "restart") {
    Write-Host "[5] 启动后端服务并健康检查" -ForegroundColor Cyan
    Start-LocalBackend
  }
  if ($includeAdmin -and ($Mode -eq "full" -or $Mode -eq "code")) {
    Write-Host "[6] 部署/更新后台管理系统（07-admin）" -ForegroundColor Cyan
    Invoke-LocalAdminScript "deploy"
  } elseif ($includeAdmin -and $Mode -eq "restart") {
    Write-Host "[6] 重启后台管理系统（07-admin）" -ForegroundColor Cyan
    Invoke-LocalAdminScript "restart"
  }

  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  本地操作完成：$($titles[$Mode])" -ForegroundColor Green
  if ($Mode -ne "sql") {
    Write-Host "  API 健康检查：$healthUrl" -ForegroundColor Green
    Write-Host "  电脑上传页：  $uploadUrl" -ForegroundColor Green
    if ($includeAdmin) { Write-Host "  后台管理：    http://127.0.0.1:$adminPort/admin/" -ForegroundColor Green }
  }
  Write-Host "============================================================" -ForegroundColor Green
}

function Show-LocalStatus {
  Write-Title "本地服务状态"
  $owner = Get-ListenPid $port
  if ($owner) { Ok "端口 $port 正在监听（PID $owner）" } else { Warn "端口 $port 未监听" }
  if (Test-Health) {
    try {
      $r = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 3
      Ok ("健康检查通过：status={0}, db={1}" -f $r.data.status, $r.data.db)
    } catch { Ok "健康检查通过：$healthUrl" }
  } else {
    Warn "健康检查未通过：$healthUrl"
  }
  $log = Join-Path $serverDir "logs\server.log"
  if (Test-Path -LiteralPath $log) {
    Info "最近日志（$log）："
    Get-Content -LiteralPath $log -Tail 5 -ErrorAction SilentlyContinue | ForEach-Object { Info "  $_" }
  }
  if (Test-Path -LiteralPath (Join-Path $toolsDir "local-admin.ps1")) {
    Invoke-LocalAdminScript "status"
  }
}

function Show-LocalMenu {
  while ($true) {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  微课学堂 · 本地一键部署 / 升级" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "    1. 升级代码 + SQL（后端 + 后台管理，推荐）"
    Write-Host "    2. 只升级代码（后端 + 后台管理）"
    Write-Host "    3. 只升级 SQL（03-sql 顶层全部 .sql）"
    Write-Host "    4. 重启服务（后端 + 后台管理）"
    Write-Host "    5. 只升级/部署后台管理系统（07-admin）"
    Write-Host "    0. 返回上一层"
    Write-Host ""
    $inputVal = Read-Host "请选择"
    if ($null -eq $inputVal) { return }
    $choice = $inputVal.Trim()
    try {
      switch ($choice) {
        "1" { Invoke-LocalDeploy "full" }
        "2" { Invoke-LocalDeploy "code" }
        "3" { Invoke-LocalDeploy "sql" }
        "4" { Invoke-LocalDeploy "restart" }
        "5" { Invoke-LocalDeploy "admin" }
        "0" { return }
        default { Warn "请输入 0-5"; continue }
      }
    } catch {
      Write-Host ""
      Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    Read-Host "按 Enter 返回上一层" | Out-Null
  }
}

if ($Action -eq "menu") {
  try {
    Show-LocalMenu
    exit 0
  } catch {
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
} else {
  try {
    if ($Action -eq "status") { Show-LocalStatus }
    elseif ($Action -eq "deploy") { Invoke-LocalDeploy "full" }
    else { Invoke-LocalDeploy $Action }
    exit 0
  } catch {
    Write-Host ""
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
}
