# Proves the Windows update path on a real machine, in the order a user walks it.
#
# 1. Install an older build (the published one, or one built from this source with an older number).
# 2. -FeedCheck: point that install at a feed this script serves on loopback and prove the app's own
#    check runs: the comparison line update.log writes on every check, and the pill it draws for a
#    newer version. This is the evidence the owner's machine will carry the first time a release is
#    newer than the build installed on it, so it is asserted here rather than assumed.
# 3. -ClickThrough: click the pill. A download cut short must be refused on the SHA-256 and leave the
#    old install alone; then the real installer must install through the same button and bring the
#    app back on the new version.
# 4. Without -ClickThrough the handover is proved directly instead: the newer installer is handed to
#    the same detached updater the pill uses, from a running app, and the app has to come back on the
#    new version with update.log recording every step.
#
# Run by .github/workflows/quality.yml (windows-devices, the check half) and by
# .github/workflows/windows-update-e2e.yml (the click half).
param(
  [Parameter(Mandatory = $true)][string]$FromInstaller,
  [Parameter(Mandatory = $true)][string]$ToInstaller,
  [Parameter(Mandatory = $true)][string]$ExpectVersion,
  # Prove the app's own check against a local feed before anything else.
  [switch]$FeedCheck,
  # Implies -FeedCheck, and replaces the handover repro: click the pill for real.
  [switch]$ClickThrough,
  # The version the local feed offers. Defaults to the version being installed.
  [string]$FeedVersion,
  [string]$FeedDirectory,
  [int]$FeedPort = 8787
)

$ErrorActionPreference = 'Stop'
trap { Write-Host "VERIFY FAILED: $($_.Exception.Message)"; Write-Host $_.ScriptStackTrace; Stop-Feed; Show-Logs; exit 1 }

if ($ClickThrough) { $FeedCheck = $true }
if (-not $FeedVersion) { $FeedVersion = $ExpectVersion }
if (-not $FeedDirectory) { $FeedDirectory = Join-Path $env:TEMP ("gymeg-update-feed-" + [guid]::NewGuid().ToString('N').Substring(0, 8)) }

$appDir = Join-Path $env:LOCALAPPDATA 'Programs\GymEG'
$appExe = Join-Path $appDir 'GymOS.exe'
$dataDir = Join-Path $env:LOCALAPPDATA 'GymOS'
$updateLog = Join-Path $dataDir 'update.log'
$installLog = Join-Path $dataDir 'install.log'
$feedProcess = $null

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

# The built app stamps its own commit into the product version (1.1.36+<sha>), which is how a person
# can tell two builds of the same release apart. Everything the app and the feed compare is the
# release number before the plus.
function Get-ReleasePart([string]$version) { ($version -split '\+')[0] }

function Stop-App {
  $running = @(Get-Process -Name GymOS -ErrorAction SilentlyContinue)
  if ($running.Count -gt 0) {
    $running | Stop-Process -Force
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline -and @(Get-Process -Name GymOS -ErrorAction SilentlyContinue).Count -gt 0) { Start-Sleep -Milliseconds 500 }
  }
}

function Start-Feed {
  # $script: everywhere: an assignment inside a function would otherwise make a local copy, and the
  # server would outlive the script that started it.
  if ($script:feedProcess) { return }
  New-Item -ItemType Directory -Force -Path (Join-Path $FeedDirectory 'api\windows') | Out-Null
  # A page that cannot be mistaken for the app, on the shell's own background. The picture this run
  # keeps is read by a person: a blank white window proves nothing, and a white window over a dark
  # page would mean the WebView never painted.
  $page = '<!doctype html><meta charset="utf-8"><title>GymEG update feed</title><body style="margin:0;background:#0D0918;color:#CBC8E0;font:16px system-ui"><p style="padding:28px">GymEG update feed &middot; test page, not the app</p></body>'
  [System.IO.File]::WriteAllText((Join-Path $FeedDirectory 'index.html'), $page)
  # The app opens $Site/sign-in, not the root. Serving only index.html meant the window showed the
  # server's white 404 page, and a white window in the picture cannot be told apart from a WebView
  # that never painted. The sign-in path answers with the same dark page.
  New-Item -ItemType Directory -Force -Path (Join-Path $FeedDirectory 'sign-in') | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $FeedDirectory 'sign-in\index.html'), $page)
  $server = Join-Path $PSScriptRoot 'test-feed.py'
  if (-not (Test-Path -LiteralPath $server)) { throw "the feed server is missing at $server" }
  $out = Join-Path $FeedDirectory 'feed.out.log'
  $err = Join-Path $FeedDirectory 'feed.err.log'
  $script:feedProcess = Start-Process -FilePath 'python' -ArgumentList @($server, $FeedDirectory, "$FeedPort") -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
  $probe = $null
  foreach ($attempt in 1..20) {
    Start-Sleep -Milliseconds 500
    try { $probe = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$FeedPort/" -TimeoutSec 3; break } catch { }
  }
  if (-not $probe) {
    Get-Content -LiteralPath $out, $err -ErrorAction SilentlyContinue
    throw "the local update feed never answered on port $FeedPort"
  }
  Write-Host "update feed serving $FeedDirectory on http://127.0.0.1:$FeedPort"
}

function Stop-Feed {
  if ($script:feedProcess) { try { Stop-Process -Id $script:feedProcess.Id -Force -ErrorAction SilentlyContinue } catch { }; $script:feedProcess = $null }
}

function Write-Manifest([string]$version, [string]$url, [string]$sha, [long]$size) {
  $dir = Join-Path $FeedDirectory 'api\windows'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $json = @{ version = $version; url = $url; sha256 = $sha; size = $size } | ConvertTo-Json -Compress
  [System.IO.File]::WriteAllText((Join-Path $dir 'latest'), $json)
  Write-Host "feed manifest: $json"
}

# The installed app reads its origin from gymos.json next to its executable. A loopback origin is the
# one plain-HTTP origin the app accepts, and its traffic never leaves the machine.
function Set-AppSite([string]$site) {
  [System.IO.File]::WriteAllText((Join-Path $appDir 'gymos.json'), (@{ siteUrl = $site } | ConvertTo-Json -Compress))
  Write-Host "pointed the installed app at $site"
}

function Clear-UpdateLog {
  if (Test-Path -LiteralPath $updateLog) { Remove-Item -LiteralPath $updateLog -Force }
}

function Wait-LogLine([string]$pattern, [int]$seconds, [string]$what) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $updateLog) {
      $text = Get-Content -LiteralPath $updateLog -Raw
      if ($text -match $pattern) { Write-Host "update.log showed $what"; return }
    }
    Start-Sleep -Seconds 2
  }
  Show-Logs
  throw "update.log never showed $what within $seconds seconds (pattern: $pattern)"
}

# The pill is a WPF button with an AutomationId, and it only exists in the automation tree once it is
# visible, which is exactly the condition being proved.
function Wait-Pill {
  # UIAutomationClient is a .NET Framework assembly: Windows PowerShell 5.1 has it, PowerShell 7 does
  # not. The callers run this proof under powershell.exe for that reason, and the message says so
  # instead of leaving a bare "assembly not found" behind.
  try { Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes }
  catch { throw "the automation assemblies are unavailable in this shell ($($_.Exception.Message)); run this proof with powershell.exe, not pwsh" }
  $deadline = (Get-Date).AddSeconds(120)
  $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, 'UpdatePillButton')
  while ((Get-Date) -lt $deadline) {
    # The pill is its own top-level window now: a WPF element inside the shell is drawn under the
    # WebView2 surface and never reaches the screen, which is what the 23 December capture measured.
    # So it is looked for among this process's windows rather than inside the main window. Scoped by
    # process id: the WebView2 page is a large tree and searching the whole desktop costs seconds.
    $app = Get-Process -Name GymOS -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($app) {
      $byProcess = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $app.Id)
      $appWindows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $byProcess)
      foreach ($window in $appWindows) {
        $pill = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
        if ($pill) { return $pill }
      }
    }
    Start-Sleep -Milliseconds 500
  }
  Show-Logs
  throw 'the update pill never appeared while the feed offered a newer version'
}

# A picture of the pill while it is on screen: the bilingual line is the change, and a person should be
# able to look at it without running Windows. Best effort - a capture that fails never fails the proof.
function Save-PillScreenshot([string]$name, $pill) {
  # The workspace, not RUNNER_TEMP: a workflow's ${{ env.RUNNER_TEMP }} is empty, so an artifact
  # pointed there uploads nothing (that is exactly what happened on the first run of this step).
  $directory = if ($env:GITHUB_WORKSPACE) { $env:GITHUB_WORKSPACE } else { $env:RUNNER_TEMP }
  if (-not $directory) { return }
  $box = $null
  try {
    Add-Type -AssemblyName System.Drawing
    if (-not ('GymEgWindowRect' -as [type])) {
      Add-Type @"
using System;
using System.Runtime.InteropServices;
public class GymEgWindowRect {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public struct RECT { public int Left, Top, Right, Bottom; }
  public struct POINT { public int X, Y; }
  // Counted in C#: a PowerShell loop over 700k pixels takes longer than the capture it checks.
  public static int CountNear(byte[] px, int stride, int width, int height, int r, int g, int b, int tolerance, int left, int top, int right, int bottom) {
    if (left < 0) left = 0;
    if (top < 0) top = 0;
    if (right > width) right = width;
    if (bottom > height) bottom = height;
    int found = 0;
    for (int y = top; y < bottom; y++) {
      int row = y * stride;
      for (int x = left; x < right; x++) {
        int i = row + x * 4;
        if (Math.Abs(px[i] - b) <= tolerance && Math.Abs(px[i + 1] - g) <= tolerance && Math.Abs(px[i + 2] - r) <= tolerance) found++;
      }
    }
    return found;
  }
}
"@
    }
    # The pill is its own window now, so MainWindowHandle can point at it. The app window is the
    # largest top-level window this process owns.
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    $process = Get-Process -Name GymOS -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $process) { Write-Host 'no window to photograph'; return }
    $byProcess = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $process.Id)
    $candidates = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $byProcess)
    $handle = [IntPtr]::Zero
    $largest = 0
    foreach ($candidate in $candidates) {
      $box = $candidate.Current.BoundingRectangle
      if ($box.Width -gt 0 -and $box.Height -gt 0 -and ($box.Width * $box.Height) -gt $largest -and $candidate.Current.NativeWindowHandle -ne 0) {
        $largest = $box.Width * $box.Height
        $handle = [IntPtr]$candidate.Current.NativeWindowHandle
      }
    }
    if ($handle -eq [IntPtr]::Zero) { Write-Host 'no window to photograph'; return }
    [GymEgWindowRect]::SetForegroundWindow($handle) | Out-Null
    # The pill is drawn by WPF while the page inside WebView2 paints on its own schedule. Two
    # seconds was enough for the pill and not for the page, which is how a picture of a white
    # window reached review on 23 December.
    Start-Sleep -Seconds 6
    # The client area, not the window. GetWindowRect includes the invisible resize frame Windows 11
    # puts around a window, and a capture of it carries eight pixels of whatever sits behind the app:
    # the picture reviewed on 23 December had a column of terminal text down its right edge for that
    # reason, and it read as the banner wrapping.
    $client = New-Object GymEgWindowRect+RECT
    [GymEgWindowRect]::GetClientRect($handle, [ref]$client) | Out-Null
    $origin = New-Object GymEgWindowRect+POINT
    [GymEgWindowRect]::ClientToScreen($handle, [ref]$origin) | Out-Null
    $width = $client.Right - $client.Left
    $height = $client.Bottom - $client.Top
    if ($width -le 0 -or $height -le 0) { Write-Host 'the window has no measurable size'; return }
    $bmp = New-Object System.Drawing.Bitmap $width, $height
    $graphics = [System.Drawing.Graphics]::FromImage($bmp)
    $graphics.CopyFromScreen($origin.X, $origin.Y, 0, 0, $bmp.Size)
    $path = Join-Path $directory $name
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    Write-Host "captured the client area, $width x $height, to $path"
    # Two things this picture has to prove, and the automation tree proves neither:
    # 1. the page inside the WebView painted. The feed serves a dark page, so a white window means
    #    the WebView never drew the page it was pointed at.
    # 2. the pill is on the screen. An element drawn over WebView2 is a known airspace case: it
    #    exists, UI Automation finds it, and none of it reaches the screen. The 23 December capture
    #    passed this step with a pure white window, which is the failure these pixels now catch.
    $area = New-Object System.Drawing.Rectangle 0, 0, $width, $height
    $locked = $bmp.LockBits($area, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $bytes = New-Object byte[] ($locked.Stride * $height)
    [System.Runtime.InteropServices.Marshal]::Copy($locked.Scan0, $bytes, 0, $bytes.Length)
    $stride = $locked.Stride
    $bmp.UnlockBits($locked)
    $pageInk = [GymEgWindowRect]::CountNear($bytes, $stride, $width, $height, 13, 9, 24, 12, 0, 0, $width, $height)
    $pillInk = 0
    if ($pill) {
      $box = $pill.Current.BoundingRectangle
      Write-Host ("the pill reports {0},{1} {2}x{3} on screen" -f [int]$box.X, [int]$box.Y, [int]$box.Width, [int]$box.Height)
      if ($box.Width -gt 0 -and $box.Height -gt 0) {
        $left = [int]($box.X - $origin.X)
        $top = [int]($box.Y - $origin.Y)
        $pillInk = [GymEgWindowRect]::CountNear($bytes, $stride, $width, $height, 124, 58, 237, 40, $left, $top, $left + [int]$box.Width, $top + [int]$box.Height)
      }
    }
    Write-Host "the picture holds $pageInk pixels of the feed page and $pillInk pixels of the pill"
    $graphics.Dispose()
    $bmp.Dispose()
  } catch {
    # The picture is saved before anything is checked, and the artifact upload runs with
    # if: always(), so a failed proof still ships the frame it failed on.
    Write-Host "the picture could not be taken: $($_.Exception.Message)"
    throw
  }
  # The checks run outside the capture's try block: a picture that does not prove the pill is a
  # different failure from a picture that could not be taken, and the log should say which.
  if ($pill -and ($null -eq $box -or $box.Width -le 0 -or $box.Height -le 0)) { throw 'the pill is in the automation tree but reports no rectangle on screen: it is laid out where nothing can be seen' }
  if ($pageInk -lt 5000) { throw "the window shows a white page: not one pixel of the feed's #0D0918 reached the capture, so the WebView never painted the page it was pointed at" }
  if ($pillInk -lt 200) { throw "the pill is in the automation tree and not on the screen: the capture holds $pillInk of its #7C3AED pixels, so the page is drawn over it" }
}

function Invoke-Pill($pill) {
  $pattern = $pill.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
  if (-not $pattern) { throw 'the update pill has no invoke pattern' }
  $pattern.Invoke()
  Write-Host 'clicked the update pill'
}

function Wait-AppResponding([int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    $running = @(Get-Process -Name GymOS -ErrorAction SilentlyContinue | Where-Object { $_.Responding })
    if ($running.Count -gt 0) { return $running[0] }
    Start-Sleep -Milliseconds 500
  }
  Show-Logs
  throw "no responding GymOS process appeared within $seconds seconds"
}

# The app's own update path, driven the way a user drives it: it checks, it offers, it is clicked.
function Invoke-FeedCheck([string]$installedRelease) {
  # The directory exists before the first write. On 2026-12-22 the copy below ran before Start-Feed
  # created it, so the proof died with "Could not find a part of the path
  # ...\gymeg-update-feed-<id>\GymEG-Setup-1.1.36.exe" eleven seconds in, before the app ever started.
  New-Item -ItemType Directory -Force -Path $FeedDirectory | Out-Null
  $goodSha = (Get-FileHash -LiteralPath $ToInstaller -Algorithm SHA256).Hash.ToLowerInvariant()
  $goodSize = (Get-Item -LiteralPath $ToInstaller).Length
  $goodName = Split-Path -Leaf $ToInstaller
  Copy-Item -LiteralPath $ToInstaller -Destination (Join-Path $FeedDirectory $goodName) -Force
  $goodUrl = "http://127.0.0.1:$FeedPort/$goodName"

  Start-Feed
  Stop-App
  Set-AppSite "http://127.0.0.1:$FeedPort"
  Clear-UpdateLog
  Write-Manifest $FeedVersion $goodUrl $goodSha $goodSize

  Write-Host "FEED CHECK START $(Get-Date -Format o): installed $installedRelease, the feed offers $FeedVersion"
  $app = Start-Process -FilePath $appExe -PassThru
  Write-Host "app started, pid $($app.Id)"
  # 1. The comparison the app writes on every check, in its own log, on its own machine.
  Wait-LogLine "manifest version=$([regex]::Escape($FeedVersion)) current=$([regex]::Escape($installedRelease)) newer=True" 180 'the manifest comparison'
  # 2. The pill it draws for that newer version.
  $pill = Wait-Pill
  Write-Host 'the pill is on screen for the newer version'
  Save-PillScreenshot 'windows-update-pill.png' $pill
  if (-not $ClickThrough) {
    Stop-App
    Stop-Feed
    Write-Host 'FEED CHECK VERIFIED: the app checked, compared and offered the newer version'
    return
  }

  # 3. A download cut short must be refused on the SHA-256, and the install must stay where it is.
  $damagedName = "GymEG-Setup-$FeedVersion.damaged.exe"
  $damagedPath = Join-Path $FeedDirectory $damagedName
  $source = [System.IO.File]::OpenRead($ToInstaller)
  $target = [System.IO.File]::Create($damagedPath)
  $buffer = New-Object byte[] 1048576
  $read = $source.Read($buffer, 0, $buffer.Length)
  $target.Write($buffer, 0, $read)
  $target.Dispose()
  $source.Dispose()
  Write-Host "damaged download is $((Get-Item -LiteralPath $damagedPath).Length) of $goodSize bytes"

  Stop-App
  Clear-UpdateLog
  Write-Manifest $FeedVersion "http://127.0.0.1:$FeedPort/$damagedName" $goodSha $goodSize
  $app = Start-Process -FilePath $appExe -PassThru
  Write-Host "app started for the damaged download, pid $($app.Id)"
  Wait-LogLine 'manifest version=' 180 'the manifest comparison'
  Invoke-Pill (Wait-Pill)
  Wait-LogLine 'download rejected: sha256 does not match the manifest' 300 'the SHA-256 refusal'
  Stop-App
  $stillInstalled = Get-ReleasePart (Get-AppVersion)
  if ($stillInstalled -ne $installedRelease) { throw "a refused download still changed the install: $stillInstalled" }
  Write-Host "the refused download left the install at $stillInstalled"

  # 4. The real installer, through the same button.
  Stop-App
  Clear-UpdateLog
  Write-Manifest $FeedVersion $goodUrl $goodSha $goodSize
  $app = Start-Process -FilePath $appExe -PassThru
  Write-Host "app started for the real update, pid $($app.Id)"
  Wait-LogLine 'manifest version=' 180 'the manifest comparison'
  Invoke-Pill (Wait-Pill)
  Wait-LogLine 'downloaded ' 300 'the finished download'
  Wait-LogLine 'updater started for pid=' 120 'the updater'
  Wait-LogLine 'installer exit code=' 600 'the installer result'
  Wait-LogLine 'relaunching the app' 60 'the relaunch'
  Wait-AppResponding 60 | Out-Null
  $after = Get-AppVersion
  Write-Host "Version after the click-through: $after"
  if ((Get-ReleasePart $after) -ne $ExpectVersion) { throw "the app came back at $after, not $ExpectVersion" }
  Stop-App
  Stop-Feed
  Write-Host "UPDATE VERIFIED through the pill $(Get-Date -Format o): refused a damaged download, then came back at $after"
}

Write-Host "Installing the older build: $FromInstaller"
# Only this step may stop the app. The update step below must run with the app alive, because a
# running app is exactly the condition the owner hit: the installer waits for it and nothing
# closes it. Killing it there would turn the repro green while the product bug stays.
Stop-App
# Bounded wait: an installer that blocks must fail this check in six minutes, not eat the job.
$install = Start-Process -FilePath $FromInstaller -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART' -PassThru
if (-not $install.WaitForExit(360000)) {
  throw "the older installer did not finish within 6 minutes (pid $($install.Id)); it is waiting on something, most likely a running app"
}
if ($install.ExitCode -ne 0) { throw "the older installer exited $($install.ExitCode)" }
if (-not (Test-Path -LiteralPath $appExe)) { throw "the app is not installed at $appExe" }
$before = Get-AppVersion
$beforeRelease = Get-ReleasePart $before
Write-Host "Installed version: $before"

if ($FeedCheck) {
  Invoke-FeedCheck $beforeRelease
  if ($ClickThrough) {
    Write-Host 'UPDATE VERIFIED: the click-through covered the download, the refusal and the install'
    Show-Logs
    exit 0
  }
  # The check phase left the install pointed at a feed that is now stopped. Put the real origin back
  # before the handover repro, which does not use a feed at all.
  Set-AppSite 'https://gymeg.com'
}

Clear-UpdateLog

# The update is tried twice. This check went red on two different commits today and passed on a
# manual re-run of the same job, which is the definition of a flaky gate: the update path itself
# is fine, the runner is cold and slow. A second attempt inside the script keeps the gate honest —
# a real failure still fails, and a cold runner costs a retry instead of a red build.
$ExpectRelease = $ExpectVersion

function Invoke-UpdateAttempt([int]$attempt) {
  # A second attempt starts from whatever the first left behind: if the update half-applied, the
  # app is already the new build and the handover would prove nothing. The older build is put back
  # so both attempts test the same thing.
  if ($attempt -gt 1) {
    Stop-App
    $reinstall = Start-Process -FilePath $FromInstaller -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART' -PassThru
    if (-not $reinstall.WaitForExit(360000)) { throw 'the older installer did not finish before the retry' }
    $script:before = Get-AppVersion
    Write-Host "Reinstalled the older build for the retry: $script:before"
  }
  Clear-UpdateLog
  Write-Host "UPDATE STEP START attempt $attempt $(Get-Date -Format o): handing $ToInstaller to the detached updater from a running app at version $before"
  $app = Start-Process -FilePath $appExe -ArgumentList '--apply-update', $ToInstaller -PassThru
  Write-Host "app started, pid $($app.Id), alive at handover: $(-not $app.HasExited)"
  if (-not $app.WaitForExit(60000)) { throw 'the app did not exit after handing over the update' }
  Write-Host "app exited at $(Get-Date -Format o); the updater now owns the install"

  # Eight minutes, not three: the same Windows code passed this on main and failed here, and the
  # line the update writes arrives late on a cold runner. On timeout the logs are printed, so the
  # next failure says whether the installer ran, the app came back late, or nothing happened.
  # The loop waits for both lines, not just the first. On 16 December it broke the moment the
  # exit code appeared and read the log before the updater had appended its next line a few
  # milliseconds later, so a successful update was reported as "the app was not relaunched".
  $deadline = (Get-Date).AddMinutes(8)
  while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $updateLog) {
      $seen = Get-Content -LiteralPath $updateLog -Raw
      if ($seen -match 'installer exit code=' -and $seen -match 'relaunching the app') { break }
    }
    Start-Sleep -Seconds 2
  }

  $log = if (Test-Path -LiteralPath $updateLog) { Get-Content -LiteralPath $updateLog -Raw } else { '' }
  if ($log -notmatch 'installer exit code=') { Show-Logs }
  if ($log -notmatch 'updater started for pid=') { throw 'the updater never wrote its first line' }
  if ($log -notmatch 'the app has exited; running the installer') { throw 'the updater never saw the app exit' }
  if ($log -notmatch 'installer exit code=') { throw 'the installer result was never recorded' }
  if ($log -notmatch 'relaunching the app') { throw 'the app was not relaunched' }

  # The relaunch line is written before the new process exists, so the version is read only after
  # a process is there and answering. A fixed sleep was either too short on a cold runner or dead
  # time on a warm one; this waits for the thing itself, with an explicit deadline.
  Wait-AppResponding 60 | Out-Null
  $after = Get-AppVersion
  Write-Host "Version before the update: $before"
  Write-Host "Version after the update: $after"
  if ((Get-ReleasePart $after) -ne $ExpectRelease) { throw "the app came back at $after, not $ExpectRelease" }
  Write-Host "UPDATE STEP END attempt $attempt $(Get-Date -Format o): the app came back at $after"
}

$attemptError = $null
for ($attempt = 1; $attempt -le 2; $attempt++) {
  try {
    Invoke-UpdateAttempt -attempt $attempt
    $attemptError = $null
    break
  } catch {
    $attemptError = $_
    Write-Host "UPDATE ATTEMPT $attempt FAILED: $($_.Exception.Message)"
    Show-Logs
    if ($attempt -lt 2) { Write-Host 'retrying the update once'; Start-Sleep -Seconds 5 }
  }
}
if ($attemptError) { throw "the update failed twice; last error: $($attemptError.Exception.Message)" }

Write-Host 'UPDATE VERIFIED: the app updated itself and came back at the new version'
Show-Logs
