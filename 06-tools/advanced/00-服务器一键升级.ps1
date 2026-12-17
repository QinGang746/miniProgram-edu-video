param(
  [string]$Action = ""
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$root = $PSScriptRoot
$sqlDir = Join-Path $root "02-SQL发版工具"
$backendDir = Join-Path $root "03-后端部署工具"
$powershell = (Get-Command powershell -ErrorAction SilentlyContinue).Source
if (-not $powershell) { Write-Host "[ERROR] 未找到 powershell" -ForegroundColor Red; exit 1 }

function Show-Menu {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  微课学堂 · 服务器一键升级" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  1. 完整升级（数据库 + 后端服务）"
  Write-Host "  2. 只升级数据库"
  Write-Host "  3. 只升级后端服务"
  Write-Host "  4. 查看服务器状态"
  Write-Host "  5. 配置 SSH 密钥 / 生成公钥文档"
  Write-Host "  6. 安全模式 / 测试端口开关"
  Write-Host "  7. 帮助（工具说明 / 参数）"
  Write-Host "  0. 退出"
  Write-Host "------------------------------------------------------------" -ForegroundColor DarkGray
}

function Run-Step([string]$Title, [string]$Script, [string[]]$ScriptArgs) {
  if (-not (Test-Path -LiteralPath $Script)) {
    Write-Host "[ERROR] 找不到脚本：$Script" -ForegroundColor Red
    return 1
  }
  if ($null -eq $ScriptArgs) { $ScriptArgs = @() }
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkGray
  Write-Host "  $Title" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkGray
  & $powershell -NoProfile -ExecutionPolicy Bypass -File $Script @ScriptArgs | Out-Host
  return $LASTEXITCODE
}

function Upgrade-Sql {
  Write-Host ""
  Write-Host "[1/2] 打包 SQL..." -ForegroundColor Cyan
  $code = Run-Step "打包 SQL" (Join-Path $sqlDir "01-pack-sql.ps1") @()
  if ($code -ne 0) { Write-Host "[FAIL] SQL 打包失败（$code）" -ForegroundColor Red; return 1 }

  $zip = Get-ChildItem -LiteralPath (Join-Path $root "..\..\release\sql") -Filter "wechat-edu-sql-*.zip" -File -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $zip) { Write-Host "[FAIL] 没有找到 SQL 包" -ForegroundColor Red; return 1 }
  Write-Host "      使用最新包：$($zip.Name)" -ForegroundColor Gray

  $code = Run-Step "升级服务器数据库" (Join-Path $sqlDir "02-server-sql-upgrade.ps1") @("-PackPath", $zip.FullName)
  if ($code -ne 0) { Write-Host "[FAIL] 数据库升级失败（$code）" -ForegroundColor Red; return 1 }
  Write-Host "[OK] 数据库升级完成" -ForegroundColor Green
  return 0
}

function Upgrade-Backend {
  $code = Run-Step "上传并重启后端" (Join-Path $backendDir "01-deploy-backend.ps1") @()
  if ($code -ne 0) { Write-Host "[FAIL] 后端升级失败（$code）" -ForegroundColor Red; return 1 }
  Write-Host "[OK] 后端升级完成" -ForegroundColor Green
  return 0
}

function Show-Status {
  $sqlCode = Run-Step "数据库状态" (Join-Path $sqlDir "02-server-sql-upgrade.ps1") @("-Status")
  $backendCode = Run-Step "后端状态" (Join-Path $backendDir "01-deploy-backend.ps1") @("-Status")
  $securityCode = Run-Step "安全 / 端口状态" (Join-Path $root "04-安全与端口\01-安全与端口.ps1") @("-Action", "status")
  if ($sqlCode -ne 0 -or $backendCode -ne 0 -or $securityCode -ne 0) { return 1 }
  return 0
}

function Show-Help {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  微课学堂 · 工具集帮助" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  00-服务器一键升级.bat       本入口：数据库 + 后端 + 状态 + 安全"
  Write-Host "  01-本地测试工具\本地测试工具.bat  本地环境/数据库/启动/测试"
  Write-Host "  02-SQL发版工具\01-打包SQL.bat     生成 release/sql/*.zip"
  Write-Host "  02-SQL发版工具\02-升级服务器SQL.bat 上传/备份/执行 SQL"
  Write-Host "  03-后端部署工具\01-上传后端.bat   上传 05-server + 02-web/upload"
  Write-Host "  04-安全与端口\01-安全与端口.bat   切换 mock/wx、开关 3100"
  Write-Host ""
  Write-Host "  参数：--all / --sql / --backend / --status / --ssh / --security / --help"
  Write-Host "  详细说明：06-tools\README.md"
  Write-Host "------------------------------------------------------------" -ForegroundColor DarkGray
}

function Configure-Ssh {
  $code = Run-Step "SSH 密钥配置" (Join-Path $sqlDir "00-ssh-setup.ps1") @()
  if ($code -ne 0) { Write-Host "[WARN] SSH 尚未就绪，按上面的提示把公钥加入服务器" -ForegroundColor Yellow }
  return $code
}

function Invoke-Action([string]$name) {
  switch ($name.ToLower()) {
    "all" {
      $code = Upgrade-Sql
      if ($code -ne 0) { return $code }
      return Upgrade-Backend
    }
    "sql" { return Upgrade-Sql }
    "backend" { return Upgrade-Backend }
    "status" { return Show-Status }
    "ssh" { return Configure-Ssh }
    "security" {
      return (Run-Step "安全模式 / 测试端口" (Join-Path $root "04-安全与端口\01-安全与端口.ps1") @())
    }
    "help" { Show-Help; return 0 }
    default {
      Write-Host "未知操作：$name" -ForegroundColor Yellow
      Write-Host "可用：all / sql / backend / status / ssh / security / help" -ForegroundColor Gray
      return 1
    }
  }
}

if ($Action) {
  exit (Invoke-Action $Action)
}

while ($true) {
  Show-Menu
  $choice = (Read-Host "请输入序号").Trim()
  switch ($choice) {
    "1" { [void](Invoke-Action "all") }
    "2" { [void](Invoke-Action "sql") }
    "3" { [void](Invoke-Action "backend") }
    "4" { [void](Invoke-Action "status") }
    "5" { [void](Invoke-Action "ssh") }
    "6" { [void](Invoke-Action "security") }
    "7" { Show-Help }
    "0" { Write-Host "已退出" -ForegroundColor Gray; exit 0 }
    default { Write-Host "请输入 0-7" -ForegroundColor Yellow; continue }
  }
  Write-Host ""
  Write-Host "按 Enter 返回菜单..." -ForegroundColor Gray
  [void](Read-Host)
}
