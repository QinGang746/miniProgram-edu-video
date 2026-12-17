param(
  [string]$PackPath = "",
  [string]$ConfigPath = "",
  [switch]$Status,
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Info([string]$s) { Write-Host "      $s" -ForegroundColor Gray }
function Ok([string]$s) { Write-Host "      [OK] $s" -ForegroundColor Green }
function Warn([string]$s) { Write-Host "      [WARN] $s" -ForegroundColor Yellow }
function Fail([string]$s) { Write-Host ""; Write-Host "[ERROR] $s" -ForegroundColor Red; exit 1 }

$scriptDir = $PSScriptRoot
$toolsDir = Split-Path -Parent $scriptDir
$projectRoot = Split-Path -Parent $toolsDir
. (Join-Path $scriptDir "deploy-config.ps1")
if ($PackPath -eq "--status") { $Status = $true; $PackPath = "" }
if ($PackPath -eq "--dry-run") { $DryRun = $true; $PackPath = "" }
if (-not $ConfigPath) { $ConfigPath = Join-Path $toolsDir "config\部署配置.json" }
if (-not (Test-Path -LiteralPath $ConfigPath)) { Fail "找不到部署配置：$ConfigPath" }
$cfg = Get-WechatEduDeployConfig -ConfigPath $ConfigPath
$configDir = Split-Path -Parent $ConfigPath

function ShellQuote([string]$s) { return "'" + ($s -replace "'", "'\''") + "'" }
$server = $cfg.server
$db = $cfg.database
$remoteBase = [string]$server.remoteBase
$keepPacks = if ($null -ne $cfg.sql.keepPacks) { [int]$cfg.sql.keepPacks } else { 10 }
$restartCommand = if ($null -ne $cfg.sql.restartCommand) { [string]$cfg.sql.restartCommand } else { "" }

$hostName = [string]$server.host
$user = if ($server.user) { [string]$server.user } else { "root" }
$port = if ($server.port) { [int]$server.port } else { 22 }
$keyFile = [string]$server.keyFile
$remoteScript = "$remoteBase/sql-deploy/sql-upgrade.sh"
$localPackDir = Join-Path $projectRoot "release\sql"
$localScript = Join-Path $scriptDir "02-server-sql-upgrade.sh"
if (-not (Test-Path -LiteralPath $localScript)) { Fail "找不到本地上传脚本：$localScript" }

$ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$scp = (Get-Command scp -ErrorAction SilentlyContinue).Source
if (-not $ssh -or -not $scp) { Fail "未找到 OpenSSH 的 ssh/scp，请安装 Windows OpenSSH Client" }

if (-not $hostName -or $hostName -match "YOUR_") {
  Write-Host "请输入服务器公网 IP：" -NoNewline -ForegroundColor Cyan
  $hostName = (Read-Host).Trim()
  if (-not $hostName) { Fail "未输入服务器 IP" }
}

$target = "$user@$hostName"
$sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
$scpArgs = @("-P", "$port", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
if ($keyFile) {
  $keyPath = Resolve-WechatEduSshKeyPath -Config $cfg -ConfigDir $configDir
  if (-not (Test-Path -LiteralPath $keyPath)) { Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $ConfigPath)) }
  $keyFile = $keyPath
  $sshArgs += @("-i", $keyPath)
  $scpArgs += @("-i", $keyPath)
}

$inbox = "$remoteBase/sql-inbox"
$backup = "$remoteBase/sql-backup"
$done = "$remoteBase/sql-done"
if (-not $remoteScript.Contains("/")) { Fail "remoteScript 必须是服务器绝对路径：$remoteScript" }
$remoteDir = $remoteScript.Substring(0, $remoteScript.LastIndexOf("/"))

$db = $cfg.database
$dbPassword = [string]$db.password
if ($db.passwordEnv) {
  $envValue = [Environment]::GetEnvironmentVariable([string]$db.passwordEnv)
  if ($envValue) { $dbPassword = $envValue }
}
if (-not $dbPassword -and -not $DryRun) {
  $secure = Read-Host "请输入数据库密码（$($db.user)@$($db.host)，不回显）" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $dbPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Invoke-Remote([string]$command) {
  if ($DryRun) {
    $display = $command -replace "DB_PASSWORD='[^']*'", "DB_PASSWORD='***'"
    Write-Host "      [DRY] ssh $target $display" -ForegroundColor DarkYellow
    return
  }
  & $ssh @sshArgs $target $command
  if ($LASTEXITCODE -eq 255) {
    Fail "SSH 认证失败。服务器只接受公钥登录，请确认 keyFile 指向正确私钥，并把对应 .pub 公钥加入服务器 /root/.ssh/authorized_keys。当前 keyFile：$keyFile"
  }
  if ($LASTEXITCODE -ne 0) { Fail "远程命令失败（退出码 $LASTEXITCODE）" }
}
function Send-File([string]$src, [string]$dst) {
  if ($DryRun) { Write-Host "      [DRY] scp $src -> $dst" -ForegroundColor DarkYellow; return }
  & $scp @scpArgs $src $dst
  if ($LASTEXITCODE -eq 255) {
    Fail "SCP 认证失败。请确认 keyFile 指向正确私钥，并把对应 .pub 公钥加入服务器 /root/.ssh/authorized_keys。当前 keyFile：$keyFile"
  }
  if ($LASTEXITCODE -ne 0) { Fail "上传失败：$src" }
}

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · SQL 服务器升级" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray
Info "服务器：$target"
Info "远程脚本：$remoteScript"
Info "SQL 目录：$inbox"
Info "备份目录：$backup"
Info "数据库：$($db.name)"

Write-Host ""
Write-Host "[1/4] 创建服务器目录" -ForegroundColor Cyan
Invoke-Remote "mkdir -p $(ShellQuote $inbox) $(ShellQuote $backup) $(ShellQuote $done) $(ShellQuote $remoteDir)"

Write-Host "[2/4] 上传远程脚本" -ForegroundColor Cyan
Send-File $localScript "${target}:$remoteScript"
Ok "sql-upgrade.sh"

if (-not $Status) {
  if (-not $PackPath) {
    if (-not (Test-Path -LiteralPath $localPackDir)) { Fail "SQL 包目录不存在：$localPackDir" }
    $latest = Get-ChildItem -LiteralPath $localPackDir -Filter "wechat-edu-sql-*.zip" -File |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) { Fail "没有找到 SQL 包，请先运行 一键部署.bat 的打包选项" }
    $PackPath = $latest.FullName
  } elseif (-not [IO.Path]::IsPathRooted($PackPath)) {
    $PackPath = Resolve-Relative $PackPath
  }
  if (-not (Test-Path -LiteralPath $PackPath)) { Fail "SQL 包不存在：$PackPath" }
  $packName = [IO.Path]::GetFileName($PackPath)
  Write-Host "[3/4] 上传 SQL 包 $packName" -ForegroundColor Cyan
  Send-File $PackPath "${target}:$inbox/"
  Ok "已上传到 $inbox/$packName"
} else {
  Write-Host "[3/4] 仅查看状态，不上传 SQL 包" -ForegroundColor Cyan
}

Write-Host "[4/4] 执行远程升级" -ForegroundColor Cyan
$envParts = @(
  "DB_NAME=$(ShellQuote ([string]$db.name))",
  "DB_HOST=$(ShellQuote ([string]$db.host))",
  "DB_PORT=$(ShellQuote ([string]$db.port))",
  "DB_USER=$(ShellQuote ([string]$db.user))",
  "DB_PASSWORD=$(ShellQuote $dbPassword)",
  "MYSQL_BIN=$(ShellQuote ([string]$db.mysqlBin))",
  "MYSQLDUMP_BIN=$(ShellQuote ([string]$db.mysqldumpBin))",
  "SQL_INBOX=$(ShellQuote $inbox)",
  "SQL_BACKUP=$(ShellQuote $backup)",
  "SQL_DONE=$(ShellQuote $done)",
  "RESTART_CMD=$(ShellQuote $restartCommand)",
  "KEEP_PACKS=$(ShellQuote ([string]$keepPacks))"
)
$envText = $envParts -join " "
if ($Status) {
  $remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) --status"
} else {
  $remoteZip = "$inbox/$packName"
  $remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) $(ShellQuote $remoteZip)"
}
Invoke-Remote $remoteCmd
Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
if ($Status) { Write-Host "  状态查询完成" -ForegroundColor Green }
else { Write-Host "  SQL 部署完成" -ForegroundColor Green }
Write-Host "==================================================" -ForegroundColor Green
exit 0
