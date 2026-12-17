# 微课学堂 · 一键部署配置加载器（06-tools/core 下脚本共用）
# 配置优先级：环境变量 > 本机覆盖文件 config/部署配置.local.json（已 gitignore） > config/部署配置.json
# 环境变量：WECHAT_EDU_SSH_HOST / WECHAT_EDU_SSH_USER / WECHAT_EDU_SSH_PORT / WECHAT_EDU_SSH_KEY

function Merge-WechatEduConfigNode {
  param($Base, $Override)
  foreach ($prop in $Override.PSObject.Properties) {
    if ($prop.Name.StartsWith("_")) { continue }
    $existing = $Base.PSObject.Properties[$prop.Name]
    if ($null -eq $existing) {
      $Base | Add-Member -NotePropertyName $prop.Name -NotePropertyValue $prop.Value
    } elseif ($prop.Value -is [System.Management.Automation.PSCustomObject] -and $existing.Value -is [System.Management.Automation.PSCustomObject]) {
      Merge-WechatEduConfigNode $existing.Value $prop.Value
    } else {
      $Base.$($prop.Name) = $prop.Value
    }
  }
}

function Get-WechatEduLocalConfigPath {
  param([Parameter(Mandatory = $true)][string]$ConfigPath)
  $dir = Split-Path -Parent $ConfigPath
  $baseName = [IO.Path]::GetFileNameWithoutExtension($ConfigPath)
  return (Join-Path $dir ($baseName + ".local.json"))
}

function Get-WechatEduDeployConfig {
  param([Parameter(Mandatory = $true)][string]$ConfigPath)
  if (-not (Test-Path -LiteralPath $ConfigPath)) { throw "找不到部署配置：$ConfigPath" }
  $cfg = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $localPath = Get-WechatEduLocalConfigPath $ConfigPath
  if (Test-Path -LiteralPath $localPath) {
    $override = Get-Content -LiteralPath $localPath -Raw -Encoding UTF8 | ConvertFrom-Json
    Merge-WechatEduConfigNode $cfg $override
  }
  # 环境变量覆盖（只覆盖非空值）
  $hostVal = [Environment]::GetEnvironmentVariable("WECHAT_EDU_SSH_HOST")
  if (-not [string]::IsNullOrWhiteSpace($hostVal)) { $cfg.server.host = $hostVal }
  $userVal = [Environment]::GetEnvironmentVariable("WECHAT_EDU_SSH_USER")
  if (-not [string]::IsNullOrWhiteSpace($userVal)) { $cfg.server.user = $userVal }
  $portVal = [Environment]::GetEnvironmentVariable("WECHAT_EDU_SSH_PORT")
  if (-not [string]::IsNullOrWhiteSpace($portVal)) { $cfg.server.port = [int]$portVal }
  $keyVal = [Environment]::GetEnvironmentVariable("WECHAT_EDU_SSH_KEY")
  if (-not [string]::IsNullOrWhiteSpace($keyVal)) { $cfg.server.keyFile = $keyVal }
  return $cfg
}

function Resolve-WechatEduSshKeyPath {
  param($Config, [string]$ConfigDir)
  $raw = ""
  if ($Config.server -and $Config.server.keyFile) { $raw = [string]$Config.server.keyFile }
  elseif ($Config.keyFile) { $raw = [string]$Config.keyFile }
  if ([string]::IsNullOrWhiteSpace($raw)) { return "" }
  $p = $raw.Trim()
  if ($p -eq "~") { $p = $env:USERPROFILE }
  elseif ($p -match '^~/') { $p = Join-Path $env:USERPROFILE $p.Substring(2) }
  elseif ($p -match '^~\\') { $p = Join-Path $env:USERPROFILE $p.Substring(2) }
  $p = [Environment]::ExpandEnvironmentVariables($p)
  if (-not [IO.Path]::IsPathRooted($p)) {
    if ([string]::IsNullOrWhiteSpace($ConfigDir)) { $ConfigDir = (Get-Location).Path }
    $p = Join-Path $ConfigDir $p
  }
  return [IO.Path]::GetFullPath($p)
}

function Get-WechatEduDbPassword {
  param($Config)
  $db = $Config.database
  $value = [string]$db.password
  if ($db.passwordEnv) {
    $envValue = [Environment]::GetEnvironmentVariable([string]$db.passwordEnv)
    if ($envValue) { $value = $envValue }
  }
  return $value
}

function Get-WechatEduSshKeyHint {
  param([string]$ConfigPath)
  $localName = "部署配置.local.json"
  if ($ConfigPath) {
    $localName = [IO.Path]::GetFileNameWithoutExtension($ConfigPath) + ".local.json"
  }
  $lines = @(
    "可通过以下任一方式为本机动态配置 SSH 私钥：",
    "  1) 默认放在本机用户目录 ~/.ssh/wechat_edu_deploy",
    "  2) 设置环境变量 WECHAT_EDU_SSH_KEY=<私钥路径>",
    "  3) 在 config\ 下新建本机覆盖文件 $localName，例如 { `"server`": { `"keyFile`": `"~/.ssh/你的私钥`" } }",
    "  keyFile 支持 ~ 和 %环境变量% 展开；也可直接修改 config\部署配置.json 的 server.keyFile。"
  )
  return ($lines -join [Environment]::NewLine)
}
