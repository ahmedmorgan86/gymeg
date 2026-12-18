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
# Only this step may stop the app. The update step below must run with the app alive, because a
# running app is exactly the condition the owner hit: the installer waits for it and nothing
# closes it. Killing it there would turn the repro green while the product bug stays.
$stale = @(Get-Process -Name GymOS -ErrorAction SilentlyContinue)
if ($stale.Count -gt 0) {
  Write-Host "Stopping $($stale.Count) running GymOS process(es) before installing the older build"
  $stale | Stop-Process -Force
  $stopDeadline = (Get-Date).AddSeconds(30)
  while ((Get-Date) -lt $stopDeadline -and @(Get-Process -Name GymOS -ErrorAction SilentlyContinue).Count -gt 0) { Start-Sleep -Milliseconds 500 }
  if (@(Get-Process -Name GymOS -ErrorAction SilentlyContinue).Count -gt 0) { throw 'a running GymOS would not stop before installing the older build' }
}
# Bounded wait: an installer that blocks must fail this check in three minutes, not eat the job.
$install = Start-Process -FilePath $FromInstaller -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART' -PassThru
if (-not $install.WaitForExit(360000)) {
  throw "the older installer did not finish within 6 minutes (pid $($install.Id)); it is waiting on something, most likely a running app"
}
if ($install.ExitCode -ne 0) { throw "the older installer exited $($install.ExitCode)" }
if (-not (Test-Path -LiteralPath $appExe)) { throw "the app is not installed at $appExe" }
$before = Get-AppVersion
Write-Host "Installed version: $before"

if (Test-Path -LiteralPath $updateLog) { Remove-Item -LiteralPath $updateLog -Force }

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
    $staleRetry = @(Get-Process -Name GymOS -ErrorAction SilentlyContinue)
    if ($staleRetry.Count -gt 0) { $staleRetry | Stop-Process -Force; Start-Sleep -Seconds 2 }
    $reinstall = Start-Process -FilePath $FromInstaller -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART' -PassThru
    if (-not $reinstall.WaitForExit(360000)) { throw 'the older installer did not finish before the retry' }
    $script:before = Get-AppVersion
    Write-Host "Reinstalled the older build for the retry: $script:before"
  }
  if (Test-Path -LiteralPath $updateLog) { Remove-Item -LiteralPath $updateLog -Force }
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
  $processDeadline = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $processDeadline) {
    $running = @(Get-Process -Name GymOS -ErrorAction SilentlyContinue | Where-Object { $_.Responding })
    if ($running.Count -gt 0) { break }
    Start-Sleep -Milliseconds 500
  }
  $running = @(Get-Process -Name GymOS -ErrorAction SilentlyContinue | Where-Object { $_.Responding })
  if ($running.Count -eq 0) { throw 'no responding GymOS process appeared within 60 seconds of the relaunch' }
  Write-Host "new process responding: pid $($running[0].Id)"

  $after = Get-AppVersion
  Write-Host "Version before the update: $before"
  Write-Host "Version after the update: $after"
  # The built app stamps its own commit into the product version (1.1.34+<sha>), which is how a
  # person can tell two builds of the same release apart. The release number is the part before
  # the plus, and that is what the installer was asked to publish.
  $afterRelease = ($after -split '\+')[0]
  if ($afterRelease -ne $ExpectRelease) { throw "the app came back at $after, not $ExpectRelease" }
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
