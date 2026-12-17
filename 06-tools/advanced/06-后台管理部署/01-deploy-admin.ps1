param(
  [switch]$Status,
  [switch]$Restart,
  [switch]$DryRun,
  [switch]$PackOnly
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Info([string]$s) { Write-Host "      $s" -ForegroundColor Gray }
function Ok([string]$s) { Write-Host "      [OK] $s" -ForegroundColor Green }
function Warn([string]$s) { Write-Host "      [WARN] $s" -ForegroundColor Yellow }
function Fail([string]$s) { Write-Host ""; Write-Host "[ERROR] $s" -ForegroundColor Red; exit 1 }

$scriptDir = $PSScriptRoot
. (Join-Path $scriptDir "..\02-SQL发版工具\ssh-config.ps1")
$configPath = Join-Path $scriptDir "01-后台部署配置.json"
if (-not (Test-Path -LiteralPath $configPath)) { Fail "找不到配置：$configPath" }
$cfg = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json

function Resolve-From([string]$baseDir, [string]$p) {
  if ([string]::IsNullOrWhiteSpace($p)) { return $baseDir }
  if ([IO.Path]::IsPathRooted($p)) { return [IO.Path]::GetFullPath($p) }
  return [IO.Path]::GetFullPath((Join-Path $baseDir $p))
}
function ShellQuote([string]$s) { return "'" + ($s -replace "'", "'\''") + "'" }

$sshConfigPath = Resolve-From $scriptDir $cfg.sshConfig
if (-not (Test-Path -LiteralPath $sshConfigPath)) { Fail "找不到 SSH/数据库配置：$sshConfigPath" }
$sshCfg = Get-WechatEduSshConfig -ConfigPath $sshConfigPath
$sshConfigDir = Split-Path -Parent $sshConfigPath
$projectRoot = Resolve-From $scriptDir $cfg.localProjectDir
$outputDir = Resolve-From $scriptDir $cfg.outputDir
$adminSource = Join-Path $projectRoot ([string]$cfg.sourceDir)
$localScript = Join-Path $scriptDir "02-server-admin-deploy.sh"
if (-not (Test-Path -LiteralPath $adminSource)) { Fail "找不到后台源码：$adminSource" }
if (-not (Test-Path -LiteralPath $localScript)) { Fail "找不到服务器端脚本：$localScript" }

$hostName = [string]$sshCfg.host
$user = if ($sshCfg.user) { [string]$sshCfg.user } else { "root" }
$portSsh = if ($sshCfg.port) { [int]$sshCfg.port } else { 22 }
$keyFile = [string]$sshCfg.keyFile
$target = "$user@$hostName"
$remoteBase = [string]$cfg.remoteBase
$remoteDirAdmin = [string]$cfg.remoteDir
$remoteScript = [string]$cfg.remoteScript
$inbox = [string]$cfg.paths.inbox
$backup = [string]$cfg.paths.backup
$done = [string]$cfg.paths.done
$app = $cfg.app
$publicUrl = [string]$cfg.publicUrl
$publicLoginUrl = [string]$cfg.publicLoginUrl
$publicHealthUrl = [string]$cfg.publicHealthUrl

if (-not $remoteScript.Contains("/")) { Fail "remoteScript 必须是服务器绝对路径：$remoteScript" }
$remoteScriptDir = $remoteScript.Substring(0, $remoteScript.LastIndexOf("/"))

$ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$scp = (Get-Command scp -ErrorAction SilentlyContinue).Source
$tar = Join-Path $env:SystemRoot ("System32" + [IO.Path]::DirectorySeparatorChar + "tar.exe")
if (-not $PackOnly -and (-not $ssh -or -not $scp)) { Fail "未找到 OpenSSH 的 ssh/scp" }
if (-not (Test-Path -LiteralPath $tar)) { Fail "未找到 Windows tar：$tar" }

$sshArgs = @("-p", "$portSsh", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
$scpArgs = @("-P", "$portSsh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
if (-not $PackOnly -and $keyFile) {
  $keyPath = Resolve-WechatEduSshKeyPath -Config $sshCfg -ConfigDir $sshConfigDir
  if (-not (Test-Path -LiteralPath $keyPath)) { Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $sshConfigPath)) }
  $keyFile = $keyPath
  $sshArgs += @("-i", $keyPath)
  $scpArgs += @("-i", $keyPath)
}

function Send-File([string]$src, [string]$dst) {
  if ($DryRun) { Write-Host "      [DRY] scp $src -> $dst" -ForegroundColor DarkYellow; return }
  & $scp @scpArgs $src $dst
  if ($LASTEXITCODE -eq 255) { Fail "SCP 认证失败。请检查 SSH 私钥：$keyFile" }
  if ($LASTEXITCODE -ne 0) { Fail "上传失败：$src" }
}
function Invoke-Remote([string]$command) {
  if ($DryRun) { Write-Host "      [DRY] ssh $target $command" -ForegroundColor DarkYellow; return }
  & $ssh @sshArgs $target $command
  if ($LASTEXITCODE -eq 255) { Fail "SSH 认证失败。请先运行 02-SQL发版工具\00-SSH密钥配置.bat 并确认 keyFile 已授权。当前 keyFile：$keyFile" }
  if ($LASTEXITCODE -ne 0) { Fail "远程命令失败（退出码 $LASTEXITCODE）" }
}

function Build-EnvText {
  $parts = @(
    "APP_NAME=$(ShellQuote ([string]$app.name))",
    "PORT=$(ShellQuote ([string]$app.port))",
    "HOSTNAME=$(ShellQuote ([string]$app.hostname))",
    "REMOTE_BASE=$(ShellQuote $remoteBase)",
    "ADMIN_DIR=$(ShellQuote $remoteDirAdmin)",
    "BACKEND_DIR=$(ShellQuote ("$remoteBase/03-server"))",
    "BACKEND_BASE_URL=$(ShellQuote ([string]$app.backendBaseUrl))",
    "INBOX=$(ShellQuote $inbox)",
    "BACKUP=$(ShellQuote $backup)",
    "DONE=$(ShellQuote $done)",
    "PUBLIC_URL=$(ShellQuote $publicUrl)",
    "PUBLIC_LOGIN_URL=$(ShellQuote $publicLoginUrl)",
    "PUBLIC_HEALTH_URL=$(ShellQuote $publicHealthUrl)",
    "KEEP_BACKUPS=$(ShellQuote ([string]$cfg.options.keepBackups))",
    "NPM_INSTALL_CMD=$(ShellQuote ([string]$cfg.options.npmInstallCommand))",
    "NPM_REGISTRY=$(ShellQuote ([string]$cfg.options.npmRegistry))"
  )
  return ($parts -join " ")
}

function Show-AccessLinks {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  后台管理系统部署完成 · 访问地址" -ForegroundColor Green
  Write-Host "  后台地址：$publicUrl" -ForegroundColor Green
  Write-Host "  登录地址：$publicLoginUrl" -ForegroundColor Green
  Write-Host "  后端接口：$publicHealthUrl" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green
}

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · 后台管理系统（07-admin）部署" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray
Info "本地源码：$adminSource"
Info "服务器：$target"
Info "服务器目录：$remoteDirAdmin"
Info "PM2 应用：$($app.name) : $($app.port)"
Info "访问地址：$publicUrl"

$archive = $null
if (-not $Status -and -not $Restart) {
  Write-Host ""
  Write-Host "[1/4] 打包 07-admin 源码（不含 node_modules / .next / .env.local）" -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $archive = Join-Path $outputDir ("wechat-edu-admin-$stamp.tar.gz")
  $stage = Join-Path $env:TEMP ("wechat-edu-admin-pack-$stamp-$PID")
  $stageAdmin = Join-Path $stage "07-admin"
  New-Item -ItemType Directory -Force -Path $stageAdmin | Out-Null
  $exclude = @('node_modules', '.next', '.env.local', 'logs', 'release', '.git')
  try {
    Get-ChildItem -LiteralPath $adminSource -Force | ForEach-Object {
      if ($exclude -contains $_.Name -or $_.Name -like '*.log') { return }
      Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $stageAdmin $_.Name) -Recurse -Force
    }
    & $tar -czf $archive -C $stage "07-admin"
    if ($LASTEXITCODE -ne 0) { Fail "tar 打包失败（退出码 $LASTEXITCODE）" }
  } finally {
    Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
  }
  $entries = @(& $tar -tzf $archive)
  if (-not ($entries -contains "07-admin/package.json")) { Fail "包内缺少 07-admin/package.json" }
  if (-not ($entries -contains "07-admin/next.config.ts")) { Fail "包内缺少 07-admin/next.config.ts" }
  if (-not ($entries -contains "07-admin/start-standalone.sh")) { Fail "包内缺少 07-admin/start-standalone.sh" }
  if ($entries -match "(^|/)node_modules/") { Fail "包内不应包含 node_modules" }
  if ($entries -match "(^|/)\.env\.local$") { Fail "包内不应包含 .env.local" }
  Ok ("已生成 {0}（{1:N1} KB）" -f $archive, ((Get-Item -LiteralPath $archive).Length / 1KB))
  if ($PackOnly) {
    Write-Host ""
    Write-Host "==================================================" -ForegroundColor Green
    Write-Host "  仅打包完成（未上传）" -ForegroundColor Green
    Write-Host "  代码包：$archive" -ForegroundColor Green
    Write-Host "==================================================" -ForegroundColor Green
    exit 0
  }

  Write-Host ""
  Write-Host "[2/4] 创建服务器目录并上传部署脚本" -ForegroundColor Cyan
  Invoke-Remote "mkdir -p $(ShellQuote $inbox) $(ShellQuote $backup) $(ShellQuote $done) $(ShellQuote $remoteScriptDir) $(ShellQuote $remoteDirAdmin)"
  Send-File $localScript "${target}:$remoteScript"
  Ok "02-server-admin-deploy.sh"

  Write-Host ""
  Write-Host "[3/4] 上传后台部署包" -ForegroundColor Cyan
  $archiveName = [IO.Path]::GetFileName($archive)
  Send-File $archive "${target}:$inbox/"
  Ok "已上传到 $inbox/$archiveName"

  Write-Host ""
  Write-Host "[4/4] 服务器端安装依赖 / 构建 / PM2 启动 / 健康检查" -ForegroundColor Cyan
  $envText = Build-EnvText
  $remoteArchive = "$inbox/$archiveName"
  $remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) $(ShellQuote $remoteArchive)"
  Invoke-Remote $remoteCmd
  if (-not $DryRun) { Show-AccessLinks }
  exit 0
}

if ($Status) {
  Write-Host "[状态] 查询服务器后台管理系统状态" -ForegroundColor Cyan
  Invoke-Remote "mkdir -p $(ShellQuote $remoteScriptDir)"
  Send-File $localScript "${target}:$remoteScript"
  $envText = Build-EnvText
  Invoke-Remote "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) --status"
  Write-Host ""
  Write-Host "后台地址：$publicUrl" -ForegroundColor Green
  exit 0
}

if ($Restart) {
  Write-Host "[重启] 服务器后台管理系统重启" -ForegroundColor Cyan
  Invoke-Remote "mkdir -p $(ShellQuote $remoteScriptDir)"
  Send-File $localScript "${target}:$remoteScript"
  $envText = Build-EnvText
  Invoke-Remote "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) --restart"
  if (-not $DryRun) { Show-AccessLinks }
  exit 0
}
