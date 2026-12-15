# Proves the in-app update end to end on a real Windows machine: install an older build, hand the
# newer installer to the same detached updater the update banner uses, and assert that the app comes
# back at the new version - and that update.log says what happened when it does not.
# Run by .github/workflows/quality.yml (windows-devices).
param(
  [Parameter(Mandatory = $true)][string]$FromInstaller,
  [Parameter(Mandatory = $true)][string]$ToInstaller,
  [Parameter(Mandatory = $true)][string]$ExpectVersion
)

$ErrorActionPreference = 'Stop'
trap { Write-Host "VERIFY FAILED: $($_.Exception.Message)"; Write-Host $_.ScriptStackTrace; Show-Logs; exit 1 }

$appDir = Join-Path $env:LOCALAPPDATA 'Programs\GymEG'
$appExe = Join-Path $appDir 'GymOS.exe'
$dataDir = Join-Path $env:LOCALAPPDATA 'GymOS'
$updateLog = Join-Path $dataDir 'update.log'
$installLog = Join-Path $dataDir 'install.log'

function Show-Logs {
  Write-Host '--- update.log ---'
  if (Test-Path -LiteralPath $updateLog) { Get-Content -LiteralPath $updateLog -Tail 60 } else { Write-Host '(missing)' }
  Write-Host '--- install.log ---'
  if (Test-Path -LiteralPath $installLog) { Get-Content -LiteralPath $installLog -Tail 60 } else { Write-Host '(missing)' }
}

function Get-AppVersion {
  if (-not (Test-Path -LiteralPath $appExe)) { return 'missing' }
  (Get-Item -LiteralPath $appExe).VersionInfo.ProductVersion
}

Write-Host "Installing the older build: $FromInstaller"
$install = Start-Process -FilePath $FromInstaller -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART' -PassThru -Wait
if ($install.ExitCode -ne 0) { throw "the older installer exited $($install.ExitCode)" }
if (-not (Test-Path -LiteralPath $appExe)) { throw "the app is not installed at $appExe" }
$before = Get-AppVersion
Write-Host "Installed version: $before"

if (Test-Path -LiteralPath $updateLog) { Remove-Item -LiteralPath $updateLog -Force }

Write-Host "Handing $ToInstaller to the detached updater"
$app = Start-Process -FilePath $appExe -ArgumentList '--apply-update', $ToInstaller -PassThru
if (-not $app.WaitForExit(60000)) { throw 'the app did not exit after handing over the update' }

$deadline = (Get-Date).AddMinutes(3)
while ((Get-Date) -lt $deadline) {
  if ((Test-Path -LiteralPath $updateLog) -and (Select-String -LiteralPath $updateLog -Pattern 'installer exit code=' -Quiet)) { break }
  Start-Sleep -Seconds 2
}

$log = if (Test-Path -LiteralPath $updateLog) { Get-Content -LiteralPath $updateLog -Raw } else { '' }
if ($log -notmatch 'updater started for pid=') { throw 'the updater never wrote its first line' }
if ($log -notmatch 'the app has exited; running the installer') { throw 'the updater never saw the app exit' }
if ($log -notmatch 'installer exit code=') { throw 'the installer result was never recorded' }
if ($log -notmatch 'relaunching the app') { throw 'the app was not relaunched' }

$after = Get-AppVersion
Write-Host "Version after the update: $after"
if ($after -ne $ExpectVersion) { throw "the app came back at $after, not $ExpectVersion" }

Write-Host 'UPDATE VERIFIED: the app updated itself and came back at the new version'
Show-Logs
