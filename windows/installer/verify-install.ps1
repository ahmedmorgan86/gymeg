# Installs the built GymEG installer silently on this Windows machine, checks the result, uninstalls it,
# and confirms the club's user data survived. Run by .github/workflows/windows-release.yml.
param([Parameter(Mandatory = $true)][string]$Installer)

$ErrorActionPreference = 'Stop'
trap { Write-Host "VERIFY FAILED: $($_.Exception.Message)"; Write-Host $_.ScriptStackTrace; exit 1 }
$appDir = Join-Path $env:LOCALAPPDATA 'Programs\GymEG'
$dataDir = Join-Path $env:LOCALAPPDATA 'GymOS'
$marker = Join-Path $dataDir 'verify-user-data.txt'

function Write-Diagnostics {
  Write-Host 'Diagnostics:'
  Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
    ForEach-Object { $p = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue; Write-Host ("  key {0} DisplayName={1}" -f $_.PSChildName, $p.DisplayName) }
  Write-Host ("  start menu exists: " + (Test-Path -LiteralPath (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\GymEG.lnk')))
  Write-Host ("  app dir exists: " + (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'Programs\GymEG')))
}

function Get-UninstallEntry {
  $paths = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  $found = @()
  foreach ($path in $paths) {
    $found += @(Get-ItemProperty $path -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -eq 'GymEG' })
  }
  $found | Select-Object -First 1
}

function Assert($condition, $message) { if (-not $condition) { Write-Diagnostics; throw $message } }

function Invoke-Silent([string]$FilePath, [string[]]$Arguments, [int]$TimeoutSeconds = 240) {
  $process = Start-Process -FilePath $FilePath -ArgumentList $Arguments -PassThru
  if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    throw "$([System.IO.Path]::GetFileName($FilePath)) did not finish within $TimeoutSeconds seconds"
  }
  return $process.ExitCode
}

function Stop-App {
  Get-Process -Name 'GymOS' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
}


Write-Host "Installing $Installer silently"
$code = Invoke-Silent $Installer @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER', '/NOLAUNCH=1')
Assert ($code -eq 0) "Installer exited with $code"

Stop-App
$exe = Join-Path $appDir 'GymOS.exe'
Assert (Test-Path -LiteralPath $exe) 'GymOS.exe was not installed'
$version = (Get-Item -LiteralPath $exe).VersionInfo.FileVersion
Write-Host "Installed file version: $version"
$project = Join-Path $PSScriptRoot '..\GymOS.Windows.csproj'
$expected = @(([xml](Get-Content -LiteralPath $project -Raw)).Project.PropertyGroup | ForEach-Object { $_.Version } | Where-Object { $_ })[0]
Assert ($expected) 'Could not read the project version'
Assert ($version -like "$expected*") "Unexpected installed file version $version (project says $expected)"

$entry = Get-UninstallEntry
Assert ($null -ne $entry) 'No Apps & features entry was created'
$uninstallCommand = [string]$entry.UninstallString
Assert ($uninstallCommand -match 'unins') "Uninstall entry does not point at an uninstaller: $uninstallCommand"

$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\GymEG.lnk'
Assert (Test-Path -LiteralPath $startMenu) 'Start menu shortcut was not created'
Assert (-not (Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'GymEG.lnk'))) 'Desktop shortcut should be opt-in only'

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
Set-Content -LiteralPath $marker -Value 'keep me'

Stop-App
Write-Host 'Reinstalling over the existing install to prove the upgrade path'
$code = Invoke-Silent $Installer @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER', '/NOLAUNCH=1')
Assert ($code -eq 0) "Reinstall exited with $code"
$entries = @(Get-UninstallEntry)
Assert ($entries.Count -eq 1) "Expected exactly one Apps & features entry after upgrade, found $($entries.Count)"

Stop-App
$uninstaller = Join-Path $appDir 'unins000.exe'
Assert (Test-Path -LiteralPath $uninstaller) 'Uninstaller is missing'
$code = Invoke-Silent $uninstaller @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART')
Assert ($code -eq 0) "Uninstaller exited with $code"

Assert (-not (Test-Path -LiteralPath $exe)) 'GymOS.exe survived the uninstall'
Assert (Test-Path -LiteralPath $marker) 'Uninstall removed the club user data in %LOCALAPPDATA%\GymOS'
$entry = Get-UninstallEntry
Assert ($null -eq $entry) 'Apps & features entry survived the uninstall'

Stop-App
Remove-Item -LiteralPath $dataDir -Recurse -Force
Write-Host 'Install, upgrade, uninstall and user-data retention all verified on this runner.'
