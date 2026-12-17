# 微课学堂 · SSH/数据库配置动态解析（06-tools 各脚本共用）
# 加载顺序：仓库配置 json -> 本机覆盖文件 <配置名>.local.json（已 gitignore）-> 环境变量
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

function Get-WechatEduSshConfig {
  param([Parameter(Mandatory = $true)][string]$ConfigPath)
  if (-not (Test-Path -LiteralPath $ConfigPath)) { throw "找不到配置：$ConfigPath" }
  $cfg = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $localPath = Get-WechatEduLocalConfigPath $ConfigPath
  if (Test-Path -LiteralPath $localPath) {
    $override = Get-Content -LiteralPath $localPath -Raw -Encoding UTF8 | ConvertFrom-Json
    Merge-WechatEduConfigNode $cfg $override
  }
  $envMap = @{
    "WECHAT_EDU_SSH_HOST" = "host"
    "WECHAT_EDU_SSH_USER" = "user"
    "WECHAT_EDU_SSH_PORT" = "port"
    "WECHAT_EDU_SSH_KEY"  = "keyFile"
  }
  foreach ($envName in $envMap.Keys) {
    $val = [Environment]::GetEnvironmentVariable($envName)
    if (-not [string]::IsNullOrWhiteSpace($val)) {
      $field = $envMap[$envName]
      if ($field -eq "port") { $cfg.port = [int]$val } else { $cfg.$field = $val }
    }
  }
  return $cfg
}

function Resolve-WechatEduSshKeyPath {
  param($Config, [string]$ConfigDir)
  $raw = [string]$Config.keyFile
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

function Get-WechatEduSshKeyHint {
  param([string]$ConfigPath)
  $localName = "02-服务器升级配置.local.json"
  if ($ConfigPath) {
    $localName = [IO.Path]::GetFileNameWithoutExtension($ConfigPath) + ".local.json"
  }
  $lines = @(
    "可通过以下任一方式为本机动态配置 SSH 私钥：",
    "  1) 默认放在本机用户目录 ~/.ssh/wechat_edu_deploy",
    "  2) 设置环境变量 WECHAT_EDU_SSH_KEY=<私钥路径>",
    "  3) 新建本机覆盖文件（已 gitignore）：$localName，例如 { `"keyFile`": `"C:/Users/你的用户名/.ssh/你的私钥`" }",
    "  keyFile 支持 ~ 和 %环境变量% 展开。"
  )
  return ($lines -join [Environment]::NewLine)
}

function Set-WechatEduLocalKeyFile {
  param([Parameter(Mandatory = $true)][string]$ConfigPath, [Parameter(Mandatory = $true)][string]$KeyFile)
  $localPath = Get-WechatEduLocalConfigPath $ConfigPath
  $obj = $null
  if (Test-Path -LiteralPath $localPath) {
    $obj = Get-Content -LiteralPath $localPath -Raw -Encoding UTF8 | ConvertFrom-Json
  }
  if ($null -eq $obj) { $obj = [pscustomobject]@{} }
  if ($obj.PSObject.Properties["keyFile"]) { $obj.keyFile = $KeyFile }
  else { $obj | Add-Member -NotePropertyName "keyFile" -NotePropertyValue $KeyFile }
  $json = $obj | ConvertTo-Json -Depth 10
  [IO.File]::WriteAllText($localPath, $json, (New-Object Text.UTF8Encoding $false))
  return $localPath
}
