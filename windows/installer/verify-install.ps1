# Installs the built GymEG installer silently on this Windows machine, checks the result, uninstalls it,
# and confirms the club's user data survived. Run by .github/workflows/windows-release.yml.
param([Parameter(Mandatory = $true)][string]$Installer)

$ErrorActionPreference = 'Stop'
$appDir = Join-Path $env:LOCALAPPDATA 'Programs\GymEG'
$dataDir = Join-Path $env:LOCALAPPDATA 'GymOS'
$marker = Join-Path $dataDir 'verify-user-data.txt'

function Get-UninstallEntry {
  $paths = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  foreach ($path in $paths) {
    Get-ItemProperty $path -ErrorAction SilentlyContinue |
      Where-Object { $_.DisplayName -eq 'GymEG' } |
      Select-Object -First 1
  }
}

function Assert($condition, $message) { if (-not $condition) { throw $message } }

function Stop-App {
  Get-Process -Name 'GymOS' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
}


Write-Host "Installing $Installer silently"
$install = Start-Process -FilePath $Installer -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER' -Wait -PassThru
Assert ($install.ExitCode -eq 0) "Installer exited with $($install.ExitCode)"

Stop-App
$exe = Join-Path $appDir 'GymOS.exe'
Assert (Test-Path -LiteralPath $exe) 'GymOS.exe was not installed'
$version = (Get-Item -LiteralPath $exe).VersionInfo.FileVersion
Write-Host "Installed file version: $version"
Assert ($version -like '1.1.29*') "Unexpected installed file version $version"

$entry = Get-UninstallEntry
Assert ($null -ne $entry) 'No Apps & features entry was created'
Assert (Test-Path -LiteralPath $entry.UninstallString.Trim('"') -ErrorAction SilentlyContinue -or $entry.UninstallString -match 'unins') "Uninstall entry does not point at an uninstaller: $($entry.UninstallString)"

$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\GymEG.lnk'
Assert (Test-Path -LiteralPath $startMenu) 'Start menu shortcut was not created'
Assert (-not (Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'GymEG.lnk'))) 'Desktop shortcut should be opt-in only'

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
Set-Content -LiteralPath $marker -Value 'keep me'

Stop-App
Write-Host 'Reinstalling over the existing install to prove the upgrade path'
$upgrade = Start-Process -FilePath $Installer -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CURRENTUSER' -Wait -PassThru
Assert ($upgrade.ExitCode -eq 0) "Reinstall exited with $($upgrade.ExitCode)"
$entries = @(Get-UninstallEntry)
Assert ($entries.Count -eq 1) "Expected exactly one Apps & features entry after upgrade, found $($entries.Count)"

Stop-App
$uninstaller = Join-Path $appDir 'unins000.exe'
Assert (Test-Path -LiteralPath $uninstaller) 'Uninstaller is missing'
$uninstall = Start-Process -FilePath $uninstaller -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
Assert ($uninstall.ExitCode -eq 0) "Uninstaller exited with $($uninstall.ExitCode)"

Assert (-not (Test-Path -LiteralPath $exe)) 'GymOS.exe survived the uninstall'
Assert (Test-Path -LiteralPath $marker) 'Uninstall removed the club user data in %LOCALAPPDATA%\GymOS'
$entry = Get-UninstallEntry
Assert ($null -eq $entry) 'Apps & features entry survived the uninstall'

Stop-App
Remove-Item -LiteralPath $dataDir -Recurse -Force
Write-Host 'Install, upgrade, uninstall and user-data retention all verified on this runner.'
