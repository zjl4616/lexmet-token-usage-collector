param(
  [Parameter(Mandatory = $true)]
  [string]$PairCode
)

$ErrorActionPreference = "Stop"
$AssetBase = "https://www.lexmet.com/collector"
$InstallDir = Join-Path $env:LOCALAPPDATA "TokenUsage\app"
$CollectorSha256 = "fefeba62122aeb29c888496c0196e7a8e44428c96e3b7ead9e7df66d83c617fb"
$AllowedAssetUrls = @(
  "$AssetBase/token-usage-collector.mjs",
  "$AssetBase/token-usage-collector.mjs.sha256"
)

Add-Type -AssemblyName System.Net.Http
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

function Get-ExactHttpsFile {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Url,
    [Parameter(Mandatory = $true)]
    [string]$OutFile
  )
  if ($AllowedAssetUrls -notcontains $Url) {
    throw "Download URL is outside the fixed allowlist. Installation stopped."
  }
  $Handler = [System.Net.Http.HttpClientHandler]::new()
  $Handler.AllowAutoRedirect = $false
  $Client = [System.Net.Http.HttpClient]::new($Handler)
  try {
    $Response = $Client.GetAsync($Url).GetAwaiter().GetResult()
    if ([int]$Response.StatusCode -ge 300 -and [int]$Response.StatusCode -lt 400) {
      throw "Download redirect detected. Installation stopped."
    }
    $Response.EnsureSuccessStatusCode()
    $Bytes = $Response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
    [System.IO.File]::WriteAllBytes($OutFile, $Bytes)
  } finally {
    $Client.Dispose()
    $Handler.Dispose()
  }
}

$NodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $NodeCommand) {
  throw "Node.js 18 or newer must already be installed. This installer will not download Node.js."
}
$NodeBin = $NodeCommand.Source
$Major = [int](& $NodeBin -p "Number(process.versions.node.split('.')[0])")
if ($Major -lt 18) {
  throw "The installed Node.js version is too old. Node.js 18 or newer is required."
}

$Collector = Join-Path $InstallDir "token-usage-collector.mjs"
$Checksum = "$Collector.sha256"
Get-ExactHttpsFile "$AssetBase/token-usage-collector.mjs" $Collector
Get-ExactHttpsFile "$AssetBase/token-usage-collector.mjs.sha256" $Checksum

$PublishedExpected = ((Get-Content $Checksum -Raw).Trim() -split "\s+")[0].ToLowerInvariant()
$Actual = (Get-FileHash $Collector -Algorithm SHA256).Hash.ToLowerInvariant()
if ($PublishedExpected -ne $CollectorSha256) {
  throw "Published collector checksum mismatch. Installation stopped."
}
if ($CollectorSha256 -ne $Actual) {
  throw "Collector checksum verification failed. Installation stopped."
}

$Cli = Join-Path $InstallDir "token-usage.cmd"
$CliNode = "node"
$CliCollector = "%LOCALAPPDATA%\TokenUsage\app\token-usage-collector.mjs"
$CliContent = "@echo off`r`n`"$CliNode`" `"$CliCollector`" %*`r`n"
Set-Content -Path $Cli -Value $CliContent -Encoding ASCII

& $NodeBin $Collector pair --code $PairCode
& $NodeBin $Collector service install
& $NodeBin $Collector run --once
& $NodeBin $Collector status
Write-Host "Management command: & `"$Cli`" status"
