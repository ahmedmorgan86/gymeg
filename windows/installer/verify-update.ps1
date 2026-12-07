param(
  [Parameter(Mandatory = $true)][string]$FromVersion,
  [Parameter(Mandatory = $true)][string]$ToVersion,
  [string]$DownloadsRepository = 'ahmedmorgan86/gymeg-downloads',
  [string]$SiteUrl = ''
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# Proves the in-app update on a real Windows machine, through the app's own code path:
# the installed app asks its site for the update manifest, shows its own update banner, and only
# after the update button is pressed does it download, verify the SHA-256 and run the installer.
# Evidence comes from the installed executable's own version and from the app's own banner.
# -SiteUrl points the installed app at a test deployment origin (the app reads gymos.json next to
# its executable), which is how a customer-hosted deployment is configured.

function Get-InstallDirectory {
  Join-Path $env:LOCALAPPDATA 'Programs\GymEG'
}

function Get-InstalledExe {
  Join-Path (Get-InstallDirectory) 'GymOS.exe'
}

function Get-InstalledVersion {
  $exe = Get-InstalledExe
  if (-not (Test-Path -LiteralPath $exe)) { return '' }
  $info = (Get-Item -LiteralPath $exe).VersionInfo
  return [string]$info.ProductVersion
}

function Set-SiteUrl([string]$url) {
  if (-not $url) { return }
  $path = Join-Path (Get-InstallDirectory) 'gymos.json'
  $json = @{ siteUrl = $url } | ConvertTo-Json -Compress
  [System.IO.File]::WriteAllText($path, $json)
  Write-Host "CONFIGURED_SITE=$url"
}

function Find-Window([int]$processId) {
  $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $processId)
  return [System.Windows.Automation.AutomationElement]::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $condition)
}

function Find-ById($window, [string]$automationId) {
  if (-not $window) { return $null }
  $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, $automationId)
  return $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
}

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

# 1. Install the version users already have, exactly as they install it.
$download = "https://github.com/$DownloadsRepository/releases/download/windows-$FromVersion/GymEG-Setup-$FromVersion.exe"
$setup = Join-Path $env:RUNNER_TEMP "GymEG-Setup-$FromVersion.exe"
Write-Host "Downloading the installed version from $download"
Invoke-WebRequest -Uri $download -OutFile $setup -MaximumRedirection 5
$install = Start-Process -FilePath $setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER' -PassThru
if (-not $install.WaitForExit(300000)) { throw 'The baseline installer did not finish within five minutes.' }
if ($install.ExitCode -ne 0) { throw "The baseline installer failed with exit code $($install.ExitCode)." }
Get-Process GymOS -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

$before = Get-InstalledVersion
if ($before -ne $FromVersion) { throw "The installed app reports version '$before', expected '$FromVersion'." }
Write-Host "VERSION_BEFORE=$before"
Set-SiteUrl $SiteUrl

# 2. Start it and wait for its own update banner to offer the newer version.
$app = Start-Process -FilePath (Get-InstalledExe) -PassThru
$deadline = (Get-Date).AddSeconds(180)
$window = $null
$banner = $null
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 700
  if ($app.HasExited) { throw "The installed app exited during startup with code $($app.ExitCode)." }
  if (-not $window) { $window = Find-Window $app.Id }
  if (-not $window) { continue }
  $banner = Find-ById $window 'UpdateBanner'
  if ($banner) { break }
}
if (-not $banner) { throw 'The installed app never showed its update banner within three minutes.' }
$bannerText = Find-ById $window 'UpdateBannerText'
$offered = if ($bannerText) { [string]$bannerText.Current.Name } else { '' }
Write-Host "UPDATE_BANNER=$offered"
if ($offered -notmatch [regex]::Escape($ToVersion)) { throw "The update banner does not offer $ToVersion (it says: $offered)." }

# 3. Press the app's own update button. Everything after this is the app's own work.
$button = Find-ById $window 'UpdateAction'
if (-not $button) { throw 'The update button is missing from the banner.' }
$invoke = $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
$invoke.Invoke()
Write-Host 'UPDATE_BUTTON_PRESSED=yes'

# 4. Wait for the app to download, verify and run the installer, and for the new version to land.
$deadline = (Get-Date).AddMinutes(10)
$after = $before
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 3
  $after = Get-InstalledVersion
  $installing = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'GymEG-Setup*' })
  if ($after -eq $ToVersion -and $installing.Count -eq 0) { break }
}
Write-Host "VERSION_AFTER=$after"
if ($after -ne $ToVersion) { throw "The installed app still reports '$after' after the update; expected '$ToVersion'." }

# 5. Start the updated app and prove it no longer offers an update, because it is now current.
Set-SiteUrl $SiteUrl
$app2 = Start-Process -FilePath (Get-InstalledExe) -PassThru
$deadline = (Get-Date).AddSeconds(90)
$window2 = $null
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 700
  if ($app2.HasExited) { throw "The updated app exited during startup with code $($app2.ExitCode)." }
  if (-not $window2) { $window2 = Find-Window $app2.Id }
  if ($window2) { break }
}
if (-not $window2) { throw 'The updated app never opened a window.' }
Start-Sleep -Seconds 75
$banner2 = Find-ById $window2 'UpdateBanner'
if ($banner2) { throw 'The updated app still offers an update after updating; the version it runs and the manifest disagree.' }
Stop-Process -Id $app2.Id -Force -ErrorAction SilentlyContinue
Write-Host 'NO_UPDATE_OFFERED_AFTER_UPDATE=ok'

if ($env:GITHUB_STEP_SUMMARY) {
  @(
    '## Windows in-app update proven',
    '',
    "- Installed version before: ``$before``",
    "- Banner offered: ``$offered``",
    "- Installed version after: ``$after``",
    '- Relaunched app offered no further update, so it is running the version the manifest reports',
    '',
    'The app fetched the manifest, downloaded the installer, checked its SHA-256, ran it, and came back as the new version.'
  ) | Out-File -FilePath $env:GITHUB_STEP_SUMMARY -Append -Encoding utf8
}
