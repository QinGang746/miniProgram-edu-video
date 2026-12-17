param(
  [string]$ConfigPath = "",
  [string]$KeyPath = "",
  [string]$BootstrapKeyFile = "",
  [switch]$TestOnly
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Info([string]$s) { Write-Host "      $s" -ForegroundColor Gray }
function Ok([string]$s) { Write-Host "      [OK] $s" -ForegroundColor Green }
function Warn([string]$s) { Write-Host "      [WARN] $s" -ForegroundColor Yellow }
function Fail([string]$s) { Write-Host ""; Write-Host "[ERROR] $s" -ForegroundColor Red; exit 1 }

$scriptDir = $PSScriptRoot
$configDir = Join-Path $scriptDir "config"
$coreDir = Join-Path $scriptDir "core"
. (Join-Path $coreDir "deploy-config.ps1")
if (-not $ConfigPath) { $ConfigPath = Join-Path $configDir "部署配置.json" }
if (-not (Test-Path -LiteralPath $ConfigPath)) { Fail "找不到部署配置：$ConfigPath" }
$cfg = Get-WechatEduDeployConfig -ConfigPath $ConfigPath
$configDir = Split-Path -Parent $ConfigPath

function Resolve-KeyPath([string]$p) {
  if ([string]::IsNullOrWhiteSpace($p)) { return "" }
  return (Resolve-WechatEduSshKeyPath -Config ([pscustomobject]@{ keyFile = $p }) -ConfigDir $configDir)
}

function Set-LocalKeyFile([string]$keyFile) {
  $localPath = Get-WechatEduLocalConfigPath $ConfigPath
  $obj = $null
  if (Test-Path -LiteralPath $localPath) {
    $obj = Get-Content -LiteralPath $localPath -Raw -Encoding UTF8 | ConvertFrom-Json
  }
  if ($null -eq $obj) { $obj = [pscustomobject]@{} }
  if (-not $obj.PSObject.Properties["server"]) {
    $obj | Add-Member -NotePropertyName "server" -NotePropertyValue ([pscustomobject]@{})
  }
  if ($obj.server.PSObject.Properties["keyFile"]) { $obj.server.keyFile = $keyFile }
  else { $obj.server | Add-Member -NotePropertyName "keyFile" -NotePropertyValue $keyFile }
  $json = $obj | ConvertTo-Json -Depth 10
  [IO.File]::WriteAllText($localPath, $json, (New-Object Text.UTF8Encoding $false))
  return $localPath
}

if (-not $KeyPath) {
  if ($cfg.server.keyFile) { $KeyPath = Resolve-KeyPath ([string]$cfg.server.keyFile) }
  else { $KeyPath = Join-Path $env:USERPROFILE ".ssh\wechat_edu_deploy" }
} else {
  $KeyPath = Resolve-KeyPath $KeyPath
}
$PubPath = "$KeyPath.pub"

$hostName = [string]$cfg.server.host
$user = if ($cfg.server.user) { [string]$cfg.server.user } else { "root" }
$port = if ($cfg.server.port) { [int]$cfg.server.port } else { 22 }
$target = "$user@$hostName"

$ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$sshKeygen = (Get-Command ssh-keygen -ErrorAction SilentlyContinue).Source
if (-not $ssh) { Fail "未找到 ssh，请安装 Windows OpenSSH Client" }
$script:copied = $false

function Write-PublicKeyDoc {
  param([string]$Pub, [string]$Fingerprint, [string]$Target, [string]$Priv)
  $docPath = Join-Path $scriptDir "SSH公钥-复制到服务器.txt"
  $doc = @"
微课学堂 SSH 部署公钥
============================================================
服务器：$Target
私钥：$Priv
公钥：$Priv.pub
指纹：$Fingerprint
生成时间：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
配置文件：$ConfigPath
============================================================

公钥（复制下面整行）：

$Pub

============================================================
在服务器控制台/VNC 中执行（整段复制）：

mkdir -p "`$HOME/.ssh"
chmod 700 "`$HOME/.ssh"
echo '$Pub' >> "`$HOME/.ssh/authorized_keys"
chmod 600 "`$HOME/.ssh/authorized_keys"

============================================================
本地验证：

ssh -i "$Priv" $Target "echo SSH_OK"

看到 SSH_OK 后运行：
06-tools\一键部署.bat
"@
  [IO.File]::WriteAllText($docPath, $doc, (New-Object Text.UTF8Encoding $true))
  Ok "公钥文档：$docPath"
}

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · SSH 部署密钥配置" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray
Info "服务器：$target"
Info "配置文件：$ConfigPath"
Info "私钥：$KeyPath"
Info "公钥：$PubPath"

if (-not $TestOnly) {
  Write-Host ""
  Write-Host "[1/4] 生成或检查密钥" -ForegroundColor Cyan
  if (-not (Test-Path -LiteralPath $KeyPath)) {
    if (-not $sshKeygen) { Fail "未找到 ssh-keygen" }
    $keyDir = Split-Path -Parent $KeyPath
    New-Item -ItemType Directory -Force -Path $keyDir | Out-Null
    & $sshKeygen -t rsa -b 4096 -N "" -C "wechat-edu-deploy" -f $KeyPath
    if ($LASTEXITCODE -ne 0) { Fail "ssh-keygen 失败（退出码 $LASTEXITCODE）" }
    Ok "已生成新密钥"
  } else {
    Ok "私钥已存在"
  }
  if (-not (Test-Path -LiteralPath $PubPath)) {
    if (-not $sshKeygen) { Fail "缺少公钥文件：$PubPath（且未找到 ssh-keygen 无法推导）" }
    $derived = & $sshKeygen -y -f $KeyPath 2>&1
    if ($LASTEXITCODE -ne 0) { Fail "缺少公钥文件且无法从私钥推导：$PubPath" }
    $pubText = (($derived | Where-Object { $_ -match '^(ssh-|ecdsa-|sk-)' } | Select-Object -Last 1) -as [string])
    if (-not $pubText) { $pubText = (($derived | Select-Object -Last 1) -as [string]) }
    $pubText = $pubText.Trim()
    if (-not $pubText) { Fail "无法从私钥推导公钥：$KeyPath" }
    [IO.File]::WriteAllText($PubPath, $pubText + " wechat-edu-deploy" + [Environment]::NewLine, (New-Object Text.UTF8Encoding $false))
    Ok "已从私钥推导生成公钥文件：$PubPath"
  }
  $pub = (Get-Content -LiteralPath $PubPath -Raw).Trim()
  $fingerprint = (& $sshKeygen -lf $PubPath) -join ' '
  Ok "公钥指纹：$fingerprint"
  Write-PublicKeyDoc -Pub $pub -Fingerprint $fingerprint -Target $target -Priv $KeyPath

  Write-Host "[2/4] 检查本机配置" -ForegroundColor Cyan
  $configuredKey = if ($cfg.server.keyFile) { Resolve-WechatEduSshKeyPath -Config $cfg -ConfigDir $configDir } else { "" }
  if ($env:WECHAT_EDU_SSH_KEY) {
    Ok "已由环境变量 WECHAT_EDU_SSH_KEY 指定私钥（$($env:WECHAT_EDU_SSH_KEY)）"
  } elseif ($configuredKey -and ($configuredKey -eq $KeyPath)) {
    Ok "当前配置已指向该私钥：$KeyPath"
  } else {
    $localPath = Set-LocalKeyFile -KeyFile $KeyPath
    Ok "keyFile 已写入本机覆盖配置（不修改主配置、已 gitignore）：$localPath"
  }

  Write-Host "[3/4] 复制公钥到剪贴板" -ForegroundColor Cyan
  try {
    Set-Clipboard -Value $pub
    $script:copied = $true
    Ok "公钥已复制，可直接粘贴到服务器命令中"
  } catch {
    Warn "复制失败，请手动打开：$PubPath"
  }

  if ($BootstrapKeyFile) {
    Write-Host "[4/4] 用已有可用密钥自动安装公钥" -ForegroundColor Cyan
    $boot = Resolve-KeyPath $BootstrapKeyFile
    if (-not (Test-Path -LiteralPath $boot)) { Fail "已有密钥不存在：$boot" }
    $bootArgs = @("-p", "$port", "-i", $boot, "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
    $remoteCmd = "mkdir -p `$HOME/.ssh && chmod 700 `$HOME/.ssh && touch `$HOME/.ssh/authorized_keys && chmod 600 `$HOME/.ssh/authorized_keys && (grep -qF '$pub' `$HOME/.ssh/authorized_keys || echo '$pub' >> `$HOME/.ssh/authorized_keys)"
    & $ssh @bootArgs $target $remoteCmd
    if ($LASTEXITCODE -ne 0) { Fail "用已有密钥安装失败（退出码 $LASTEXITCODE）" }
    Ok "已通过已有密钥追加公钥"
  } else {
    Write-Host "[4/4] 跳过自动安装" -ForegroundColor Cyan
    Info "没有提供 -BootstrapKeyFile；需要在服务器控制台手动追加一次公钥"
  }
} else {
  $pub = if (Test-Path -LiteralPath $PubPath) { (Get-Content -LiteralPath $PubPath -Raw).Trim() } else { "" }
  if ($pub) {
    try { Set-Clipboard -Value $pub; $script:copied = $true } catch {}
  }
  Write-Host "[测试] 只验证 SSH，不生成、不修改配置" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "验证 SSH 公钥登录 ..." -ForegroundColor Cyan
if (-not (Test-Path -LiteralPath $KeyPath)) { Fail "私钥不存在：$KeyPath" }
$testArgs = @("-p", "$port", "-i", $KeyPath, "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
& $ssh @testArgs $target "echo SSH_OK"
$code = $LASTEXITCODE

if ($code -eq 0) {
  Write-Host ""
  Write-Host "==================================================" -ForegroundColor Green
  Write-Host "  SSH 公钥登录成功，可以运行 一键部署.bat" -ForegroundColor Green
  Write-Host "==================================================" -ForegroundColor Green
  exit 0
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor Yellow
Write-Host "  服务器还没有认可这把公钥" -ForegroundColor Yellow
Write-Host "==================================================" -ForegroundColor Yellow
Write-Host "请在云控制台/VNC 或已有 SSH 会话中执行：" -ForegroundColor White
Write-Host ""
Write-Host "  mkdir -p `$HOME/.ssh" -ForegroundColor Cyan
Write-Host "  chmod 700 `$HOME/.ssh" -ForegroundColor Cyan
$pubLine = if ($pub) { $pub } else { '<公钥>' }
Write-Host "  echo '$pubLine' >> `$HOME/.ssh/authorized_keys" -ForegroundColor Cyan
Write-Host "  chmod 600 `$HOME/.ssh/authorized_keys" -ForegroundColor Cyan
Write-Host ""
Write-Host "公钥位置：" -ForegroundColor White
Write-Host "  $PubPath" -ForegroundColor Cyan
if ($script:copied) { Write-Host "（公钥已复制到剪贴板）" -ForegroundColor Gray }
Write-Host ""
Write-Host "已有其他可用私钥时，可自动安装：" -ForegroundColor White
Write-Host "  SSH密钥配置.bat -BootstrapKeyFile `"C:\path\to\working_key`"" -ForegroundColor Cyan
Write-Host ""
Write-Host "安装后只测试：" -ForegroundColor White
Write-Host "  SSH密钥配置.bat -TestOnly" -ForegroundColor Cyan
exit 1
