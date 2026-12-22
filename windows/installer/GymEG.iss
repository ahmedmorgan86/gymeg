; GymEG Windows installer. Built by .github/workflows/windows-release.yml with:
;   ISCC /DAppVersion=<version> /DPayloadDir=<published output> /DOutputDir=<out>
; Per-user install, no elevation: files go under %LOCALAPPDATA%\Programs\GymEG and shortcuts,
; the uninstall entry and the WebView2 runtime check all stay in the current user's scope.

#ifndef AppVersion
  #error AppVersion must be defined
#endif
#ifndef PayloadDir
  #error PayloadDir must be defined
#endif
#ifndef OutputDir
  #define OutputDir "."
#endif

#define AppName "GymEG"
#define AppPublisher "Ahmed Morgan"
#define AppExe "GymOS.exe"
; Stable AppId: upgrades replace the existing install instead of adding a second entry.
#define AppId "{{7F2A4C61-9D3B-4E52-9E7A-5B1C8D2E4A90}"

[Setup]
AppId={#AppId}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
VersionInfoVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoProductVersion={#AppVersion}
VersionInfoOriginalFileName=GymEG-Setup-{#AppVersion}.exe
VersionInfoCopyright=© Ahmed Morgan
DefaultDirName={localappdata}\Programs\GymEG
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir={#OutputDir}
OutputBaseFilename=GymEG-Setup-{#AppVersion}
SetupIconFile={#SourcePath}\..\GymOS.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "arabic"; MessagesFile: "compiler:Languages\Arabic.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#PayloadDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "https://go.microsoft.com/fwlink/p/?LinkId=2124703"; DestDir: "{tmp}"; DestName: "MicrosoftEdgeWebview2Setup.exe"; ExternalSize: 0; Flags: external download ignoreversion

[Icons]
Name: "{userprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{userdesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Installing the Microsoft WebView2 runtime…"; Flags: runhidden waituntilterminated; Check: NeedsWebView2
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#StringChange(AppName,'&','&&')}}"; Flags: nowait postinstall skipifsilent
; A silent run is the in-app updater: the app exits, this reinstalls in place, then the app restarts.
Filename: "{app}\{#AppExe}"; Flags: nowait skipifnotsilent; Check: AllowLaunch

; User data lives in {localappdata}\GymOS, outside {app}, so uninstalling leaves clubs' local
; backups and settings untouched. Nothing is deleted outside the install folder.
[UninstallDelete]
Type: filesandordirs; Name: "{app}\GymOS.exe.WebView2"

[Code]
// The silent run is the in-app updater, which wants the app back afterwards. The CI verification
// passes /NOLAUNCH=1 so the installed app does not start during the install/uninstall checks.
function AllowLaunch(): Boolean;
begin
  Result := ExpandConstant('{param:NOLAUNCH|0}') <> '1';
end;

function NeedsWebView2(): Boolean;
var
  Version: String;
begin
  Result := not (
    RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) or
    RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) or
    RegQueryStringValue(HKLM, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version));
end;
