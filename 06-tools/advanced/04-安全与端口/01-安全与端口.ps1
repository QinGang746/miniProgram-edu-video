param(
  [string]$Action = "",
  [string]$WxAppId = "",
  [string]$WxSecret = "",
  [string]$AdminOpenids = "",
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Info([string]$s) { Write-Host "      $s" -ForegroundColor Gray }
function Ok([string]$s) { Write-Host "      [OK] $s" -ForegroundColor Green }
function Warn([string]$s) { Write-Host "      [WARN] $s" -ForegroundColor Yellow }
function Fail([string]$s) { Write-Host ""; Write-Host "[ERROR] $s" -ForegroundColor Red; exit 1 }

$scriptDir = $PSScriptRoot
. (Join-Path $scriptDir "..\02-SQL发版工具\ssh-config.ps1")
$configPath = Join-Path $scriptDir "01-安全配置.json"
if (-not (Test-Path -LiteralPath $configPath)) { Fail "找不到配置：$configPath" }
$cfg = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json

function Resolve-From([string]$baseDir, [string]$p) {
  if ([string]::IsNullOrWhiteSpace($p)) { return $baseDir }
  if ([IO.Path]::IsPathRooted($p)) { return [IO.Path]::GetFullPath($p) }
  return [IO.Path]::GetFullPath((Join-Path $baseDir $p))
}
function ShellQuote([string]$s) { return "'" + ($s -replace "'", "'\''") + "'" }

$sshConfigPath = Resolve-From $scriptDir $cfg.sshConfig
if (-not (Test-Path -LiteralPath $sshConfigPath)) { Fail "找不到 SSH 配置：$sshConfigPath" }
$sshCfg = Get-WechatEduSshConfig -ConfigPath $sshConfigPath
$sshConfigDir = Split-Path -Parent $sshConfigPath

$hostName = [string]$sshCfg.host
$user = if ($sshCfg.user) { [string]$sshCfg.user } else { "root" }
$port = if ($sshCfg.port) { [int]$sshCfg.port } else { 22 }
$keyFile = [string]$sshCfg.keyFile
$target = "$user@$hostName"
$remoteServerDir = [string]$cfg.serverDir
$remoteScript = [string]$cfg.remoteScript
$appName = [string]$cfg.appName
$appPort = [string]$cfg.port
$healthRetries = if ($cfg.options.healthRetries) { [string]$cfg.options.healthRetries } else { "8" }
$localScript = Join-Path $scriptDir "02-server-security.sh"
if (-not (Test-Path -LiteralPath $localScript)) { Fail "找不到服务器端脚本：$localScript" }
$remoteDir = $remoteScript.Substring(0, $remoteScript.LastIndexOf("/"))

$ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$scp = (Get-Command scp -ErrorAction SilentlyContinue).Source
if (-not $ssh -or -not $scp) { Fail "未找到 OpenSSH 的 ssh/scp" }

$sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
$scpArgs = @("-P", "$port", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
if ($keyFile) {
  $keyPath = Resolve-WechatEduSshKeyPath -Config $sshCfg -ConfigDir $sshConfigDir
  if (-not (Test-Path -LiteralPath $keyPath)) { Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $sshConfigPath)) }
  $sshArgs += @("-i", $keyPath)
  $scpArgs += @("-i", $keyPath)
}

function Invoke-Remote([string]$command) {
  if ($DryRun) {
    $display = $command -replace "WX_APP_SECRET='[^']*'", "WX_APP_SECRET='***'"
    Write-Host "      [DRY] ssh $target $display" -ForegroundColor DarkYellow
    return
  }
  & $ssh @sshArgs $target $command
  if ($LASTEXITCODE -eq 255) { Fail "SSH 认证失败，请检查 keyFile：$keyFile" }
  if ($LASTEXITCODE -ne 0) { Fail "远程命令失败（退出码 $LASTEXITCODE）" }
}
function Send-File([string]$src, [string]$dst) {
  if ($DryRun) { Write-Host "      [DRY] scp $src -> $dst" -ForegroundColor DarkYellow; return }
  & $scp @scpArgs $src $dst
  if ($LASTEXITCODE -ne 0) { Fail "上传失败：$src" }
}

function Invoke-Action([string]$name) {
  if ($name -eq "set-wx" -or $name -eq "set-wx-only") {
    $localWxFile = Join-Path $scriptDir "微信参数.local.json"
    $hasLocalWx = Test-Path -LiteralPath $localWxFile
    if ($hasLocalWx) {
      try {
        $wx = Get-Content -LiteralPath $localWxFile -Raw -Encoding UTF8 | ConvertFrom-Json
        if (-not $WxAppId -and $wx.wxAppId) { $script:WxAppId = [string]$wx.wxAppId }
        if (-not $WxSecret -and $wx.wxAppSecret) { $script:WxSecret = [string]$wx.wxAppSecret }
        if (-not $AdminOpenids -and $wx.adminOpenids) { $script:AdminOpenids = [string]$wx.adminOpenids }
        Info "已读取本地微信参数：$localWxFile"
      } catch {
        Warn "微信参数.local.json 解析失败：$($_.Exception.Message)"
      }
    }
    if (-not $WxAppId) { $script:WxAppId = (Read-Host "WX_APPID").Trim() }
    if (-not $WxSecret) {
      $secure = Read-Host "WX_APP_SECRET（不回显）" -AsSecureString
      $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
      try { $script:WxSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
      finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    }
    if (-not $AdminOpenids -and -not $hasLocalWx) {
      $script:AdminOpenids = (Read-Host "ADMIN_OPENIDS（逗号分隔，可留空）").Trim()
    }
    if (-not $WxAppId -or -not $WxSecret) { Fail "WX_APPID 和 WX_APP_SECRET 不能为空" }
  }

  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkGray
  Write-Host "  微课学堂 · 安全模式 / 测试端口" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkGray
  Info "服务器：$target"
  Info ".env：$remoteServerDir/.env"
  Info "PM2：$appName  端口：$appPort"

  Write-Host "[1/2] 上传控制脚本" -ForegroundColor Cyan
  Invoke-Remote "mkdir -p $(ShellQuote $remoteDir)"
  Send-File $localScript "${target}:$remoteScript"
  Ok "02-server-security.sh"

  Write-Host "[2/2] 执行：$name" -ForegroundColor Cyan
  $envParts = @(
    "SERVER_DIR=$(ShellQuote $remoteServerDir)",
    "APP_NAME=$(ShellQuote $appName)",
    "PORT=$(ShellQuote $appPort)",
    "HEALTH_RETRIES=$(ShellQuote $healthRetries)"
  )
  if ($name -eq "set-wx" -or $name -eq "set-wx-only") {
    $envParts += "WX_APPID=$(ShellQuote $WxAppId)"
    $envParts += "WX_APP_SECRET=$(ShellQuote $WxSecret)"
    $envParts += "ADMIN_OPENIDS=$(ShellQuote $AdminOpenids)"
  }
  $envText = $envParts -join " "
  Invoke-Remote "chmod +x $(ShellQuote $remoteScript) && env $envText bash $(ShellQuote $remoteScript) $name" | Out-Host
  return 0
}

if ($Action) {
  exit (Invoke-Action $Action)
}

while ($true) {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  微课学堂 · 安全模式 / 测试端口" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  1. 查看当前状态"
  Write-Host "  2. 开启 3100 测试端口（启动后端）"
  Write-Host "  3. 关闭 3100 测试端口（停止后端）"
  Write-Host "  4. 切换测试认证（mock + 自动审核 + 模拟支付）"
  Write-Host "  5. 切换安全认证（wx + 关闭自动审核/模拟支付）"
  Write-Host "  6. 配置微信 AppID / AppSecret / 管理员"
  Write-Host "  7. 只写入微信参数（暂不切 wx）"
  Write-Host "  0. 返回"
  Write-Host "------------------------------------------------------------" -ForegroundColor DarkGray
  $choice = (Read-Host "请输入序号").Trim()
  switch ($choice) {
    "1" { [void](Invoke-Action "status") }
    "2" { [void](Invoke-Action "port-on") }
    "3" { [void](Invoke-Action "port-off") }
    "4" { [void](Invoke-Action "test-mode") }
    "5" { [void](Invoke-Action "secure-mode") }
    "6" { [void](Invoke-Action "set-wx") }
    "7" { [void](Invoke-Action "set-wx-only") }
    "0" { exit 0 }
    default { Write-Host "请输入 0-7" -ForegroundColor Yellow; continue }
  }
  Write-Host ""
  Write-Host "按 Enter 返回..." -ForegroundColor Gray
  [void](Read-Host)
}
