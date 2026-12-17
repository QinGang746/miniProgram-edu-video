param(
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Info([string]$s) { Write-Host "      $s" -ForegroundColor Gray }
function Ok([string]$s) { Write-Host "      [OK] $s" -ForegroundColor Green }
function Fail([string]$s) { Write-Host ""; Write-Host "[ERROR] $s" -ForegroundColor Red; exit 1 }

$scriptDir = $PSScriptRoot
. (Join-Path $scriptDir "..\02-SQL发版工具\ssh-config.ps1")
$projectRoot = [IO.Path]::GetFullPath((Join-Path $scriptDir "..\..\.."))
$webDir = Join-Path $projectRoot "02-web/h5"
$sshConfigPath = [IO.Path]::GetFullPath((Join-Path $scriptDir "..\02-SQL发版工具\02-服务器升级配置.json"))
if (-not (Test-Path -LiteralPath $webDir)) { Fail "找不到网页版目录：$webDir" }
if (-not (Test-Path -LiteralPath $sshConfigPath)) { Fail "找不到 SSH 配置：$sshConfigPath" }
$sshCfg = Get-WechatEduSshConfig -ConfigPath $sshConfigPath
$sshConfigDir = Split-Path -Parent $sshConfigPath

$hostName = [string]$sshCfg.host
$user = if ($sshCfg.user) { [string]$sshCfg.user } else { "root" }
$port = if ($sshCfg.port) { [int]$sshCfg.port } else { 22 }
$keyFile = [string]$sshCfg.keyFile
$target = "$user@$hostName"
$remoteDir = "/usr/qgTest_miniProgram/weChat-edu-video/06-web-h5"

$ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$scp = (Get-Command scp -ErrorAction SilentlyContinue).Source
if (-not $ssh -or -not $scp) { Fail "未找到 OpenSSH 的 ssh/scp" }
$sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new", "-o", "LogLevel=ERROR")
$scpArgs = @("-P", "$port", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new", "-o", "LogLevel=ERROR")
if ($keyFile) {
  $keyPath = Resolve-WechatEduSshKeyPath -Config $sshCfg -ConfigDir $sshConfigDir
  if (-not (Test-Path -LiteralPath $keyPath)) { Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $sshConfigPath)) }
  $sshArgs += @("-i", $keyPath)
  $scpArgs += @("-i", $keyPath)
}

$files = @("index.html", "app.js", "style.css", "README.md")
foreach ($f in $files) {
  if (-not (Test-Path -LiteralPath (Join-Path $webDir $f))) { Fail "缺少文件：02-web/h5/$f" }
}

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · 网页版 H5 部署" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray
Info "本地目录：$webDir"
Info "服务器：$target"
Info "远程目录：$remoteDir"
Info "文件：$($files -join ', ')"

if ($DryRun) {
  Write-Host ""
  Write-Host "[DRY] ssh $target mkdir -p '$remoteDir'" -ForegroundColor DarkYellow
  foreach ($f in $files) {
    Write-Host "[DRY] scp $f -> ${target}:$remoteDir/" -ForegroundColor DarkYellow
  }
  exit 0
}

Write-Host "[1/4] 创建服务器目录" -ForegroundColor Cyan
& $ssh @sshArgs $target "mkdir -p '$remoteDir'"
if ($LASTEXITCODE -ne 0) { Fail "SSH 连接失败（退出码 $LASTEXITCODE）" }
Ok "目录就绪"

Write-Host "[2/4] 上传网页文件" -ForegroundColor Cyan
foreach ($f in $files) {
  & $scp @scpArgs (Join-Path $webDir $f) "${target}:$remoteDir/$f"
  if ($LASTEXITCODE -ne 0) { Fail "上传失败：$f" }
  Ok $f
}

Write-Host "[3/4] 校验文件" -ForegroundColor Cyan
foreach ($f in $files) {
  $localHash = (Get-FileHash -LiteralPath (Join-Path $webDir $f) -Algorithm MD5).Hash.ToLower()
  $remoteOutput = & $ssh @sshArgs $target "md5sum '$remoteDir/$f'"
  $remoteText = ($remoteOutput | Out-String).Trim()
  $remoteHash = ($remoteText -split '\s+')[0]
  if ($LASTEXITCODE -ne 0 -or -not $remoteHash) { Fail "无法校验远程文件：$f（$remoteText）" }
  if ($remoteHash.ToLower() -ne $localHash) { Fail "文件校验不一致：$f 本地=$localHash 远程=$remoteHash" }
  Ok "$f 一致"
}

Write-Host "[4/4] 检查网站" -ForegroundColor Cyan
$urls = @(
  "https://www.qg1601.top/",
  "https://www.qg1601.top/app.js",
  "https://www.qg1601.top/style.css",
  "https://www.qg1601.top/api/health"
)
foreach ($u in $urls) {
  try {
    $res = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 10
    Ok ("{0}  HTTP {1}" -f $u, $res.StatusCode)
  } catch {
    Fail "访问失败：$u $($_.Exception.Message)"
  }
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  网页版部署完成：https://www.qg1601.top/" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
exit 0
