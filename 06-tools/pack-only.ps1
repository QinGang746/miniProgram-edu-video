param()
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$toolsDir = $PSScriptRoot
$projectRoot = Split-Path -Parent $toolsDir
$coreDir = Join-Path $toolsDir "core"
$sqlToolDir = $coreDir
$backendToolDir = $coreDir
$adminToolDir = $coreDir
$configPath = Join-Path $toolsDir "config\部署配置.json"
. (Join-Path $coreDir "deploy-config.ps1")
$releaseSqlDir = Join-Path $projectRoot "release\sql"
$releaseBackendDir = Join-Path $projectRoot "release\backend"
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
function Fail([string]$s) { throw $s }

function Invoke-ChildScript([string]$ScriptPath, [string[]]$ScriptArgs) {
  if (-not (Test-Path -LiteralPath $ScriptPath)) { Fail "找不到脚本：$ScriptPath" }
  if ($null -eq $ScriptArgs) { $ScriptArgs = @() }
  & $psExe -NoProfile -ExecutionPolicy Bypass -File $ScriptPath @ScriptArgs | Out-Host
  return $LASTEXITCODE
}

try {
  Write-Title "微课学堂 · 只打包代码 + SQL（仅生成到 release/，不上传不部署）"

  Write-Host "[1/2] 打包 03-sql 顶层全部 .sql" -ForegroundColor Cyan
  $sqlDirPath = Join-Path $projectRoot "03-sql"
  $topSql = @(Get-ChildItem -LiteralPath $sqlDirPath -File -Filter "*.sql" -ErrorAction SilentlyContinue)
  $sqlStart = Get-Date
  if ($topSql.Count -gt 0) {
    $code = Invoke-ChildScript (Join-Path $sqlToolDir "01-pack-sql.ps1") @()
    if ($code -ne 0) { Fail "SQL 打包失败（退出码 $code）" }
  } else {
    Write-Host "      03-sql 顶层没有待打包的 .sql 文件（已归档到 已执行/ 子目录），跳过 SQL 打包" -ForegroundColor Yellow
  }

  $cfg = Get-WechatEduDeployConfig -ConfigPath $configPath
  $includeAdmin = $true
  if ($null -ne $cfg.admin.includeInCodeDeploy) { $includeAdmin = [bool]$cfg.admin.includeInCodeDeploy }
  $adminTar = $null
  if ($includeAdmin -and (Test-Path -LiteralPath (Join-Path $projectRoot "07-admin"))) {
    Write-Host "[2/3] 打包最新代码（后端 + 电脑上传页 + 网页版 H5）" -ForegroundColor Cyan
    $code = Invoke-ChildScript (Join-Path $backendToolDir "01-deploy-backend.ps1") @("-PackOnly")
    if ($code -ne 0) { Fail "代码打包失败（退出码 $code）" }
    Write-Host "[3/3] 打包后台管理系统（07-admin）" -ForegroundColor Cyan
    $code = Invoke-ChildScript (Join-Path $adminToolDir "01-deploy-admin.ps1") @("-PackOnly")
    if ($code -ne 0) { Fail "后台管理系统打包失败（退出码 $code）" }
    $releaseAdminDir = Join-Path $projectRoot "release\admin"
    $adminTar = Get-ChildItem -LiteralPath $releaseAdminDir -Filter "wechat-edu-admin-*.tar.gz" -File -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1
  } else {
    Write-Host "[2/2] 打包最新代码（后端 + 电脑上传页 + 网页版 H5）" -ForegroundColor Cyan
    $code = Invoke-ChildScript (Join-Path $backendToolDir "01-deploy-backend.ps1") @("-PackOnly")
    if ($code -ne 0) { Fail "代码打包失败（退出码 $code）" }
  }

  $sqlZip = Get-ChildItem -LiteralPath $releaseSqlDir -Filter "wechat-edu-sql-*.zip" -File -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($topSql.Count -eq 0) { $sqlZip = $null }
  $codeTar = Get-ChildItem -LiteralPath $releaseBackendDir -Filter "wechat-edu-backend-*.tar.gz" -File -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1

  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "  打包完成（未上传、未执行 SQL、未重启服务）" -ForegroundColor Green
  if ($sqlZip) { Write-Host "  SQL 包： $($sqlZip.FullName)（$([Math]::Round($sqlZip.Length / 1KB, 1)) KB）" -ForegroundColor Green }
  if ($codeTar) { Write-Host "  代码包：$($codeTar.FullName)（$([Math]::Round($codeTar.Length / 1KB, 1)) KB）" -ForegroundColor Green }
  if ($adminTar) { Write-Host "  后台包：$($adminTar.FullName)（$([Math]::Round($adminTar.Length / 1KB, 1)) KB）" -ForegroundColor Green }
  Write-Host "============================================================" -ForegroundColor Green
  exit 0
} catch {
  Write-Host ""
  Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
