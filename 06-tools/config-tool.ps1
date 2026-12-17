param(
  [string]$Action = "status"
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$toolsDir = $PSScriptRoot
$coreDir = Join-Path $toolsDir "core"
$configDir = Join-Path $toolsDir "config"
$configPath = Join-Path $configDir "部署配置.json"
$localPath = Join-Path $configDir "部署配置.local.json"
. (Join-Path $coreDir "deploy-config.ps1")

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

function Get-Cfg { return Get-WechatEduDeployConfig -ConfigPath $configPath }

function Show-ConfigSummary {
  Write-Title "当前生效部署配置"
  if (-not (Test-Path -LiteralPath $configPath)) { Fail "找不到部署配置：$configPath" }
  $cfg = Get-Cfg
  $keyRaw = [string]$cfg.server.keyFile
  $keyPath = Resolve-WechatEduSshKeyPath -Config $cfg -ConfigDir $configDir
  $keyExists = if ($keyPath) { Test-Path -LiteralPath $keyPath } else { $false }
  $dbPassword = Get-WechatEduDbPassword -Config $cfg

  Write-Host "  主配置：$configPath" -ForegroundColor White
  $localExists = Test-Path -LiteralPath $localPath
  $localState = if ($localExists) { '（已生效）' } else { '（不存在）' }
  Write-Host "  本机覆盖：$localPath$localState" -ForegroundColor White
  Write-Host ""
  Write-Host "  [服务器]" -ForegroundColor Cyan
  Info "SSH：$($cfg.server.user)@$($cfg.server.host):$($cfg.server.port)"
  Info "私钥配置：$keyRaw"
  Info "私钥解析：$keyPath $(if ($keyExists) { '（存在）' } else { '（不存在，请检查）' })"
  Info "远程项目目录：$($cfg.server.remoteBase)"
  Info "媒体目录：$($cfg.server.mediaRoot)"
  Write-Host "  [数据库]" -ForegroundColor Cyan
  Info "连接：$($cfg.database.user)@$($cfg.database.host):$($cfg.database.port)/$($cfg.database.name)"
  Info "密码：$(if ($dbPassword) { '已配置（隐藏）' } else { '未配置（部署时会提示输入或使用环境变量）' })"
  Write-Host "  [域名]" -ForegroundColor Cyan
  Info "站点：$($cfg.domain.publicBaseUrl)"
  Info "上传页：$($cfg.domain.webUploadUrl)"
  Info "后台：$($cfg.domain.adminUrl)"
  Info "健康检查：$($cfg.domain.healthUrl)"
  Write-Host "  [服务]" -ForegroundColor Cyan
  Info "后端：$($cfg.backend.name) : $($cfg.backend.port)  环境=$($cfg.backend.nodeEnv)  认证模式=$($cfg.backend.authMode)"
  Info "后台：$($cfg.admin.name) : $($cfg.admin.port)  随代码部署=$($cfg.admin.includeInCodeDeploy)  npm源=$($cfg.admin.npmRegistry)"
  Write-Host "  [本机覆盖/环境变量]" -ForegroundColor Cyan
  if ($localExists) { Info "已加载 $localPath" }
  foreach ($n in @("WECHAT_EDU_SSH_HOST", "WECHAT_EDU_SSH_USER", "WECHAT_EDU_SSH_PORT", "WECHAT_EDU_SSH_KEY", "WECHAT_EDU_DB_PASSWORD")) {
    $v = [Environment]::GetEnvironmentVariable($n)
    if (-not [string]::IsNullOrWhiteSpace($v)) {
      if ($n -eq "WECHAT_EDU_DB_PASSWORD") { Info "环境变量 $n 已设置（隐藏）" }
      else { Info "环境变量 $n=$v（覆盖配置）" }
    }
  }
}

function Test-SshConnection {
  Write-Title "测试 SSH 连接"
  $cfg = Get-Cfg
  $keyPath = Resolve-WechatEduSshKeyPath -Config $cfg -ConfigDir $configDir
  $keyRaw = [string]$cfg.server.keyFile
  if ($keyRaw -and (-not $keyPath -or -not (Test-Path -LiteralPath $keyPath))) {
    Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $configPath))
  }
  $ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
  if (-not $ssh) { Fail "未找到 OpenSSH ssh 客户端" }
  $user = if ($cfg.server.user) { [string]$cfg.server.user } else { "root" }
  $port = if ($cfg.server.port) { [int]$cfg.server.port } else { 22 }
  $target = "$user@$($cfg.server.host)"
  $sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "StrictHostKeyChecking=accept-new")
  if ($keyPath) { $sshArgs += @("-i", $keyPath) }
  Info "执行：ssh $($sshArgs -join ' ') $target echo SSH_OK"
  $out = & $ssh @sshArgs $target "echo SSH_OK" 2>&1
  $code = $LASTEXITCODE
  $out | ForEach-Object { Write-Host "      $_" -ForegroundColor Gray }
  if ($code -eq 0 -and (($out -join "`n") -match "SSH_OK")) {
    Ok "SSH 登录成功：$target"
    return 0
  }
  Write-Host "[ERROR] SSH 连接失败（退出码 $code）：$target" -ForegroundColor Red
  Info "请检查 config\部署配置.json 的 server.host/user/port/keyFile，或 config\部署配置.local.json"
  return 1
}

function Test-RemoteEnvironment {
  Write-Title "检查远程服务器环境"
  $cfg = Get-Cfg
  $keyPath = Resolve-WechatEduSshKeyPath -Config $cfg -ConfigDir $configDir
  $keyRaw = [string]$cfg.server.keyFile
  if ($keyRaw -and (-not $keyPath -or -not (Test-Path -LiteralPath $keyPath))) {
    Fail ("私钥不存在：$keyPath" + [Environment]::NewLine + (Get-WechatEduSshKeyHint -ConfigPath $configPath))
  }
  $ssh = (Get-Command ssh -ErrorAction SilentlyContinue).Source
  if (-not $ssh) { Fail "未找到 OpenSSH ssh 客户端" }
  $user = if ($cfg.server.user) { [string]$cfg.server.user } else { "root" }
  $port = if ($cfg.server.port) { [int]$cfg.server.port } else { 22 }
  $target = "$user@$($cfg.server.host)"
  $sshArgs = @("-p", "$port", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "StrictHostKeyChecking=accept-new")
  if ($keyPath) { $sshArgs += @("-i", $keyPath) }
  $remoteBase = [string]$cfg.server.remoteBase
  $cmd = "echo '== node/npm/pm2 =='; command -v node && node -v || echo NO_NODE; command -v npm && npm -v || echo NO_NPM; command -v pm2 && pm2 -v || echo NO_PM2; echo '== mysql/unzip/curl/nginx =='; command -v mysql || echo NO_MYSQL; command -v mysqldump || echo NO_MYSQLDUMP; command -v unzip || echo NO_UNZIP; command -v curl || echo NO_CURL; command -v nginx || echo NO_NGINX; echo '== memory/disk =='; free -m | head -2; df -h / | tail -1; echo '== remoteBase =='; if [ -d '$remoteBase' ]; then echo EXISTS; else echo NOT_EXISTS; fi; if [ -w '$(Split-Path -Parent $remoteBase)' ]; then echo PARENT_WRITABLE; else echo PARENT_NOT_WRITABLE; fi; echo '== pm2 apps =='; pm2 list 2>/dev/null | tail -8 || true"
  Info "服务器：$target"
  $out = & $ssh @sshArgs $target $cmd 2>&1
  $code = $LASTEXITCODE
  $out | ForEach-Object { Write-Host "      $_" -ForegroundColor Gray }
  if ($code -ne 0) { Warn "远程环境检查命令返回退出码 $code" }
  Ok "检查完成（新服务器至少需要：Node 20+、npm、pm2、MySQL 客户端；完整部署还需要 Nginx/HTTPS 配置）"
  return 0
}

function Test-JsonFile([string]$file) {
  try {
    Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json | Out-Null
    Ok "JSON 格式校验通过：$file"
  } catch {
    Warn "JSON 格式有误，请修正：$file`n      $($_.Exception.Message)"
  }
}

function Open-Editor([string]$file) {
  $notepad = Join-Path $env:SystemRoot "System32\notepad.exe"
  if (-not (Test-Path -LiteralPath $notepad)) { $notepad = "notepad.exe" }
  Start-Process -FilePath $notepad -ArgumentList "`"$file`"" -Wait
}

function Edit-MainConfig {
  if (-not (Test-Path -LiteralPath $configPath)) { Fail "找不到主配置：$configPath" }
  Info "打开主配置：$configPath"
  Info "换服务器请修改 server（host/user/port/keyFile/remoteBase/mediaRoot）、database、domain 等"
  Open-Editor $configPath
  Test-JsonFile $configPath
}

function Edit-LocalConfig {
  if (-not (Test-Path -LiteralPath $localPath)) {
    $tpl = "{`n  `"_说明`": `"本机覆盖配置，只写需要覆盖的字段，不提交到仓库`"`n}`n"
    [IO.File]::WriteAllText($localPath, $tpl, (New-Object Text.UTF8Encoding $false))
    Ok "已创建本机覆盖文件：$localPath"
  }
  Info "打开本机覆盖：$localPath"
  Info "可覆盖 server.keyFile、database.password 等字段，例如 { `"server`": { `"keyFile`": `"~/.ssh/你的私钥`" } }"
  Open-Editor $localPath
  Test-JsonFile $localPath
}

function Show-ConfigMenu {
  while ($true) {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  微课学堂 · 部署配置（换服务器改这里）" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "    1. 查看当前生效配置（摘要）"
    Write-Host "    2. 编辑主配置（config\部署配置.json）"
    Write-Host "    3. 编辑本机覆盖（config\部署配置.local.json：私钥/密码）"
    Write-Host "    4. 测试 SSH 连接（使用当前配置）"
    Write-Host "    5. 检查远程服务器环境（Node/npm/pm2/MySQL/unzip/磁盘）"
    Write-Host "    6. 显示配置文件路径"
    Write-Host "    0. 返回"
    Write-Host ""
    $inputVal = Read-Host "请选择"
    if ($null -eq $inputVal) { return }
    $choice = $inputVal.Trim()
    try {
      switch ($choice) {
        "1" { Show-ConfigSummary }
        "2" { Edit-MainConfig; continue }
        "3" { Edit-LocalConfig; continue }
        "4" { [void](Test-SshConnection); continue }
        "5" { [void](Test-RemoteEnvironment); continue }
        "6" {
          Write-Host "      主配置：$configPath" -ForegroundColor Gray
          Write-Host "      本机覆盖：$localPath" -ForegroundColor Gray
          continue
        }
        "0" { return }
        default { Warn "请输入 0-6"; continue }
      }
    } catch {
      Write-Host ""
      Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    Read-Host "按 Enter 继续" | Out-Null
  }
}

$key = $Action.Trim().ToLowerInvariant()
try {
  switch ($key) {
    "menu" { Show-ConfigMenu; exit 0 }
    "status" { Show-ConfigSummary; exit 0 }
    "edit" { Edit-MainConfig; exit 0 }
    "edit-local" { Edit-LocalConfig; exit 0 }
    "test-ssh" { exit (Test-SshConnection) }
    "check-env" { exit (Test-RemoteEnvironment) }
    default {
      Write-Host "[ERROR] 未知操作：$Action（可用：menu/status/edit/edit-local/test-ssh/check-env）" -ForegroundColor Red
      exit 1
    }
  }
} catch {
  Write-Host ""
  Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
