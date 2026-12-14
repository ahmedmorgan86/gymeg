param(
  [Parameter(Mandatory = $true)][string]$FromVersion,
  [Parameter(Mandatory = $true)][string]$ToVersion,
  [string]$DownloadsRepository = 'ahmedmorgan86/gymeg-downloads',
  [string]$SiteUrl = '',
  [string]$FeedDirectory = '',
  [string]$BaselineInstaller = ''
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$script:FeedServer = $null
trap { Write-Host "VERIFY FAILED: $($_.Exception.Message)"; Write-Host $_.ScriptStackTrace; if ($script:FeedServer) { Stop-Process -Id $script:FeedServer.Id -Force -ErrorAction SilentlyContinue }; exit 1 }

# Proves the Windows app's own in-app update on a real installed copy, in two passes.
#
# 1. Failure path: the feed offers the newer version with a manifest that describes the real
#    installer (right version, right size, right SHA-256) but the URL serves a truncated download.
#    The app must refuse to run it, say so in its own banner, and leave the install already on the
#    machine untouched and still open.
# 2. Success path: the feed then serves the real installer. The app must find it, show its banner,
#    download it, verify the SHA-256, run the installer through its own update button, and come back
#    as the new version, with the version read from the app that is actually running afterwards.
#
# Evidence comes from the installed executable, the running process, the Apps & features entry and
# the app's own banner, never from a file this test wrote itself.
# -SiteUrl points the installed app at a test deployment origin (the app reads gymos.json next to
# its executable), which is how a customer-hosted deployment is configured.
# -FeedDirectory is the directory the test feed serves; the script switches the manifest it serves
# between the two passes.

function Get-InstallDirectory { return (Join-Path $env:LOCALAPPDATA 'Programs\GymEG') }
function Get-InstalledExe { return (Join-Path (Get-InstallDirectory) 'GymOS.exe') }

function Format-Version([string]$raw) {
  if ($raw -match '^\s*v?(\d+)\.(\d+)\.(\d+)') { return "$($Matches[1]).$($Matches[2]).$($Matches[3])" }
  return $raw.Trim()
}

function Get-FileVersion([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) { return '' }
  $info = (Get-Item -LiteralPath $path).VersionInfo
  $raw = [string]$info.FileVersion
  if (-not $raw) { $raw = [string]$info.ProductVersion }
  return (Format-Version $raw)
}

function Get-InstalledVersion { return (Get-FileVersion (Get-InstalledExe)) }

function Get-RunningVersion($process) {
  if (-not $process) { return '' }
  try {
    $process.Refresh()
    return (Format-Version ([string]$process.MainModule.FileVersionInfo.FileVersion))
  } catch {
    return ''
  }
}

function Get-UninstallVersion {
  $keys = @(
    Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue
    Get-ItemProperty 'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue
  )
  $entry = $keys | Where-Object { $_.DisplayName -eq 'GymEG' } | Select-Object -First 1
  if (-not $entry) { return '' }
  return (Format-Version ([string]$entry.DisplayVersion))
}

function Set-SiteUrl([string]$url) {
  if (-not $url) { return }
  $path = Join-Path (Get-InstallDirectory) 'gymos.json'
  $json = @{ siteUrl = $url } | ConvertTo-Json -Compress
  [System.IO.File]::WriteAllText($path, $json)
  Write-Host "CONFIGURED_SITE=$url"
}

function Use-Manifest([string]$kind) {
  if (-not $FeedDirectory) { throw 'The feed directory is required to switch the manifest the feed offers.' }
  $latest = Join-Path $FeedDirectory 'api\windows\latest'
  $source = Join-Path $FeedDirectory "api\windows\latest.$kind"
  if (-not (Test-Path -LiteralPath $source)) { throw "The test feed has no '$kind' manifest at $source." }
  Copy-Item -LiteralPath $source -Destination $latest -Force
  if (-not $SiteUrl) { return }
  $served = Invoke-RestMethod -Uri "$($SiteUrl.TrimEnd('/'))/api/windows/latest" -TimeoutSec 60
  Write-Host "FEED_OFFERS=$($served.version) url=$($served.url) sha256=$($served.sha256) size=$($served.size)"
}

function Stop-App {
  Get-Process -Name 'GymOS' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
}

function Get-InstallerProcesses {
  return @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'GymEG-Setup*' })
}

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

function Find-Window([int]$processId) {
  try {
    $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $processId)
    return [System.Windows.Automation.AutomationElement]::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $condition)
  } catch {
    return $null
  }
}

function Find-ById($window, [string]$automationId) {
  if (-not $window) { return $null }
  try {
    $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, $automationId)
    return $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
  } catch {
    return $null
  }
}

# The banner is a WPF Border, which has no automation peer of its own, so the proof keys off the
# button and the text block inside it. Both are also found by label when the automation id is not
# exposed, so a WPF change cannot quietly turn this check into a no-op.
function Get-UpdateButton($window) {
  if (-not $window) { return $null }
  $byId = Find-ById $window 'UpdateAction'
  if ($byId) { return $byId }
  try {
    $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    $buttons = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
    foreach ($button in $buttons) {
      $name = [string]$button.Current.Name
      if ($name -match 'تحديث') { return $button }
    }
  } catch {
    return $null
  }
  return $null
}

function Get-UpdateText($window) {
  $element = Find-ById $window 'UpdateBannerText'
  if ($element) {
    try { return [string]$element.Current.Name } catch { return '' }
  }
  return ''
}

function Show-UpdateLog {
  $log = Join-Path $env:LOCALAPPDATA 'GymOS\update.log'
  if (-not (Test-Path -LiteralPath $log)) { Write-Host 'UPDATE LOG: the app wrote none'; return }
  Write-Host 'UPDATE LOG (the app''s own record of its checks):'
  Get-Content -LiteralPath $log | ForEach-Object { Write-Host "  $_" }
}

function Write-UiTree($window, [int]$max = 60) {
  if (-not $window) { Write-Host 'UI TREE: no window'; return }
  try {
    Write-Host "UI TREE for window '$([string]$window.Current.Name)' (class $([string]$window.Current.ClassName))"
    $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    $child = $walker.GetFirstChild($window)
    $count = 0
    while ($child -and $count -lt $max) {
      $count++
      try {
        Write-Host ("  UI id='{0}' type='{1}' name='{2}' offscreen={3}" -f $child.Current.AutomationId, $child.Current.ControlType.ProgrammaticName, $child.Current.Name, $child.Current.IsOffscreen)
      } catch { Write-Host '  UI <element went away>' }
      $child = $walker.GetNextSibling($child)
    }
    Write-Host "UI TREE: listed $count children"
  } catch {
    Write-Host "UI TREE: failed to read the tree: $($_.Exception.Message)"
  }
}

function Wait-ForWindow($process, [int]$seconds = 180) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 700
    if ($process.HasExited) { throw "The installed app exited during startup with code $($process.ExitCode)." }
    $window = Find-Window $process.Id
    if ($window) { return $window }
  }
  throw 'The installed app never opened a window.'
}

function Wait-ForUpdateOffer($window, [string]$version, [int]$seconds = 180) {
  $deadline = (Get-Date).AddSeconds($seconds)
  $last = ''
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 700
    $button = Get-UpdateButton $window
    if ($button) {
      $text = Get-UpdateText $window
      if ($text) { $last = $text }
      if ($text -match [regex]::Escape($version)) { return @{ Button = $button; Text = $text } }
    }
  }
  Write-Host "UPDATE_OFFER_MISSING after $seconds s; last banner text was '$last'"
  Write-UiTree $window
  Show-UpdateLog
  throw "The installed app never offered $version in its update banner (last banner text: '$last')."
}

function Invoke-UpdateButton($button) {
  $pattern = $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
  $pattern.Invoke()
}

function Wait-ForBannerText($window, [string]$pattern, [int]$seconds = 300) {
  $deadline = (Get-Date).AddSeconds($seconds)
  $last = ''
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 700
    $text = Get-UpdateText $window
    if ($text) { $last = $text }
    if ($text -match $pattern) { return $text }
  }
  return $last
}

Stop-App

# 0. The feed server runs inside this step: GitHub kills a step's child processes when the step ends,
#    so a server started in an earlier step is gone by the time the app asks for the manifest.
if ($FeedDirectory) {
  $answers = $false
  try { $null = Invoke-WebRequest 'http://127.0.0.1:8080/index.html' -TimeoutSec 2 -ErrorAction Stop; $answers = $true } catch { }
  if (-not $answers) {
    $logs = Join-Path $env:RUNNER_TEMP 'feed-logs'
    New-Item -ItemType Directory -Force -Path $logs | Out-Null
    $serve = Join-Path $PSScriptRoot 'test-feed.py'
    if (-not (Test-Path -LiteralPath $serve)) { throw "The feed server script is missing at $serve." }
    Write-Host 'starting the feed server inside this step'
    $script:FeedServer = Start-Process -FilePath 'python' -ArgumentList @($serve, $FeedDirectory, '8080') -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'feed.out.log') -RedirectStandardError (Join-Path $logs 'feed.err.log')
    foreach ($attempt in 1..15) {
      Start-Sleep -Seconds 1
      try { $null = Invoke-WebRequest 'http://127.0.0.1:8080/index.html' -TimeoutSec 2 -ErrorAction Stop; $answers = $true; break } catch { }
    }
    if (-not $answers) {
      Get-Content (Join-Path $logs 'feed.out.log'), (Join-Path $logs 'feed.err.log') -ErrorAction SilentlyContinue
      throw 'The feed server never answered on loopback.'
    }
    Write-Host 'FEED_SERVER=started'
  }
}

# 1. Install the build users already have, exactly as they install it.
if ($BaselineInstaller) {
  # Built from the same source at the older version number: the published asset predates the loopback
  # exception this proof needs, so it could not be pointed at the test origin at all.
  $setup = $BaselineInstaller
  if (-not (Test-Path -LiteralPath $setup)) { throw "The baseline installer is missing at $setup." }
  Write-Host "Installing the baseline build from $setup"
} else {
  $download = "https://github.com/$DownloadsRepository/releases/download/windows-$FromVersion/GymEG-Setup-$FromVersion.exe"
  $setup = Join-Path $env:RUNNER_TEMP "GymEG-Setup-$FromVersion.exe"
  Write-Host "Downloading the installed version from $download"
  Invoke-WebRequest -Uri $download -OutFile $setup -MaximumRedirection 5
}
$install = Start-Process -FilePath $setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER', '/NOLAUNCH=1' -PassThru
if (-not $install.WaitForExit(300000)) { throw 'The baseline installer did not finish within five minutes.' }
if ($install.ExitCode -ne 0) { throw "The baseline installer failed with exit code $($install.ExitCode)." }
Stop-App
$before = Get-InstalledVersion
if ($before -ne $FromVersion) { throw "The installed app reports version '$before', expected '$FromVersion'." }
Write-Host "VERSION_BEFORE=$before"
Write-Host "UNINSTALL_ENTRY_BEFORE=$(Get-UninstallVersion)"
Set-SiteUrl $SiteUrl

# 2. Failure path: the manifest is honest about the real installer, but the URL serves a truncated
#    download. The app has to reject it and keep working on the version it already has.
Use-Manifest 'bad'
$app = Start-Process -FilePath (Get-InstalledExe) -PassThru
$window = Wait-ForWindow $app
$offer = Wait-ForUpdateOffer $window $ToVersion
Write-Host "DAMAGED_UPDATE_OFFERED=$($offer.Text)"
Invoke-UpdateButton $offer.Button
Write-Host 'DAMAGED_UPDATE_BUTTON_PRESSED=yes'
$failureText = Wait-ForBannerText $window 'تعذر|downloads/windows' 300
Write-Host "UPDATE_FAILURE_MESSAGE=$failureText"
if ($failureText -notmatch 'تعذر|downloads/windows') { throw "The app did not report the damaged update as failed (banner says: '$failureText')." }
if ($app.HasExited) { throw 'The app exited after a rejected update instead of staying open on the old version.' }
$afterRejected = Get-InstalledVersion
Write-Host "VERSION_AFTER_REJECTED_UPDATE=$afterRejected"
if ($afterRejected -ne $FromVersion) { throw "A rejected update changed the installed version to '$afterRejected'." }
$window = Find-Window $app.Id
if (-not $window) { throw 'The app lost its window after the rejected update.' }
if (@(Get-InstallerProcesses).Count -ne 0) { throw 'An installer was left running after a rejected update.' }
if ((Get-RunningVersion $app) -ne $FromVersion) { throw "The app still running reports '$((Get-RunningVersion $app))' after the rejected update, expected '$FromVersion'." }
Write-Host 'REJECTED_UPDATE_LEFT_OLD_INSTALL_WORKING=ok'
Stop-App

# 3. Success path: the feed now serves the real installer.
Use-Manifest 'good'
$app = Start-Process -FilePath (Get-InstalledExe) -PassThru
$window = Wait-ForWindow $app
$offer = Wait-ForUpdateOffer $window $ToVersion
Write-Host "UPDATE_BANNER=$($offer.Text)"
Invoke-UpdateButton $offer.Button
Write-Host 'UPDATE_BUTTON_PRESSED=yes'

# 4. The app downloads, verifies, runs the installer, and the installer starts the new build.
$deadline = (Get-Date).AddMinutes(10)
$after = $before
$relaunched = $null
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 3
  $after = Get-InstalledVersion
  $running = @(Get-Process -Name 'GymOS' -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $app.Id })
  if ($after -eq $ToVersion -and @(Get-InstallerProcesses).Count -eq 0 -and $running.Count -gt 0) {
    $relaunched = $running[0]
    break
  }
}
Write-Host "VERSION_AFTER=$after"
if ($after -ne $ToVersion) { throw "The installed app still reports '$after' after the update; expected '$ToVersion'." }
if (-not $relaunched) { throw 'The installer finished but did not start the updated app again.' }
$runningVersion = Get-RunningVersion $relaunched
$deadline = (Get-Date).AddSeconds(60)
while (-not $runningVersion -and (Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 2
  $runningVersion = Get-RunningVersion $relaunched
}
Write-Host "RUNNING_APP_VERSION=$runningVersion"
if ($runningVersion -ne $ToVersion) { throw "The app the installer started reports version '$runningVersion', expected '$ToVersion'." }
Write-Host "UNINSTALL_ENTRY_AFTER=$(Get-UninstallVersion)"

# 5. The app that is now running must not offer an update, because it is current. Point it back at
#    the test feed first: the installer writes its own gymos.json, so the updated app would otherwise
#    talk to the live site.
Stop-App
Set-SiteUrl $SiteUrl
$app2 = Start-Process -FilePath (Get-InstalledExe) -PassThru
$window2 = Wait-ForWindow $app2
Start-Sleep -Seconds 75
if (Get-UpdateButton $window2) {
  throw 'The updated app still offers an update; the version it runs and the manifest disagree.'
}
$app2Version = Get-RunningVersion $app2
Write-Host "CURRENT_APP_VERSION=$app2Version"
if ($app2Version -ne $ToVersion) { throw "The app running after the update reports '$app2Version', expected '$ToVersion'." }
if ($app2.HasExited) { throw 'The updated app exited while it was being checked.' }
Stop-App
Write-Host 'NO_UPDATE_OFFERED_AFTER_UPDATE=ok'
if ($script:FeedServer) { Stop-Process -Id $script:FeedServer.Id -Force -ErrorAction SilentlyContinue; $script:FeedServer = $null }

if ($env:GITHUB_STEP_SUMMARY) {
  @(
    '## Windows in-app update proven',
    '',
    "- Installed version before: ``$before``",
    "- Damaged update offered: ``$($offer.Text)`` and refused, banner said: ``$failureText``",
    "- Version after the refused update: ``$afterRejected`` (unchanged, app still open)",
    "- Banner offered: ``$($offer.Text)``",
    "- Installed version after: ``$after``",
    "- Version read from the running app: ``$runningVersion``",
    "- Relaunched app offered no further update, so it is running the version the manifest reports",
    '',
    'The app fetched the manifest, refused a download whose SHA-256 did not match, then downloaded the real installer, checked its SHA-256, ran it, and came back as the new version.'
  ) | Out-File -FilePath $env:GITHUB_STEP_SUMMARY -Append -Encoding utf8
}
