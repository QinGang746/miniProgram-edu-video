param(
  [ValidateSet("menu", "full", "code", "sql", "restart", "status", "rollback", "admin", "admin-status")]
  [string]$Action = "menu"
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$toolsDir = $PSScriptRoot
$projectRoot = Split-Path -Parent $toolsDir
$coreDir = Join-Path $toolsDir "core"
$sqlToolDir = $coreDir
$backendToolDir = $coreDir
$adminToolDir = $coreDir
$adminScriptPath = Join-Path $coreDir "01-deploy-admin.ps1"
$configPath = Join-Path $toolsDir "config\部署配置.json"
$configDir = Split-Path -Parent $configPath
$rollbackServerScript = Join-Path $coreDir "02-server-rollback.sh"
. (Join-Path $coreDir "deploy-config.ps1")

function Get-DeployConfig { return Get-WechatEduDeployConfig -ConfigPath $configPath }

$psExe = (Get-Command powershell -ErrorAction SilentlyContinue).Source
if (-not $psExe) { $psExe = "powershell" }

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

function ShellQuote([string]$s) { return "'" + ($s -replace "'", "'\''") + "'" }

function Invoke-ChildScript([string]$ScriptPath, [string[]]$ScriptArgs) {
  if (-not (Test-Path -LiteralPath $ScriptPath)) { Fail "找不到脚本：$ScriptPath" }
  if ($null -eq $ScriptArgs) { $ScriptArgs = @() }
  & $psExe -NoProfile -ExecutionPolicy Bypass -File $ScriptPath @ScriptArgs | Out-Host
  return $LASTEXITCODE
}

function Test-PublicHealth {
  try {
    $cfg = Get-DeployConfig
    $url = [string]$cfg.domain.healthUrl
    if (-not $url) { $url = ([string]$cfg.domain.publicBaseUrl).TrimEnd("/") + "/api/health" }
    $r = Invoke-RestMethod -Uri $url -TimeoutSec 10 -ErrorAction Stop
    if ($r.code -eq 0 -and $r.data.db -eq $true) {
      Ok "线上健康检查通过：$url"
      return $true
    }
    Warn "线上健康检查返回异常：$($r | ConvertTo-Json -Compress)"
    return $false
  } catch {
    Warn "公网健康检查失败（可能受网络/防火墙影响）：$($_.Exception.Message)"
    return $false
  }
}

function Invoke-SqlUpgrade {
  Write-Title "步骤 · 打包并升级线上 SQL（03-sql 顶层全部 .sql）"
  $code = Invoke-ChildScript (Join-Path $sqlToolDir "01-pack-sql.ps1") @()
  if ($code -ne 0) { Fail "SQL 打包失败（退出码 $code）" }

  $releaseSqlDir = Join-Path $projectRoot "release\sql"
  $zip = Get-ChildItem -LiteralPath $releaseSqlDir -Filter "wechat-edu-sql-*.zip" -File -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $zip) { Fail "没有找到 SQL 包：$releaseSqlDir" }
  Info "使用 SQL 包：$($zip.Name)"

  $code = Invoke-ChildScript (Join-Path $sqlToolDir "02-server-sql-upgrade.ps1") @("-PackPath", $zip.FullName)
  if ($code -ne 0) { Fail "线上 SQL 升级失败（退出码 $code）" }
  Ok "线上 SQL 升级完成"
}

function Invoke-CodeDeploy {
  Write-Title "步骤 · 打包并发布最新代码（后端 + 电脑上传页 + 网页版 H5）"
  $code = Invoke-ChildScript (Join-Path $backendToolDir "01-deploy-backend.ps1") @()
  if ($code -ne 0) { Fail "线上代码部署失败（退出码 $code）" }
  Ok "线上代码部署完成"
}

function Get-AdminConfig {
  try {
    $cfg = Get-DeployConfig
    return [pscustomobject]@{
      includeInCodeDeploy = if ($null -eq $cfg.admin.includeInCodeDeploy) { $true } else { [bool]$cfg.admin.includeInCodeDeploy }
      publicUrl = [string]$cfg.domain.adminUrl
      publicLoginUrl = [string]$cfg.domain.adminLoginUrl
    }
  } catch { return $null }
}
function Test-AdminIncludeInCodeDeploy {
  $adminCfg = Get-AdminConfig
  if (-not $adminCfg) { return $false }
  if ($null -eq $adminCfg.includeInCodeDeploy) { return $true }
  return [bool]$adminCfg.includeInCodeDeploy
}
function Invoke-AdminDeploy {
  if (-not (Test-Path -LiteralPath $adminScriptPath)) { Fail "找不到后台部署脚本：$adminScriptPath" }
  Write-Title "步骤 · 部署/升级后台管理系统（07-admin）"
  $code = Invoke-ChildScript $adminScriptPath @()
  if ($code -ne 0) { Fail "后台管理系统部署失败（退出码 $code）" }
  Ok "后台管理系统部署完成"
  $adminCfg = Get-AdminConfig
  if ($adminCfg) {
    Write-Host ""
    Write-Host "  后台管理系统访问地址：$([string]$adminCfg.publicUrl)" -ForegroundColor Green
    Write-Host "  后台登录地址：$([string]$adminCfg.publicLoginUrl)" -ForegroundColor Green
  }
}
function Invoke-AdminStatus {
  if (-not (Test-Path -LiteralPath $adminScriptPath)) { Fail "找不到后台部署脚本：$adminScriptPath" }
  $code = Invoke-ChildScript $adminScriptPath @("-Status")
  $adminCfg = Get-AdminConfig
  if ($adminCfg) {
    Write-Host "  后台管理系统访问地址：$([string]$adminCfg.publicUrl)" -ForegroundColor Green
  }
  return $code
}

function Get-TopLevelSqlFiles {
  $sqlDir = Join-Path $projectRoot "03-sql"
  if (-not (Test-Path -LiteralPath $sqlDir)) { return @() }
  return @(Get-ChildItem -LiteralPath $sqlDir -File -Filter "*.sql" -ErrorAction SilentlyContinue | Sort-Object Name)
}

function Invoke-FullDeploy {
  Write-Title "微课学堂 · 线上一键部署 / 升级（代码 + SQL）"
  Info "流程：打包最新 SQL → 上传并升级数据库 → 打包最新代码 → 上传 → kill 旧服务 → 覆盖代码 → 安装依赖 → 重启 → 健康检查"
  $sqlFiles = Get-TopLevelSqlFiles
  if ($sqlFiles.Count -gt 0) {
    Invoke-SqlUpgrade
  } else {
    Warn "03-sql 顶层没有待执行的 .sql 文件（已归档到 已执行/ 子目录），跳过 SQL 升级，仅部署代码"
  }
  Invoke-CodeDeploy
  if (Test-AdminIncludeInCodeDeploy) { Invoke-AdminDeploy }
  Test-PublicHealth | Out-Null
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  线上一键部署完成（代码 + SQL）" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green
}

function Invoke-CodeOnly {
  Write-Title "微课学堂 · 线上仅升级代码"
  Invoke-CodeDeploy
  if (Test-AdminIncludeInCodeDeploy) { Invoke-AdminDeploy }
  Test-PublicHealth | Out-Null
  $adminCfg = Get-AdminConfig
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  线上代码升级完成" -ForegroundColor Green
  if ($adminCfg) { Write-Host "  后台管理系统：$([string]$adminCfg.publicUrl)" -ForegroundColor Green }
  Write-Host "============================================================" -ForegroundColor Green
}

function Invoke-SqlOnly {
  Write-Title "微课学堂 · 线上仅升级 SQL"
  $sqlFiles = Get-TopLevelSqlFiles
  if ($sqlFiles.Count -eq 0) {
    Warn "03-sql 顶层没有待执行的 .sql 文件（已归档到 已执行/ 子目录），无需升级 SQL"
    return
  }
  Invoke-SqlUpgrade
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  线上 SQL 升级完成" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green
}

function Invoke-RestartService {
  Write-Title "微课学堂 · 线上重启服务（kill 旧服务 → 启动 → 健康检查）"
  $ctx = Get-RollbackContext
  $remoteBase = [string]$ctx.backendCfg.remoteBase
  $remoteDir = "$remoteBase/backend-deploy"
  $remoteScript = "$remoteDir/deploy-backend.sh"
  $localScript = Join-Path $backendToolDir "02-server-deploy.sh"
  if (-not (Test-Path -LiteralPath $localScript)) { Fail "找不到服务器端部署脚本：$localScript" }
  $target = "$($ctx.user)@$($ctx.host)"
  $sshExe = $ctx.sshExe
  $scpExe = $ctx.scpExe
  $sshArgs = @($ctx.sshArgs)
  $scpArgs = @($ctx.scpArgs)

  & $sshExe @sshArgs $target "mkdir -p '$remoteDir'" | Out-Host
  if ($LASTEXITCODE -ne 0) { Fail "SSH 连接失败（退出码 $LASTEXITCODE），请先检查 SSH 密钥配置" }
  & $scpExe @scpArgs $localScript "${target}:$remoteScript" | Out-Host
  if ($LASTEXITCODE -ne 0) { Fail "上传服务器端重启脚本失败（退出码 $LASTEXITCODE）" }

  $envParts = @(
    "APP_NAME=$(ShellQuote ([string]$ctx.backendCfg.app.name))",
    "PORT=$(ShellQuote ([string]$ctx.backendCfg.app.port))",
    "REMOTE_BASE=$(ShellQuote $remoteBase)",
    "INBOX=$(ShellQuote ([string]$ctx.backendCfg.paths.inbox))",
    "BACKUP=$(ShellQuote ([string]$ctx.backendCfg.paths.backup))",
    "DONE=$(ShellQuote ([string]$ctx.backendCfg.paths.done))",
    "MEDIA_ROOT=$(ShellQuote ([string]$ctx.backendCfg.mediaRoot))",
    "PUBLIC_BASE_URL=$(ShellQuote ([string]$ctx.backendCfg.publicBaseUrl))"
  )
  $envText = $envParts -join " "
  $remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) --restart"
  & $sshExe @sshArgs $target $remoteCmd | Out-Host
  if ($LASTEXITCODE -eq 255) { Fail "SSH 认证失败，请检查 SSH 私钥配置" }
  if ($LASTEXITCODE -ne 0) { Fail "线上重启服务失败（退出码 $LASTEXITCODE）" }
  Test-PublicHealth | Out-Null
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  线上服务重启完成" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green
}

function Show-OnlineStatus {
  Write-Title "线上服务器状态"
  $code1 = Invoke-ChildScript (Join-Path $sqlToolDir "02-server-sql-upgrade.ps1") @("-Status")
  $code2 = Invoke-ChildScript (Join-Path $backendToolDir "01-deploy-backend.ps1") @("-Status")
  $code3 = Invoke-AdminStatus
  Test-PublicHealth | Out-Null
  if ($code1 -ne 0 -or $code2 -ne 0 -or $code3 -ne 0) { Warn "部分状态查询返回非 0（SQL=$code1, 后端=$code2, 后台=$code3）" }
}

function Get-RollbackContext {
  $cfg = Get-DeployConfig
  $keyPath = Resolve-WechatEduSshKeyPath -Config $cfg -ConfigDir $configDir
  $keyFile = [string]$cfg.server.keyFile
  if ($keyFile -and (-not $keyPath -or -not (Test-Path -LiteralPath $keyPath))) {
    Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $configPath))
  }
  $remoteBase = [string]$cfg.server.remoteBase
  $backendCfg = [pscustomobject]@{
    remoteBase = $remoteBase
    mediaRoot = [string]$cfg.server.mediaRoot
    publicBaseUrl = [string]$cfg.domain.publicBaseUrl
    app = $cfg.backend
    paths = [pscustomobject]@{
      inbox = "$remoteBase/backend-inbox"
      backup = "$remoteBase/backend-backup"
      done = "$remoteBase/backend-done"
    }
  }
  $hostName = [string]$cfg.server.host
  $user = if ($cfg.server.user) { [string]$cfg.server.user } else { "root" }
  $port = if ($cfg.server.port) { [int]$cfg.server.port } else { 22 }
  $db = $cfg.database
  $dbPassword = Get-WechatEduDbPassword -Config $cfg
  if (-not $dbPassword) {
    $secure = Read-Host "请输入服务器数据库密码（$($db.user)@$($db.host)，不回显）" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $dbPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  }
  $sshExe = (Get-Command ssh -ErrorAction SilentlyContinue).Source
  $scpExe = (Get-Command scp -ErrorAction SilentlyContinue).Source
  if (-not $sshExe -or -not $scpExe) { Fail "未找到 OpenSSH 的 ssh/scp" }
  $sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
  $scpArgs = @("-P", "$port", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
  if ($keyFile) {
    $sshArgs += @("-i", $keyPath)
    $scpArgs += @("-i", $keyPath)
  }
  return @{
    sshCfg = $cfg
    backendCfg = $backendCfg
    host = $hostName
    user = $user
    port = $port
    db = $db
    dbPassword = $dbPassword
    sshExe = $sshExe
    scpExe = $scpExe
    sshArgs = $sshArgs
    scpArgs = $scpArgs
  }
}

function Invoke-RollbackRemote([string]$RemoteArgs) {
  $ctx = Get-RollbackContext
  $remoteBase = [string]$ctx.backendCfg.remoteBase
  $remoteDir = "$remoteBase/backend-deploy"
  $remoteScript = "$remoteDir/rollback.sh"
  $target = "$($ctx.user)@$($ctx.host)"
  if (-not (Test-Path -LiteralPath $rollbackServerScript)) { Fail "找不到回滚脚本：$rollbackServerScript" }

  $sshExe = $ctx.sshExe
  $scpExe = $ctx.scpExe
  $sshArgs = @($ctx.sshArgs)
  $scpArgs = @($ctx.scpArgs)
  & $sshExe @sshArgs $target "mkdir -p '$remoteDir'"
  if ($LASTEXITCODE -ne 0) { Fail "SSH 连接失败（退出码 $LASTEXITCODE），请先检查 SSH 密钥配置" }
  & $scpExe @scpArgs $rollbackServerScript "${target}:$remoteScript"
  if ($LASTEXITCODE -ne 0) { Fail "上传回滚脚本失败（退出码 $LASTEXITCODE）" }

  $sqlBackup = "$remoteBase/sql-backup"
  $envParts = @(
    "APP_NAME=$(ShellQuote ([string]$ctx.backendCfg.app.name))",
    "PORT=$(ShellQuote ([string]$ctx.backendCfg.app.port))",
    "REMOTE_BASE=$(ShellQuote $remoteBase)",
    "BACKUP=$(ShellQuote ([string]$ctx.backendCfg.paths.backup))",
    "SQL_BACKUP=$(ShellQuote $sqlBackup)",
    "DB_HOST=$(ShellQuote ([string]$ctx.db.host))",
    "DB_PORT=$(ShellQuote ([string]$ctx.db.port))",
    "DB_USER=$(ShellQuote ([string]$ctx.db.user))",
    "DB_PASSWORD=$(ShellQuote $ctx.dbPassword)",
    "DB_NAME=$(ShellQuote ([string]$ctx.db.name))",
    "MYSQL_BIN=$(ShellQuote ([string]$ctx.db.mysqlBin))",
    "MYSQLDUMP_BIN=$(ShellQuote ([string]$ctx.db.mysqldumpBin))"
  )
  $envText = $envParts -join " "
  $remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) $RemoteArgs"
  & $sshExe @sshArgs $target $remoteCmd
  if ($LASTEXITCODE -eq 255) { Fail "SSH 认证失败，请检查 SSH 私钥配置" }
  if ($LASTEXITCODE -ne 0) { Fail "远程回滚失败（退出码 $LASTEXITCODE）" }
}

function Show-RollbackMenu {
  while ($true) {
    Write-Host ""
    Write-Host "  ---------- 线上回滚 ----------" -ForegroundColor Yellow
    Write-Host "    1. 查看可用备份（代码 / 数据库）"
    Write-Host "    2. 回滚代码到最近一次备份"
    Write-Host "    3. 回滚数据库到最近一次备份"
    Write-Host "    4. 指定代码备份文件回滚"
    Write-Host "    5. 指定数据库备份文件回滚"
    Write-Host "    0. 返回"
    Write-Host ""
    $inputVal = Read-Host "请选择"
    if ($null -eq $inputVal) { return }
    $choice = $inputVal.Trim()
    try {
      switch ($choice) {
        "1" { Invoke-RollbackRemote "--list" }
        "2" {
          $confirm = (Read-Host "将把线上代码回滚到最近一次备份（自动重启并健康检查），输入 YES 确认").Trim()
          if ($confirm -eq "YES") { Invoke-RollbackRemote "--code" } else { Warn "已取消" }
        }
        "3" {
          $confirm = (Read-Host "将用最近一次数据库备份覆盖线上数据库（不可撤销），输入 YES 确认").Trim()
          if ($confirm -eq "YES") { Invoke-RollbackRemote "--db" } else { Warn "已取消" }
        }
        "4" {
          $name = (Read-Host "请输入代码备份文件名（如 backend-20261215-140000.tar.gz）").Trim()
          if ($name) { Invoke-RollbackRemote ("--code " + (ShellQuote $name)) } else { Warn "未输入文件名，已取消" }
        }
        "5" {
          $name = (Read-Host "请输入数据库备份文件名（如 weChat_edu-20261215-140000.sql）").Trim()
          if ($name) {
            $confirm = (Read-Host "将用该备份覆盖线上数据库（不可撤销），输入 YES 确认").Trim()
            if ($confirm -eq "YES") { Invoke-RollbackRemote ("--db " + (ShellQuote $name)) } else { Warn "已取消" }
          } else { Warn "未输入文件名，已取消" }
        }
        "0" { return }
        default { Warn "请输入 0-5"; continue }
      }
    } catch {
      Write-Host ""
      Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    Read-Host "按 Enter 继续" | Out-Null
  }
}

function Invoke-Action([string]$name) {
  switch ($name) {
    "full" { Invoke-FullDeploy }
    "code" { Invoke-CodeOnly }
    "sql" { Invoke-SqlOnly }
    "restart" { Invoke-RestartService }
    "status" { Show-OnlineStatus }
    "rollback" { Show-RollbackMenu }
    "admin" { Invoke-AdminDeploy }
    "admin-status" { $c = Invoke-AdminStatus; if ($c -ne 0) { Fail "后台状态查询失败（退出码 $c）" } }
    "menu" { Show-OnlineMenu }
    default { Fail "未知操作：$name" }
  }
}

function Show-OnlineMenu {
  while ($true) {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  微课学堂 · 线上一键部署 / 升级" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "    1. 升级代码 + SQL（推荐：打包→SQL升级→kill旧服务→部署→重启→健康检查，含后台管理系统）"
    Write-Host "    2. 只升级代码（后端 + 上传页 + H5 + 后台管理系统）"
    Write-Host "    3. 只升级 SQL"
    Write-Host "    4. 重启服务"
    Write-Host "    5. 查看状态"
    Write-Host "    6. 回滚"
    Write-Host "    7. 部署/升级后台管理系统（07-admin，完成后返回访问地址）"
    Write-Host "    8. 查看后台管理系统状态"
    Write-Host "    0. 退出"
    Write-Host ""
    $inputVal = Read-Host "请选择"
    if ($null -eq $inputVal) { return }
    $choice = $inputVal.Trim()
    try {
      switch ($choice) {
        "1" { Invoke-FullDeploy }
        "2" { Invoke-CodeOnly }
        "3" { Invoke-SqlOnly }
        "4" { Invoke-RestartService }
        "5" { Show-OnlineStatus }
        "6" { Show-RollbackMenu; continue }
        "7" { Invoke-AdminDeploy }
        "8" { $c = Invoke-AdminStatus; if ($c -ne 0) { Warn "后台状态查询返回非 0" } }
        "0" { return }
        default { Warn "请输入 0-8"; continue }
      }
    } catch {
      Write-Host ""
      Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    Read-Host "按 Enter 返回菜单" | Out-Null
  }
}

if ($Action -eq "menu") {
  try {
    Show-OnlineMenu
    exit 0
  } catch {
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
} else {
  try {
    Invoke-Action $Action
    exit 0
  } catch {
    Write-Host ""
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
}
