param(
  [string]$Action = ""
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$toolsDir = $PSScriptRoot
$psExe = (Get-Command powershell -ErrorAction SilentlyContinue).Source
if (-not $psExe) { $psExe = "powershell" }

function Quote-ProcArg([string]$s) {
  if ($null -eq $s) { return '""' }
  if ($s -notmatch '[\s"]') { return $s }
  $escaped = $s -replace '(\\*)"', '$1$1\"'
  $escaped = $escaped -replace '(\\+)$', '$1$1'
  return '"' + $escaped + '"'
}

function Invoke-WaitProcess([string]$FilePath, [string[]]$ArgList) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $FilePath
  $parts = @()
  foreach ($a in $ArgList) { $parts += (Quote-ProcArg $a) }
  $psi.Arguments = ($parts -join ' ')
  $psi.UseShellExecute = $false
  $proc = [System.Diagnostics.Process]::Start($psi)
  $proc.WaitForExit()
  return $proc.ExitCode
}

function Run-Child([string]$ScriptName, [string[]]$ScriptArgs) {
  if ($null -eq $ScriptArgs) { $ScriptArgs = @() }
  $path = Join-Path $toolsDir $ScriptName
  if (-not (Test-Path -LiteralPath $path)) {
    Write-Host "[ERROR] 找不到脚本：$path" -ForegroundColor Red
    return 1
  }
  $argList = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $path) + $ScriptArgs
  return (Invoke-WaitProcess $psExe $argList)
}

function Pause-Menu {
  Write-Host ""
  Read-Host "按 Enter 返回上一层" | Out-Null
}

function Show-MainMenu {
  while ($true) {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  微课学堂 · 一键部署工具" -ForegroundColor Cyan
    Write-Host "  本地：代码 / SQL / 重启服务    线上：代码&SQL / 重启 / 回滚" -ForegroundColor DarkGray
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "    1. 本地一键部署（代码+SQL / 代码 / SQL / 重启服务 / 后台管理）"
    Write-Host "    2. 线上一键部署 / 升级（代码+SQL / 代码 / SQL / 重启服务 / 状态 / 回滚）"
    Write-Host "    3. 只打包代码 + SQL（生成到 release/，不上传不部署）"
    Write-Host "    4. 查看本地状态"
    Write-Host "    5. 查看线上状态"
    Write-Host "    6. 部署配置（查看/编辑/切换服务器/测试 SSH）"
    Write-Host "    0. 退出"
    Write-Host ""
    $inputVal = Read-Host "请选择"
    if ($null -eq $inputVal) { return }
    $choice = $inputVal.Trim()
    switch ($choice) {
      "1" {
        [void](Run-Child "deploy-local.ps1" @("-Action", "menu"))
      }
      "2" {
        [void](Run-Child "deploy-online.ps1" @("-Action", "menu"))
      }
      "3" {
        $code = Run-Child "pack-only.ps1" @()
        Write-Host ""
        if ($code -eq 0) { Write-Host "  [OK] 代码 + SQL 打包完成（未上传）" -ForegroundColor Green }
        else { Write-Host "  [FAIL] 打包失败（退出码 $code）" -ForegroundColor Red }
        Pause-Menu
      }
      "4" {
        Write-Host ""
        Write-Host "---------------- 本地状态 ----------------" -ForegroundColor Cyan
        [void](Run-Child "deploy-local.ps1" @("-Action", "status"))
        Pause-Menu
      }
      "5" {
        Write-Host ""
        Write-Host "---------------- 线上状态 ----------------" -ForegroundColor Cyan
        [void](Run-Child "deploy-online.ps1" @("-Action", "status"))
        Pause-Menu
      }
      "6" {
        $code = Run-Child "config-tool.ps1" @("-Action", "menu")
        if ($code -ne 0) { Write-Host "  [FAIL] 配置操作失败（退出码 $code）" -ForegroundColor Red }
      }
      "0" { return }
      default { Write-Host "请输入 0-6" -ForegroundColor Yellow }
    }
  }
}

function Show-Help {
  Write-Host ""
  Write-Host "微课学堂 · 一键部署工具" -ForegroundColor Cyan
  Write-Host "  双击 一键部署.bat 进入菜单"
  Write-Host ""
  Write-Host "命令行参数："
  Write-Host "  --local              本地部署菜单（代码+SQL / 代码 / SQL / 重启）"
  Write-Host "  --local-full         本地：升级代码 + SQL"
  Write-Host "  --local-code         本地：只升级代码"
  Write-Host "  --local-sql          本地：只升级 SQL"
  Write-Host "  --local-restart      本地：重启服务（后端 + 后台管理）"
  Write-Host "  --local-admin        本地：只部署/升级后台管理系统（07-admin）"
  Write-Host "  --local-status       查看本地状态"
  Write-Host "  --online             进入线上部署 / 升级菜单"
  Write-Host "  --online-full        线上：代码 + SQL 完整升级（含后台管理系统）"
  Write-Host "  --online-code        线上：只升级代码（后端 + 上传页 + H5 + 后台管理系统）"
  Write-Host "  --online-sql         线上：只升级 SQL"
  Write-Host "  --online-restart     线上：重启服务"
  Write-Host "  --online-status      查看线上状态"
  Write-Host "  --online-rollback    线上回滚菜单"
  Write-Host "  --online-admin       线上：部署/升级后台管理系统（07-admin），完成后打印访问地址"
  Write-Host "  --online-admin-status 线上：查看后台管理系统状态"
  Write-Host "  --pack-admin         只打包后台管理系统代码到 release/admin/（不上传）"
  Write-Host "  --pack               只打包代码（含后台）+ SQL 到 release/（不上传不部署）"
  Write-Host "  --config             查看/编辑/切换部署服务器配置（测试 SSH）"
  Write-Host "  --config-status      只查看当前生效配置"
  Write-Host "  --config-test-ssh    测试当前配置的 SSH 连接"
  Write-Host "  --ssh                独立 SSH 密钥配置/生成工具（同 SSH密钥配置.bat）"
  Write-Host "  --help               显示帮助"
  Write-Host ""
}

$key = $Action.Trim().ToLowerInvariant().TrimStart("-")
switch ($key) {
  "" { Show-MainMenu; exit 0 }
  "local" { exit (Run-Child "deploy-local.ps1" @("-Action", "menu")) }
  "local-full" { exit (Run-Child "deploy-local.ps1" @("-Action", "full")) }
  "local-code" { exit (Run-Child "deploy-local.ps1" @("-Action", "code")) }
  "local-sql" { exit (Run-Child "deploy-local.ps1" @("-Action", "sql")) }
  "local-restart" { exit (Run-Child "deploy-local.ps1" @("-Action", "restart")) }
  "local-admin" { exit (Run-Child "deploy-local.ps1" @("-Action", "admin")) }
  "local-status" { exit (Run-Child "deploy-local.ps1" @("-Action", "status")) }
  "online" { exit (Run-Child "deploy-online.ps1" @("-Action", "menu")) }
  "online-full" { exit (Run-Child "deploy-online.ps1" @("-Action", "full")) }
  "online-code" { exit (Run-Child "deploy-online.ps1" @("-Action", "code")) }
  "online-sql" { exit (Run-Child "deploy-online.ps1" @("-Action", "sql")) }
  "online-restart" { exit (Run-Child "deploy-online.ps1" @("-Action", "restart")) }
  "online-status" { exit (Run-Child "deploy-online.ps1" @("-Action", "status")) }
  "online-rollback" { exit (Run-Child "deploy-online.ps1" @("-Action", "rollback")) }
  "online-admin" { exit (Run-Child "deploy-online.ps1" @("-Action", "admin")) }
  "online-admin-status" { exit (Run-Child "deploy-online.ps1" @("-Action", "admin-status")) }
  "pack-admin" { exit (Run-Child "core\01-deploy-admin.ps1" @("-PackOnly")) }
  "config" { exit (Run-Child "config-tool.ps1" @("-Action", "menu")) }
  "config-status" { exit (Run-Child "config-tool.ps1" @("-Action", "status")) }
  "config-test-ssh" { exit (Run-Child "config-tool.ps1" @("-Action", "test-ssh")) }
  "ssh" { exit (Run-Child "ssh-key-setup.ps1" @()) }
  "pack" { exit (Run-Child "pack-only.ps1" @()) }
  "pack-only" { exit (Run-Child "pack-only.ps1" @()) }
  "status" {
    $c1 = Run-Child "deploy-local.ps1" @("-Action", "status")
    $c2 = Run-Child "deploy-online.ps1" @("-Action", "status")
    exit ([Math]::Max([int]$c1, [int]$c2))
  }
  "help" { Show-Help; exit 0 }
  default {
    Write-Host "[ERROR] 未知参数：$Action" -ForegroundColor Red
    Show-Help
    exit 1
  }
}
