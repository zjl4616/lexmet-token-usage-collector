param(
  [string]$PairCode,
  [switch]$Personal,
  [switch]$RepairAntigravity,
  [switch]$Antigravity,
  [switch]$AntigravityOnly,
  [switch]$NoAntigravity,
  [string]$AntigravityT3Profile,
  [string]$AntigravitySince
)

$ErrorActionPreference = "Stop"
Write-Host 'LexMet: signed updates default to on. To disable, run token-usage.cmd auto-update off in the app folder.'
$AssetBase = "https://www.lexmet.com/collector"
$DataDir = if ($env:TOKEN_USAGE_DATA_DIR) { $env:TOKEN_USAGE_DATA_DIR } else { Join-Path $env:LOCALAPPDATA "TokenUsage" }
$InstallDir = Join-Path $DataDir "app"
$CollectorSha256 = "563d7cfe7975e6452fb691af26d892315f7cad86adde097e107afdcd79998d6a"
$AllowedAssetUrls = @(
  "$AssetBase/token-usage-collector.mjs",
  "$AssetBase/token-usage-collector.mjs.sha256"
)

if ($RepairAntigravity -and $PairCode) {
  throw "Use -RepairAntigravity for the existing pairing or -PairCode for a new pairing."
}
if (-not $RepairAntigravity -and [string]::IsNullOrWhiteSpace($PairCode)) {
  throw "Pairing code required. Get a code from the LexMet website or use -RepairAntigravity."
}
if ($NoAntigravity -and ($RepairAntigravity -or $Antigravity -or $AntigravityOnly -or $AntigravityT3Profile -or $AntigravitySince)) {
  throw "Use -NoAntigravity on its own to turn off Antigravity for this pairing."
}
foreach ($Name in @("AntigravityT3Profile", "AntigravitySince")) {
  if ($PSBoundParameters.ContainsKey($Name) -and [string]::IsNullOrWhiteSpace($PSBoundParameters[$Name])) {
    throw "Missing value for -$Name."
  }
}

Add-Type -AssemblyName System.Net.Http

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
    $Response.EnsureSuccessStatusCode() | Out-Null
    $Bytes = $Response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
    [System.IO.File]::WriteAllBytes($OutFile, $Bytes)
  } finally {
    $Client.Dispose()
    $Handler.Dispose()
  }
}

function Find-BootstrapNode {
  $Candidates = @((Get-Command node.exe -CommandType Application -All -ErrorAction SilentlyContinue).Source)
  foreach ($Directory in @($env:NVM_SYMLINK, $env:FNM_MULTISHELL_PATH)) {
    if ($Directory) { $Candidates += Join-Path $Directory "node.exe" }
  }
  foreach ($Directory in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
    if ($Directory) { $Candidates += Join-Path $Directory "nodejs\node.exe" }
  }
  if ($env:LOCALAPPDATA) {
    $Candidates += Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe"
  }
  if ($env:NVM_HOME -and (Test-Path -LiteralPath $env:NVM_HOME -PathType Container)) {
    $Candidates += @(Get-ChildItem -LiteralPath $env:NVM_HOME -Directory |
      Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName "node.exe" })
  }
  foreach ($Candidate in ($Candidates | Select-Object -Unique)) {
    if ($Candidate -and (Test-Path -LiteralPath $Candidate -PathType Leaf)) {
      $Major = & $Candidate -p "Number(process.versions.node.split('.')[0])"
      if ($LASTEXITCODE -eq 0 -and $Major -match '^\d+$' -and [int]$Major -ge 18) {
        return $Candidate
      }
    }
  }
  throw "Install Node.js 18 or newer before running this installer."
}

function Install-VerifiedFile {
  param([string]$Source, [string]$Target)
  if (Test-Path -LiteralPath $Target -PathType Leaf) {
    [System.IO.File]::Replace($Source, $Target, "$Source.previous", $true)
  } else {
    [System.IO.File]::Move($Source, $Target)
  }
}

$NodeBin = Find-BootstrapNode
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$StageDir = Join-Path $InstallDir (".install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $StageDir | Out-Null
$Collector = Join-Path $InstallDir "token-usage-collector.mjs"
$StagedCollector = Join-Path $StageDir "token-usage-collector.mjs"
$PreviousOutputEncoding = [Console]::OutputEncoding
try {
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  Get-ExactHttpsFile "$AssetBase/token-usage-collector.mjs" $StagedCollector
  Get-ExactHttpsFile "$AssetBase/token-usage-collector.mjs.sha256" "$StagedCollector.sha256"

  $PublishedExpected = ((Get-Content -LiteralPath "$StagedCollector.sha256" -Raw).Trim() -split "\s+")[0].ToLowerInvariant()
  $Actual = (Get-FileHash -LiteralPath $StagedCollector -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($PublishedExpected -ne $CollectorSha256) {
    throw "Published collector checksum mismatch. Installation stopped."
  }
  if ($CollectorSha256 -ne $Actual) {
    throw "Collector checksum verification failed. Installation stopped."
  }

  $RuntimeArgs = @("resolve-runtime")
  if ($Personal) {
    $RuntimeArgs += "--personal"
  } elseif ($NoAntigravity) {
    $RuntimeArgs += "--no-antigravity"
  } elseif ($RepairAntigravity -or $Antigravity -or $AntigravityOnly -or $AntigravityT3Profile) {
    $RuntimeArgs += "--antigravity"
  }
  $SelectedNode = & $NodeBin $StagedCollector @RuntimeArgs
  if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($SelectedNode)) {
    throw "Could not select a local Node.js runtime."
  }
  $NodeBin = $SelectedNode

  $ActionArgs = @("repair-antigravity")
  if (-not $RepairAntigravity) {
    $ActionArgs = @("pair", "--code", $PairCode)
    if ($Personal) { $ActionArgs += "--personal" }
  }
  if ($Antigravity) {
    $ActionArgs += "--antigravity"
  }
  if ($AntigravityOnly) {
    $ActionArgs += "--antigravity-only"
  }
  if ($NoAntigravity) {
    $ActionArgs += "--no-antigravity"
  }
  if ($AntigravityT3Profile) {
    $ActionArgs += @("--antigravity-t3-profile", $AntigravityT3Profile)
  }
  if ($AntigravitySince) {
    $ActionArgs += @("--antigravity-since", $AntigravitySince)
  }

  if ($RepairAntigravity) {
    & $NodeBin $StagedCollector @ActionArgs "--check"
    if ($LASTEXITCODE -ne 0) {
      throw "Existing pairing or Antigravity options could not be verified."
    }
  }
  Install-VerifiedFile $StagedCollector $Collector
  Install-VerifiedFile "$StagedCollector.sha256" "$Collector.sha256"
  & $NodeBin $Collector @ActionArgs
  if (-not $RepairAntigravity) {
    if ($LASTEXITCODE -ne 0) { throw "Device pairing failed." }
    & $NodeBin $Collector finish-install
  }
  if ($LASTEXITCODE -eq 2) {
    throw "Collector installed. Initial sync is incomplete. See the status above. The background task will retry."
  }
  if ($LASTEXITCODE -ne 0) {
    throw "Collector setup failed. See the status above."
  }
} finally {
  [Console]::OutputEncoding = $PreviousOutputEncoding
  Remove-Item -LiteralPath $StageDir -Recurse -Force
}
