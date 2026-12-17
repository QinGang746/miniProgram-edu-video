param(
  [switch]$Status,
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
$configPath = Join-Path $scriptDir "01-后端部署配置.json"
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
$serverSource = Join-Path $projectRoot "05-server"
$webSource = Join-Path $projectRoot "02-web/upload"
$h5Source = Join-Path $projectRoot "02-web/h5"
$localScript = Join-Path $scriptDir "02-server-deploy.sh"
if (-not (Test-Path -LiteralPath $serverSource)) { Fail "找不到后端源码：$serverSource" }
if (-not (Test-Path -LiteralPath $webSource)) { Fail "找不到电脑上传页：$webSource" }
if (-not (Test-Path -LiteralPath $h5Source)) { Fail "找不到网页版：$h5Source" }
if (-not (Test-Path -LiteralPath $localScript)) { Fail "找不到服务器端脚本：$localScript" }

$hostName = [string]$sshCfg.host
$user = if ($sshCfg.user) { [string]$sshCfg.user } else { "root" }
$port = if ($sshCfg.port) { [int]$sshCfg.port } else { 22 }
$keyFile = [string]$sshCfg.keyFile
$target = "$user@$hostName"
$remoteBase = [string]$cfg.remoteBase
$remoteScript = [string]$cfg.remoteScript
$inbox = [string]$cfg.paths.inbox
$backup = [string]$cfg.paths.backup
$done = [string]$cfg.paths.done
$mediaRoot = [string]$cfg.mediaRoot
$publicBaseUrl = [string]$cfg.publicBaseUrl
$webUploadUrl = [string]$cfg.webUploadUrl
$app = $cfg.app

if (-not $remoteScript.Contains("/")) { Fail "remoteScript 必须是服务器绝对路径：$remoteScript" }
$remoteDir = $remoteScript.Substring(0, $remoteScript.LastIndexOf("/"))

$ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$scp = (Get-Command scp -ErrorAction SilentlyContinue).Source
$tar = Join-Path $env:SystemRoot ("System32" + [IO.Path]::DirectorySeparatorChar + "tar.exe")
if (-not $PackOnly -and (-not $ssh -or -not $scp)) { Fail "未找到 OpenSSH 的 ssh/scp" }
if (-not (Test-Path -LiteralPath $tar)) { Fail "未找到 Windows tar：$tar" }

$sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
$scpArgs = @("-P", "$port", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
if (-not $PackOnly -and $keyFile) {
  $keyPath = Resolve-WechatEduSshKeyPath -Config $sshCfg -ConfigDir $sshConfigDir
  if (-not (Test-Path -LiteralPath $keyPath)) { Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $sshConfigPath)) }
  $keyFile = $keyPath
  $sshArgs += @("-i", $keyPath)
  $scpArgs += @("-i", $keyPath)
}

$db = $sshCfg.database
$dbPassword = [string]$db.password
if ($db.passwordEnv) {
  $envValue = [Environment]::GetEnvironmentVariable([string]$db.passwordEnv)
  if ($envValue) { $dbPassword = $envValue }
}
if (-not $dbPassword -and -not $DryRun -and -not $PackOnly) {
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
    Fail "SSH 认证失败。请先运行 02-SQL发版工具\00-SSH密钥配置.bat，确认 keyFile 已加入服务器 authorized_keys。当前 keyFile：$keyFile"
  }
  if ($LASTEXITCODE -ne 0) { Fail "远程命令失败（退出码 $LASTEXITCODE）" }
}
function Send-File([string]$src, [string]$dst) {
  if ($DryRun) { Write-Host "      [DRY] scp $src -> $dst" -ForegroundColor DarkYellow; return }
  & $scp @scpArgs $src $dst
  if ($LASTEXITCODE -eq 255) { Fail "SCP 认证失败。请检查 SSH 私钥：$keyFile" }
  if ($LASTEXITCODE -ne 0) { Fail "上传失败：$src" }
}

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · 后端上传部署" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray
Info "本地项目：$projectRoot"
Info "服务器：$target"
Info "服务器目录：$remoteBase"
Info "媒体目录：$mediaRoot"
Info "PM2 应用：$($app.name) : $($app.port)"

if (-not $Status) {
  Write-Host ""
  Write-Host "[1/5] 打包后端代码（含电脑上传页 + 网页版）" -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $archive = Join-Path $outputDir ("wechat-edu-backend-$stamp.tar.gz")
  # 服务器端沿用旧目录名（03-server / 04-web-upload / 06-web-h5），本地新结构通过临时目录映射打包
  $stage = Join-Path $env:TEMP ("wechat-edu-backend-pack-$stamp-$PID")
  $stageServer = Join-Path $stage "03-server"
  $stageWeb = Join-Path $stage "04-web-upload"
  $stageH5 = Join-Path $stage "06-web-h5"
  New-Item -ItemType Directory -Force -Path $stageServer, $stageWeb, $stageH5 | Out-Null
  try {
    foreach ($item in @("src", "scripts", "package.json", "package-lock.json", "ecosystem.config.js", ".env.example", "README.md")) {
      $srcPath = Join-Path $serverSource $item
      if (-not (Test-Path -LiteralPath $srcPath)) { Fail "后端源码缺少：$item" }
      Copy-Item -LiteralPath $srcPath -Destination (Join-Path $stageServer $item) -Recurse -Force
    }
    Copy-Item -Path (Join-Path $webSource "*") -Destination $stageWeb -Recurse -Force
    Copy-Item -Path (Join-Path $h5Source "*") -Destination $stageH5 -Recurse -Force
    & $tar -czf $archive -C $stage "03-server" "04-web-upload" "06-web-h5"
    if ($LASTEXITCODE -ne 0) { Fail "tar 打包失败（退出码 $LASTEXITCODE）" }
  } finally {
    Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
  }
  $entries = @(& $tar -tzf $archive)
  if (-not ($entries -contains "03-server/src/server.js")) { Fail "包内缺少 03-server/src/server.js" }
  if (-not ($entries -contains "04-web-upload/index.html")) { Fail "包内缺少 04-web-upload/index.html" }
  if (-not ($entries -contains "06-web-h5/index.html")) { Fail "包内缺少 06-web-h5/index.html" }
  if ($entries -match "(^|/)node_modules/") { Fail "包内不应包含 node_modules" }
  if ($entries -match "(^|/)\.env$") { Fail "包内不应包含 .env" }
  Ok ("已生成 {0}（{1:N1} KB）" -f $archive, ((Get-Item -LiteralPath $archive).Length / 1KB))
  if ($PackOnly) {
    Write-Host ""
    Write-Host "==================================================" -ForegroundColor Green
    Write-Host "  仅打包完成（未上传）" -ForegroundColor Green
    Write-Host "  代码包：$archive" -ForegroundColor Green
    Write-Host "==================================================" -ForegroundColor Green
    exit 0
  }
} else {
  $archive = $null
  Write-Host ""
  Write-Host "[状态] 只查询，不打包" -ForegroundColor Cyan
}

Write-Host "[2/5] 创建服务器目录" -ForegroundColor Cyan
Invoke-Remote "mkdir -p $(ShellQuote $inbox) $(ShellQuote $backup) $(ShellQuote $done) $(ShellQuote $remoteDir) $(ShellQuote $mediaRoot)"

Write-Host "[3/5] 上传服务器端脚本" -ForegroundColor Cyan
Send-File $localScript "${target}:$remoteScript"
Ok "02-server-deploy.sh"

if ($Status) {
  Write-Host "[4/5] 查询服务器状态" -ForegroundColor Cyan
  $envText = "APP_NAME=$(ShellQuote ([string]$app.name)) PORT=$(ShellQuote ([string]$app.port)) REMOTE_BASE=$(ShellQuote $remoteBase) INBOX=$(ShellQuote $inbox) BACKUP=$(ShellQuote $backup) DONE=$(ShellQuote $done) MEDIA_ROOT=$(ShellQuote $mediaRoot)"
  $remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) --status"
  Invoke-Remote $remoteCmd
  Write-Host ""
  Write-Host "==================================================" -ForegroundColor Green
  Write-Host "  状态查询完成" -ForegroundColor Green
  Write-Host "==================================================" -ForegroundColor Green
  exit 0
}

Write-Host "[4/5] 上传后端包" -ForegroundColor Cyan
$archiveName = [IO.Path]::GetFileName($archive)
Send-File $archive "${target}:$inbox/"
Ok "已上传到 $inbox/$archiveName"

Write-Host "[5/5] 安装依赖并重启后端" -ForegroundColor Cyan
$envParts = @(
  "APP_NAME=$(ShellQuote ([string]$app.name))",
  "PORT=$(ShellQuote ([string]$app.port))",
  "NODE_ENV=$(ShellQuote ([string]$app.nodeEnv))",
  "AUTH_MODE=$(ShellQuote ([string]$app.authMode))",
  "TEACHER_INVITE_CODE=$(ShellQuote ([string]$app.teacherInviteCode))",
  "AUTO_APPROVE_TEACHER=$(ShellQuote $(if ($app.autoApproveTeacher) { 'true' } else { 'false' }))",
  "MOCK_PAY=$(ShellQuote $(if ($app.mockPay) { 'true' } else { 'false' }))",
  "REMOTE_BASE=$(ShellQuote $remoteBase)",
  "INBOX=$(ShellQuote $inbox)",
  "BACKUP=$(ShellQuote $backup)",
  "DONE=$(ShellQuote $done)",
  "MEDIA_ROOT=$(ShellQuote $mediaRoot)",
  "PUBLIC_BASE_URL=$(ShellQuote $publicBaseUrl)",
  "WEB_UPLOAD_URL=$(ShellQuote $webUploadUrl)",
  "DB_HOST=$(ShellQuote ([string]$db.host))",
  "DB_PORT=$(ShellQuote ([string]$db.port))",
  "DB_USER=$(ShellQuote ([string]$db.user))",
  "DB_PASSWORD=$(ShellQuote $dbPassword)",
  "DB_NAME=$(ShellQuote ([string]$db.name))",
  "KEEP_BACKUPS=$(ShellQuote ([string]$cfg.options.keepBackups))"
)
$envText = $envParts -join " "
$remoteArchive = "$inbox/$archiveName"
$remoteCmd = "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) $(ShellQuote $remoteArchive)"
Invoke-Remote $remoteCmd

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  后端部署完成" -ForegroundColor Green
Write-Host "  健康检查：$publicBaseUrl/api/health" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
exit 0
