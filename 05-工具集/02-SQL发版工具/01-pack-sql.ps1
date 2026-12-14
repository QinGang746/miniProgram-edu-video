param(
  [string]$ConfigPath = ""
)
$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Write-Step([int]$n, [string]$text) { Write-Host ""; Write-Host "[$n/5] $text" -ForegroundColor Cyan }
function Write-Info([string]$text) { Write-Host "      $text" -ForegroundColor Gray }
function Write-Ok([string]$text) { Write-Host "      [OK] $text" -ForegroundColor Green }
function Write-Warn([string]$text) { Write-Host "      [WARN] $text" -ForegroundColor Yellow }
function Fail([string]$text) { Write-Host ""; Write-Host "[ERROR] $text" -ForegroundColor Red; exit 1 }

$scriptDir = $PSScriptRoot
if (-not $ConfigPath) { $ConfigPath = Join-Path $scriptDir "01-打包SQL配置.json" }
if (-not (Test-Path -LiteralPath $ConfigPath)) { Fail "找不到配置：$ConfigPath" }
$cfg = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json

function Resolve-Relative([string]$p) {
  if ([IO.Path]::IsPathRooted($p)) { return [IO.Path]::GetFullPath($p) }
  return [IO.Path]::GetFullPath((Join-Path $scriptDir $p))
}

$src = Resolve-Relative $cfg.sourceSqlDir
$out = Resolve-Relative $cfg.outputDir
$schema = Join-Path $src $cfg.schemaFile
if (-not (Test-Path -LiteralPath $schema)) { Fail "SQL 源文件不存在：$schema" }
New-Item -ItemType Directory -Force -Path $out | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$zip = Join-Path $out ("wechat-edu-sql-$stamp.zip")
$stage = Join-Path $env:TEMP ("wechat-edu-sql-pack-$stamp-$PID")
New-Item -ItemType Directory -Force -Path (Join-Path $stage "sql/migrations") | Out-Null

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · SQL 发版打包" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray

Write-Step 1 "检查源文件"
Write-Info "源目录：$src"
Write-Info "输出目录：$out"
Copy-Item -LiteralPath $schema -Destination (Join-Path $stage "sql/schema.sql") -Force
Write-Ok "schema.sql"

Write-Step 2 "收集升级 SQL"
$allSql = @(Get-ChildItem -LiteralPath $src -File -Filter "*.sql" -ErrorAction SilentlyContinue)
$migrations = @($allSql | Where-Object { $_.Name -like $cfg.migrationPattern } | Sort-Object Name)
foreach ($m in $migrations) {
  $destName = $m.Name
  if ($destName -match '(\d{8})') { $destName = "migrate-$($Matches[1]).sql" }
  Copy-Item -LiteralPath $m.FullName -Destination (Join-Path $stage "sql/migrations/$destName") -Force
  Write-Ok "migrations/$destName"
}
if (-not $migrations.Count) { Write-Warn "没有找到升级 SQL（$($cfg.migrationPattern)）" }

if ($cfg.includeSeed) {
  $seed = Join-Path $src $cfg.seedFile
  if (Test-Path -LiteralPath $seed) {
    Copy-Item -LiteralPath $seed -Destination (Join-Path $stage "sql/seed-dev.sql") -Force
    Write-Warn "已包含演示数据 SQL（$($cfg.seedFile)）。生产环境不要执行！"
  } else { Write-Warn "includeSeed=true 但 seed 文件不存在：$seed" }
} else {
  Write-Info "不包含演示数据 SQL（$($cfg.seedFile)）"
}

Write-Step 3 "生成清单"
$files = @()
$files += Get-Item -LiteralPath (Join-Path $stage "sql/schema.sql")
$files += Get-ChildItem -LiteralPath (Join-Path $stage "sql/migrations") -File
$manifestFiles = @()
foreach ($f in $files) {
  $rel = $f.FullName.Substring($stage.Length + 1).Replace("\", "/")
  $hash = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLower()
  $manifestFiles += [ordered]@{ path = $rel; sha256 = $hash; bytes = $f.Length }
}
$manifest = [ordered]@{
  product = "weChat-edu-video"
  dbName = $cfg.dbName
  createdAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
  version = $stamp
  includesSeed = [bool]$cfg.includeSeed
  files = $manifestFiles
}
$manifestText = $manifest | ConvertTo-Json -Depth 8
[IO.File]::WriteAllText((Join-Path $stage "manifest.json"), $manifestText, (New-Object Text.UTF8Encoding $false))

$readme = @"
微课学堂 SQL 发版包
====================

数据库：$($cfg.dbName)
生成时间：$($manifest.createdAt)
版本：$stamp

目录：
  sql/schema.sql                 建库 + 27 张表 + 字典种子；可重复执行
  sql/migrations/*.sql           升级 SQL；按文件名顺序执行
  manifest.json                 文件校验

生产环境不要执行 seed-dev.sql（本包默认不包含）。

手动部署：
  mysql --default-character-set=utf8mb4 -uroot -p < sql/schema.sql
  mysql --default-character-set=utf8mb4 -uroot -p $($cfg.dbName) < sql/migrations/migrate-YYYYMMDD.sql

建议使用 02-升级服务器SQL.bat，自动备份并执行。
"@
[IO.File]::WriteAllText((Join-Path $stage "README-DEPLOY.txt"), $readme, (New-Object Text.UTF8Encoding $false))
Write-Ok "manifest.json / README-DEPLOY.txt"

Write-Step 4 "压缩"
if (Test-Path -LiteralPath $zip) { Fail "目标 zip 已存在：$zip" }
$tar = Join-Path $env:SystemRoot ("System32" + [IO.Path]::DirectorySeparatorChar + "tar.exe")
& $tar -a -c -f $zip -C $stage sql manifest.json README-DEPLOY.txt
if ($LASTEXITCODE -ne 0) { Fail "压缩失败（tar 代码 $LASTEXITCODE）" }
Write-Ok "已生成：$zip"

Write-Step 5 "自检"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  $names = @($archive.Entries | ForEach-Object { $_.FullName })
  if (-not ($names -match "sql/schema.sql")) { Fail "zip 缺少 sql/schema.sql" }
  if ($cfg.includeSeed -and -not ($names -match "seed-dev.sql")) { Fail "includeSeed=true 但 zip 缺少 seed-dev.sql" }
  if (-not $cfg.includeSeed -and ($names -match "seed-dev.sql")) { Fail "生产包不应包含 seed-dev.sql" }
  Write-Ok ("zip 条目：{0} 个，大小：{1:N1} KB" -f $names.Count, ((Get-Item -LiteralPath $zip).Length / 1KB))
} finally {
  $archive.Dispose()
}

Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "下一步：" -ForegroundColor White
Write-Host "  02-升级服务器SQL.bat `"$zip`"" -ForegroundColor Cyan
Write-Host "  或手动把 zip 上传到服务器，使用 02-server-sql-upgrade.sh 执行。" -ForegroundColor Gray
exit 0
