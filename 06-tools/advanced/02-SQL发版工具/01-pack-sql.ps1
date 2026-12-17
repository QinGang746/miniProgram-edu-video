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
if (-not (Test-Path -LiteralPath $src)) { Fail "SQL 源目录不存在：$src" }
New-Item -ItemType Directory -Force -Path $out | Out-Null

# 只收集顶层 .sql，按文件名排序；子目录（如 已执行/）自动忽略
$sqlFiles = @(Get-ChildItem -LiteralPath $src -File -Filter "*.sql" -ErrorAction SilentlyContinue | Sort-Object Name)
if (-not $sqlFiles.Count) { Fail "SQL 源目录顶层没有 .sql 文件：$src" }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$zip = Join-Path $out ("wechat-edu-sql-$stamp.zip")
$stage = Join-Path $env:TEMP ("wechat-edu-sql-pack-$stamp-$PID")
$filesDir = Join-Path $stage "sql/files"
New-Item -ItemType Directory -Force -Path $filesDir | Out-Null

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  微课学堂 · SQL 发版打包（03-sql 顶层全部 .sql）" -ForegroundColor White
Write-Host "==================================================" -ForegroundColor DarkGray

Write-Step 1 "收集 03-sql 顶层 SQL"
Write-Info "源目录：$src"
Write-Info "输出目录：$out"
Write-Info "子目录（如 已执行/）自动忽略"

$manifestLines = New-Object System.Collections.Generic.List[string]
$manifestEntries = @()
$idx = 0
foreach ($f in $sqlFiles) {
  $idx++
  $rel = "sql/files/{0:D3}.sql" -f $idx
  Copy-Item -LiteralPath $f.FullName -Destination (Join-Path $stage $rel) -Force
  $hash = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLower()
  $short = $hash.Substring(0, 12)
  $manifestLines.Add(("{0}`t{1}`t{2}" -f $rel, $f.Name, $short))
  $manifestEntries += [ordered]@{ order = $idx; path = $rel; sourceName = $f.Name; sha256 = $hash; bytes = $f.Length }
  Write-Ok ("{0:D3} {1}" -f $idx, $f.Name)
}
$utf8 = New-Object Text.UTF8Encoding $false
[IO.File]::WriteAllLines((Join-Path $stage "manifest.tsv"), $manifestLines, $utf8)

Write-Step 2 "生成清单"
$manifest = [ordered]@{
  product = "weChat-edu-video"
  dbName = $cfg.dbName
  createdAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
  version = $stamp
  files = $manifestEntries
}
$manifestText = $manifest | ConvertTo-Json -Depth 8
[IO.File]::WriteAllText((Join-Path $stage "manifest.json"), $manifestText, $utf8)

$readme = @"
微课学堂 SQL 发版包
====================

数据库：$($cfg.dbName)
生成时间：$($manifest.createdAt)
版本：$stamp
打包范围：03-sql 顶层全部 .sql（按文件名排序，子目录已忽略）

目录：
  sql/files/001.sql ...          按顺序执行的 SQL 文件
  manifest.tsv                   UTF-8 清单：包内路径 <TAB> 原文件名 <TAB> sha256 前12位
  manifest.json                  结构化清单（含完整 sha256）
  README-DEPLOY.txt              本说明

执行规则（服务器端 02-server-sql-upgrade.sh）：
  1. 数据库存在则先用 mysqldump 全库备份到 sql-backup/
  2. 按 manifest.tsv 顺序逐个执行
  3. 同一文件名+内容哈希已执行过会生成 sql-done/<name>.<hash>.applied 并自动跳过
  4. 执行过的 SQL 请在本地手动移到 03-sql/已执行/，下次打包不再包含

手动部署（不推荐，推荐用 06-tools/一键部署.bat）：
  mysql --default-character-set=utf8mb4 -uroot -p < sql/files/001.sql
"@
[IO.File]::WriteAllText((Join-Path $stage "README-DEPLOY.txt"), $readme, $utf8)
Write-Ok "manifest.tsv / manifest.json / README-DEPLOY.txt"

Write-Step 3 "压缩"
if (Test-Path -LiteralPath $zip) { Fail "目标 zip 已存在：$zip" }
$tar = Join-Path $env:SystemRoot ("System32" + [IO.Path]::DirectorySeparatorChar + "tar.exe")
& $tar -a -c -f $zip -C $stage sql manifest.tsv manifest.json README-DEPLOY.txt
if ($LASTEXITCODE -ne 0) { Fail "压缩失败（tar 代码 $LASTEXITCODE）" }
Write-Ok "已生成：$zip"

Write-Step 4 "自检"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  $names = @($archive.Entries | ForEach-Object { $_.FullName })
  if (-not ($names -match "manifest.tsv")) { Fail "zip 缺少 manifest.tsv" }
  if (-not ($names -match "sql/files/001.sql")) { Fail "zip 缺少 sql/files/001.sql" }
  Write-Ok ("zip 条目：{0} 个，SQL 文件：{1} 个，大小：{2:N1} KB" -f $names.Count, $sqlFiles.Count, ((Get-Item -LiteralPath $zip).Length / 1KB))
} finally {
  $archive.Dispose()
}

Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
Write-Step 5 "下一步"
Write-Info "本地部署：06-tools\一键部署.bat → 本地一键部署"
Write-Info "线上部署：06-tools\一键部署.bat → 线上一键部署 / 升级（会自动打包并上传执行）"
exit 0
