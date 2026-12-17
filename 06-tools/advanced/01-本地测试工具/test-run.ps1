param(
  [string]$Action = "menu"
)

$ErrorActionPreference = "Stop"
$scriptDir = $PSScriptRoot
$configFile = Join-Path $scriptDir "test-config.json"

function Write-Title([string]$text) {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor DarkCyan
  Write-Host "  $text" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor DarkCyan
}

function Write-Ok([string]$text) { Write-Host "  [OK]   $text" -ForegroundColor Green }
function Write-Warn([string]$text) { Write-Host "  [WARN] $text" -ForegroundColor Yellow }
function Write-Err([string]$text) { Write-Host "  [FAIL] $text" -ForegroundColor Red }
function Write-Info([string]$text) { Write-Host "  [INFO] $text" -ForegroundColor Gray }

function Resolve-ProjectPath([string]$relative) {
  if ([string]::IsNullOrWhiteSpace($relative)) { return $scriptDir }
  if ([System.IO.Path]::IsPathRooted($relative)) { return [System.IO.Path]::GetFullPath($relative) }
  return [System.IO.Path]::GetFullPath((Join-Path $scriptDir $relative))
}

function Get-CommandPath([string]$command) {
  if ([string]::IsNullOrWhiteSpace($command)) { return $null }
  if (Test-Path -LiteralPath $command) { return (Resolve-Path -LiteralPath $command).Path }
  $cmd = Get-Command $command -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

if (-not (Test-Path -LiteralPath $configFile)) {
  Write-Err "找不到配置文件：$configFile"
  exit 1
}

try {
  $config = Get-Content -LiteralPath $configFile -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
  Write-Err "test-config.json 解析失败：$($_.Exception.Message)"
  exit 1
}

$projectRoot = Resolve-ProjectPath $config.projectRoot
$serverDir = Resolve-ProjectPath $config.serverDir
$miniprogramDir = Resolve-ProjectPath $config.miniprogramDir
$reportPath = Resolve-ProjectPath $config.paths.report
$mysqlExe = Get-CommandPath $config.database.mysqlExe
$apiBase = $config.api.baseUrl.TrimEnd("/")
$healthUrl = $apiBase + $config.api.healthPath
$port = [int]$config.api.port

function Test-Port {
  param([int]$Port)
  try {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
    if ($conn) { return [int]$conn.OwningProcess }
  } catch { }
  $lines = netstat -ano | Select-String ":$Port\s+.*LISTENING"
  foreach ($line in $lines) {
    $parts = ($line.Line -split "\s+") | Where-Object { $_ -ne "" }
    if ($parts.Count -ge 5) { return [int]$parts[$parts.Count - 1] }
  }
  return $null
}

function Test-ApiHealth {
  try {
    $response = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 5 -ErrorAction Stop
    if ($response.code -eq 0 -and $response.data.db -eq $true) {
      Write-Ok "API 健康检查通过：$healthUrl"
      Write-Info ("status={0}, db={1}" -f $response.data.status, $response.data.db)
      return $true
    }
    Write-Err "API 返回异常：$($response | ConvertTo-Json -Compress)"
    return $false
  } catch {
    Write-Err "API 不可访问：$healthUrl"
    Write-Info $_.Exception.Message
    return $false
  }
}

function Show-Environment {
  Write-Title "环境检查"
  $ok = $true

  foreach ($pair in @(
      @("项目根目录", $projectRoot),
      @("后端目录", $serverDir),
      @("小程序目录", $miniprogramDir)
    )) {
    if (Test-Path -LiteralPath $pair[1]) { Write-Ok "$($pair[0])：$($pair[1])" }
    else { Write-Err "$($pair[0])不存在：$($pair[1])"; $ok = $false }
  }

  $node = Get-CommandPath "node"
  if ($node) {
    $nodeVersion = (& cmd /c "node -v") 2>$null
    Write-Ok "Node：$nodeVersion"
  } else { Write-Err "未找到 Node.js"; $ok = $false }

  $npm = Get-CommandPath "npm.cmd"
  if (-not $npm) { $npm = Get-CommandPath "npm" }
  if ($npm) {
    $npmVersion = (& cmd /c "npm -v") 2>$null
    Write-Ok "npm：$npmVersion"
  } else { Write-Err "未找到 npm"; $ok = $false }

  if ($mysqlExe) {
    $mysqlVersion = (& $mysqlExe --version) 2>$null
    Write-Ok "MySQL 客户端：$mysqlVersion"
  } else { Write-Err "未找到 mysql 客户端，可在 test-config.json 中填写 mysqlExe 完整路径"; $ok = $false }

  $miniConfig = Join-Path $miniprogramDir "config/index.js"
  if (Test-Path -LiteralPath $miniConfig) {
    $text = Get-Content -LiteralPath $miniConfig -Raw
    if ($text -match "USE_MOCK\s*:\s*false") { Write-Ok "小程序配置：USE_MOCK=false（真实接口模式）" }
    else { Write-Warn "小程序配置不是 USE_MOCK=false，请检查 $miniConfig"; $ok = $false }
  }

  $portPid = Test-Port $port
  if ($portPid) { Write-Ok "端口 $port 已被进程 $portPid 监听" }
  else { Write-Warn "端口 $port 当前未监听，可使用菜单「启动后端」" }

  if ($ok) { return $true }
  return $false
}

function Show-Database {
  Write-Title "数据库检查：$($config.database.name)"
  if (-not $mysqlExe) {
    Write-Err "未找到 mysql 客户端"
    return $false
  }
  $db = $config.database
  $oldPassword = $env:MYSQL_PWD
  $dbPassword = [string]$db.password
  if ($db.passwordEnv -and [Environment]::GetEnvironmentVariable([string]$db.passwordEnv)) {
    $dbPassword = [Environment]::GetEnvironmentVariable([string]$db.passwordEnv)
  }
  $env:MYSQL_PWD = $dbPassword
  try {
    $common = @("-h", [string]$db.host, "-P", [string]$db.port, "-u", [string]$db.user, "-N", "-B")
    $tableCount = (& $mysqlExe @common -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$($db.name)'" 2>&1)
    if ($LASTEXITCODE -ne 0) {
      Write-Err "数据库连接失败"
      $tableCount | Select-Object -First 8 | ForEach-Object { Write-Info ("{0}" -f $_) }
      return $false
    }
    $tables = [int](($tableCount | Select-Object -Last 1).ToString().Trim())
    if ($tables -eq [int]$db.expectedTables) { Write-Ok "表数量：$tables（符合预期 $($db.expectedTables)）" }
    else { Write-Warn "表数量：$tables，预期 $($db.expectedTables)" }

    $ok = $true
    foreach ($prop in $db.expectedMinCounts.PSObject.Properties) {
      $table = $prop.Name
      $min = [int]$prop.Value
      $query = "SELECT COUNT(*) FROM ``$($db.name)``.``$table``"
      $valueText = (& $mysqlExe @common -e $query 2>&1)
      if ($LASTEXITCODE -ne 0) {
        Write-Err "$table 查询失败"
        $valueText | Select-Object -First 5 | ForEach-Object { Write-Info ("{0}" -f $_) }
        $ok = $false
        continue
      }
      $value = [int](($valueText | Select-Object -Last 1).ToString().Trim())
      if ($value -ge $min) {
        Write-Host ("  {0,-20} {1,6}" -f $table, $value) -ForegroundColor Gray
      } else {
        Write-Err "$table = $value，低于预期最小值 $min"
        $ok = $false
      }
    }
    if ($tables -gt 0 -and $tables -ne [int]$db.expectedTables) { $ok = $false }
    return $ok
  } finally {
    if ($null -eq $oldPassword) { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }
    else { $env:MYSQL_PWD = $oldPassword }
  }
}

function Start-Server {
  Write-Title "启动后端"
  $existing = Test-Port $port
  if ($existing) {
    Write-Ok "端口 $port 已有进程 $existing 在监听，不重复启动"
    return Test-ApiHealth
  }
  if (-not (Test-Path -LiteralPath $serverDir)) { Write-Err "后端目录不存在：$serverDir"; return $false }
  $command = [string]$config.server.startCommand
  Write-Info "目录：$serverDir"
  Write-Info "命令：$command"
  $cmdArgs = @("/k", "cd /d `"$serverDir`" && $command")
  Start-Process -FilePath "cmd.exe" -ArgumentList $cmdArgs -WorkingDirectory $serverDir | Out-Null
  $wait = [int]$config.server.waitSeconds
  for ($i = 1; $i -le $wait; $i++) {
    Start-Sleep -Seconds 1
    if (Test-ApiHealth) { return $true }
    Write-Info "等待后端启动... $i/$wait"
  }
  Write-Err "后端未在 $wait 秒内就绪，请查看新开的后端窗口"
  $log = Join-Path $serverDir "server.log"
  if (Test-Path -LiteralPath $log) { Write-Info "日志：$log" }
  return $false
}

function Stop-Server {
  Write-Title "停止后端"
  $owner = Test-Port $port
  if (-not $owner) { Write-Warn "端口 $port 没有监听进程"; return $true }
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$owner" -ErrorAction SilentlyContinue
  $parentId = $null
  $parentName = $null
  $parentCmd = ""
  if ($proc) {
    $parentId = $proc.ParentProcessId
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$parentId" -ErrorAction SilentlyContinue
    if ($parent) { $parentName = $parent.Name; $parentCmd = [string]$parent.CommandLine }
  }
  # node --watch 的端口子进程被 kill 后会被父进程拉起，因此优先结束 watch 父进程树
  if ($parentId -and $parentName -eq "node.exe") {
    Write-Info "检测到 node --watch 父进程 $parentId，结束进程树"
    & taskkill /PID $parentId /T /F 2>$null | Out-Null
  } else {
    Write-Info "结束端口进程 $owner"
    & taskkill /PID $owner /T /F 2>$null | Out-Null
  }
  if (Test-Port $port) {
    try {
      Stop-Process -Id $owner -Force -ErrorAction Stop
      Start-Sleep -Seconds 1
    } catch { }
  }
  Start-Sleep -Seconds 1
  if (Test-Port $port) {
    Write-Err "端口 $port 仍在监听（可能由另一个终端或更高权限启动）"
    Write-Info "请在后端启动窗口按 Ctrl+C，或在任务管理器结束对应 node.exe 后重试"
    return $false
  }
  Write-Ok "后端已停止"
  return $true
}

function Invoke-TestStep {
  param([string]$Name, [string]$Command)
  Write-Host ""
  Write-Host ">>> $Name" -ForegroundColor Cyan
  Write-Host "    $Command" -ForegroundColor DarkGray
  Push-Location $serverDir
  try {
    & cmd /c $Command
    $code = $LASTEXITCODE
  } finally {
    Pop-Location
  }
  if ($code -eq 0) { Write-Ok "$Name 通过"; return $true }
  Write-Err "$Name 失败，退出码 $code"
  return $false
}

function Invoke-BackendTests {
  Write-Title "后端测试"
  $ok = $true
  foreach ($step in $config.tests.api) {
    if (-not (Invoke-TestStep $step.name $step.command)) { $ok = $false }
  }
  return $ok
}

function Invoke-FrontendTests {
  Write-Title "小程序真实接口联调测试"
  $ok = $true
  if (-not (Test-ApiHealth)) {
    Write-Err "API 未就绪，跳过前端测试"
    return $false
  }
  foreach ($step in $config.tests.frontend) {
    if (-not (Invoke-TestStep $step.name $step.command)) { $ok = $false }
  }
  return $ok
}

function Show-Report {
  Write-Title "打开测试报告"
  if (Test-Path -LiteralPath $reportPath) {
    Write-Ok $reportPath
    Start-Process $reportPath | Out-Null
    return $true
  }
  Write-Err "报告不存在：$reportPath"
  return $false
}

function Open-UploadPage {
  $url = [string]$config.paths.uploadPage
  Write-Title "打开电脑上传页"
  Write-Info $url
  if (-not (Test-ApiHealth)) { return $false }
  Start-Process $url | Out-Null
  return $true
}

function Invoke-All {
  $failed = @()
  if (-not (Show-Environment)) { $failed += "环境检查" }
  if ($config.options.checkDatabase -and -not (Show-Database)) { $failed += "数据库检查" }
  if (-not (Start-Server)) { $failed += "启动后端" }
  if ($config.options.checkHealthAfterStart -and -not (Test-ApiHealth)) { $failed += "健康检查" }
  if (-not (Invoke-BackendTests)) { $failed += "后端测试" }
  if ($config.options.runFrontendTestsInAll -and -not (Invoke-FrontendTests)) { $failed += "前端测试" }
  if ($config.options.openReportAfterAll) { Show-Report | Out-Null }
  Write-Title "总结"
  if ($failed.Count -eq 0) {
    Write-Ok "全部检查通过"
    return $true
  }
  Write-Err ("存在失败项（{0}）：{1}" -f $failed.Count, ($failed -join "、"))
  return $false
}

function Pause-IfMenu {
  Write-Host ""
  Read-Host "按 Enter 返回菜单" | Out-Null
}

function Show-Menu {
  while ($true) {
    Clear-Host
    Write-Host ""
    Write-Host "  +--------------------------------------------------------+" -ForegroundColor DarkCyan
    Write-Host "  |          微课学堂 · 本地测试工具 v1.0                 |" -ForegroundColor Cyan
    Write-Host "  |          MySQL: $($config.database.name)    API: $($config.api.baseUrl)  |" -ForegroundColor DarkGray
    Write-Host "  +--------------------------------------------------------+" -ForegroundColor DarkCyan
    Write-Host "    1. 环境检查（Node/npm/MySQL/路径/端口）"
    Write-Host "    2. 数据库检查（连接/27 张表/数据量）"
    Write-Host "    3. 启动后端"
    Write-Host "    4. 停止后端"
    Write-Host "    5. API 健康检查"
    Write-Host "    6. 运行后端测试（16+18+7）"
    Write-Host "    7. 运行小程序真实接口测试"
    Write-Host "    8. 全部检查 + 全部测试"
    Write-Host "    9. 打开测试报告"
    Write-Host "   10. 打开电脑上传页"
    Write-Host "    0. 退出"
    Write-Host ""
    $choice = Read-Host "请选择"
    switch ($choice) {
      "1" { Show-Environment | Out-Null; Pause-IfMenu }
      "2" { Show-Database | Out-Null; Pause-IfMenu }
      "3" { Start-Server | Out-Null; Pause-IfMenu }
      "4" { Stop-Server | Out-Null; Pause-IfMenu }
      "5" { Test-ApiHealth | Out-Null; Pause-IfMenu }
      "6" { Invoke-BackendTests | Out-Null; Pause-IfMenu }
      "7" { Invoke-FrontendTests | Out-Null; Pause-IfMenu }
      "8" { Invoke-All | Out-Null; Pause-IfMenu }
      "9" { Show-Report | Out-Null; Pause-IfMenu }
      "10" { Open-UploadPage | Out-Null; Pause-IfMenu }
      "0" { return 0 }
      default { Write-Warn "请输入 0-10"; Start-Sleep -Seconds 1 }
    }
  }
}

$actionMap = @{
  "menu" = { Show-Menu; return 0 }
  "env" = { if (Show-Environment) { return 0 } else { return 1 } }
  "db" = { if (Show-Database) { return 0 } else { return 1 } }
  "start" = { if (Start-Server) { return 0 } else { return 1 } }
  "stop" = { if (Stop-Server) { return 0 } else { return 1 } }
  "health" = { if (Test-ApiHealth) { return 0 } else { return 1 } }
  "test-api" = { if (Invoke-BackendTests) { return 0 } else { return 1 } }
  "test-frontend" = { if (Invoke-FrontendTests) { return 0 } else { return 1 } }
  "test-all" = { if (Invoke-All) { return 0 } else { return 1 } }
  "all" = { if (Invoke-All) { return 0 } else { return 1 } }
  "report" = { if (Show-Report) { return 0 } else { return 1 } }
  "upload" = { if (Open-UploadPage) { return 0 } else { return 1 } }
}

$key = $Action.Trim().ToLowerInvariant()
if (-not $actionMap.ContainsKey($key)) {
  Write-Err "未知动作：$Action"
  Write-Info "可用动作：menu env db start stop health test-api test-frontend test-all all report upload"
  exit 1
}

$result = & $actionMap[$key]
if ($result -is [int]) { exit $result }
exit 0
