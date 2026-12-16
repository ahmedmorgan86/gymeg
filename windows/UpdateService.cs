using System;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.Json;
using System.Threading.Tasks;

namespace GymOS.Windows;

/// <summary>
/// In-app update support. The app asks the site for the published installer's manifest, and only
/// downloads and runs that installer after the user presses the update button. Every download is
/// checked against the manifest's SHA-256 before it is executed, and files are written only inside
/// the app's own folder under %LOCALAPPDATA%\GymOS\updates.
/// </summary>
public static class UpdateService {
 public sealed record Manifest(string Version,string Url,string Sha256,long Size);

 static readonly HttpClient Http=new(new HttpClientHandler{AllowAutoRedirect=true}){Timeout=TimeSpan.FromMinutes(15)};

 /// <summary>The result of one update check, including why it ended the way it did.</summary>
 public sealed record Check(Manifest? Manifest,string State,string Detail);

 /// <summary>
 /// Asks the site for the published installer. State is "newer" when a newer build exists, "current"
 /// when this build is the newest published one, and "error" when the check itself could not be
 /// completed - the caller shows that instead of pretending the app is up to date.
 /// </summary>
 public static async Task<Check> CheckAsync(string site){
  var address=site.TrimEnd('/')+"/api/windows/latest";
  try{
   using var response=await Http.GetAsync(address,HttpCompletionOption.ResponseHeadersRead);
   Log($"check {address} -> HTTP {(int)response.StatusCode}");
   if(!response.IsSuccessStatusCode){
    Log($"check refused: HTTP {(int)response.StatusCode}");
    return new Check(null,"error","HTTP "+(int)response.StatusCode);
   }
   using var document=JsonDocument.Parse(await response.Content.ReadAsStringAsync());
   var root=document.RootElement;
   var version=root.TryGetProperty("version",out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
   var url=root.TryGetProperty("url",out var u)&&u.ValueKind==JsonValueKind.String?u.GetString():null;
   var sha=root.TryGetProperty("sha256",out var s)&&s.ValueKind==JsonValueKind.String?s.GetString():null;
   var size=root.TryGetProperty("size",out var z)&&z.ValueKind==JsonValueKind.Number&&z.TryGetInt64(out var bytes)?bytes:0;
   if(string.IsNullOrWhiteSpace(version)||string.IsNullOrWhiteSpace(url)||string.IsNullOrWhiteSpace(sha)){
    Log($"manifest is incomplete: version={version??"(none)"} url={url??"(none)"} sha={sha??"(none)"}");
    return new Check(null,"error","manifest incomplete");
   }
   if(!Uri.TryCreate(url,UriKind.Absolute,out var uri)||!IsAllowedInstallerUri(uri)){
    Log($"installer url refused: {url}");
    return new Check(null,"error","installer url refused");
   }
   var newer=IsNewer(version,AppInfo.Version);
   Log($"manifest version={version} current={AppInfo.Version} newer={newer} size={size} url={url}");
   return newer?new Check(new Manifest(version!,url!,sha!,size),"newer",""):new Check(null,"current","");
  }catch(Exception ex){
   Log($"check {address} failed: {ex.GetType().Name}: {ex.Message}");
   return new Check(null,"error",ex.GetType().Name);
  }
 }

 /// <summary>
 /// Append-only record of every update check, in %LOCALAPPDATA%\GymOS\update.log. A machine that
 /// never offers an update has to be diagnosable from the machine itself: the banner is invisible
 /// when the check is refused, and there is nothing else to look at.
 /// </summary>
 public static void Log(string message){
  try{
   var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymOS");
   Directory.CreateDirectory(root);
   File.AppendAllText(Path.Combine(root,"update.log"),DateTimeOffset.Now.ToString("yyyy-MM-dd HH:mm:ss")+" "+message+Environment.NewLine);
  }catch{/* a log that cannot be written must never stop the check */}
 }

 /// <summary>
 /// Installers are fetched over HTTPS. The one exception is a loopback origin, whose traffic never
 /// leaves the machine; it exists so the update path can be proven on a CI machine that cannot change
 /// its trust store. Anything remote, or any non-HTTP scheme, is refused.
 /// </summary>
 static bool IsAllowedInstallerUri(Uri uri){
  if(uri.Scheme=="https")return true;
  return uri.Scheme=="http"&&uri.IsLoopback;
 }

 /// <summary>True when <paramref name="candidate"/> is a newer numeric version than <paramref name="current"/>.</summary>
 public static bool IsNewer(string candidate,string current){
  var a=Parts(candidate);var b=Parts(current);
  if(a==null||b==null)return false;
  for(var i=0;i<3;i++)if(a[i]!=b[i])return a[i]>b[i];
  return false;
 }

 static int[]? Parts(string? value){
  var text=(value??"").Trim().TrimStart('v','V');
  var pieces=text.Split('.');
  if(pieces.Length<2||pieces.Length>3)return null;
  var result=new[]{0,0,0};
  for(var i=0;i<pieces.Length;i++){if(!int.TryParse(pieces[i],out var number)||number<0)return null;result[i]=number;}
  return result;
 }

 public static string DownloadDirectory(){
  var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymOS","updates");
  Directory.CreateDirectory(root);
  return root;
 }

 /// <summary>Downloads the installer, verifies the manifest's SHA-256, and returns the verified path.</summary>
 public static async Task<string> DownloadAsync(Manifest manifest,string directory,Action<double>? progress=null){
  var name=Path.GetFileName(new Uri(manifest.Url).AbsolutePath);
  if(string.IsNullOrWhiteSpace(name)||!name.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))name="GymEG-Setup.exe";
  var target=Path.Combine(directory,name);
  var temporary=target+".part";
  // The start of a download is written before the first byte: without this line a download that
  // hangs writes nothing for up to the client timeout, which is the blind window that made the
  // last failure impossible to place in time.
  Log($"download start {manifest.Url} version={manifest.Version} expected={manifest.Size} bytes -> {temporary}");
  try{
   using(var response=await Http.GetAsync(manifest.Url,HttpCompletionOption.ResponseHeadersRead)){
    response.EnsureSuccessStatusCode();
    var total=response.Content.Headers.ContentLength??0;
    await using var source=await response.Content.ReadAsStreamAsync();
    await using var file=File.Create(temporary);
    var buffer=new byte[81920];long copied=0;int read;
    while((read=await source.ReadAsync(buffer))>0){
     await file.WriteAsync(buffer.AsMemory(0,read));
     copied+=read;
     if(total>0)progress?.Invoke((double)copied/total);
    }
   }
   var digest=await Sha256Async(temporary);
   Log($"downloaded {temporary} sha256={digest} expected={manifest.Sha256.Trim()}");
   if(!string.Equals(digest,manifest.Sha256.Trim(),StringComparison.OrdinalIgnoreCase)){
    Log("download rejected: sha256 does not match the manifest");
    throw new InvalidOperationException("sha256-mismatch");
   }
   if(File.Exists(target))File.Delete(target);
   File.Move(temporary,target);
   return target;
  }catch(Exception ex){
   Log($"download failed: {ex.GetType().Name}: {ex.Message}");
   try{if(File.Exists(temporary))File.Delete(temporary);}catch{}
   throw;
  }
 }

 static async Task<string> Sha256Async(string path){
  await using var stream=File.OpenRead(path);
  using var sha=SHA256.Create();
  return Convert.ToHexString(await sha.ComputeHashAsync(stream)).ToLowerInvariant();
 }

 /// <summary>
 /// Hands the verified installer to a detached updater and returns. The updater is the thing that
 /// starts the installer, not the app: the app is still holding its own files when it closes, and
 /// an installer that races that close is exactly the failure this removes. The updater waits for
 /// this process to exit, runs the installer with its own log, waits for it, records the exit code
 /// and the installer's last lines, and then brings the app back - at the new version if the
 /// install worked, at the old one with a logged reason if it did not.
 /// </summary>
 public static void StartDetachedUpdater(string installerPath){
  var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymOS");
  Directory.CreateDirectory(root);
  var updateLog=Path.Combine(root,"update.log");
  var installLog=Path.Combine(root,"install.log");
  var script=Path.Combine(root,"update-apply.ps1");
  var exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","GymEG","GymOS.exe");
  var pid=Environment.ProcessId;
  var lines=new[]{
   "$ErrorActionPreference='SilentlyContinue'",
   "function Note($text){ Add-Content -Path '"+updateLog+"' -Value ((Get-Date).ToString('yyyy-MM-dd HH:mm:ss')+' '+$text) }",
   "try{",
   "Note 'updater started for pid="+pid+"'",
   "$deadline=(Get-Date).AddMinutes(5)",
   "while((Get-Date) -lt $deadline){ if(-not (Get-Process -Id "+pid+" -ErrorAction SilentlyContinue)){break}; Start-Sleep -Milliseconds 500 }",
   "Note 'the app has exited; running the installer'",
   // The marker lets the app, on its next start, tell a fresh result from a stale install.log.
   "Note ('installer started at '+(Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))",
   "$code='unknown'",
   // WaitForExit on the process object, not -Wait: -Wait also waits for the children Setup
// starts, and Setup's Run entry relaunches the app, so the wait never returned and the
// installer's exit code was never written. Ten minutes, then the code is recorded as timeout.
"try{ $p=Start-Process -FilePath '"+installerPath+"' -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART','/LOG=\""+installLog+"\"' -PassThru; if($p.WaitForExit(600000)){ $code=[string]$p.ExitCode } else { $code='timeout' } }catch{ Note ('installer could not start: '+$_.Exception.Message) }",
   "Note ('installer exit code='+$code)",
   "$tail=Get-Content -Path '"+installLog+"' -Tail 5 -ErrorAction SilentlyContinue",
   "if($tail){ Note ('install.log: '+($tail -join ' | ')) }",
   "if(Test-Path '"+exe+"'){ Note 'relaunching the app'; Start-Process -FilePath '"+exe+"' } else { Note 'the app executable is missing after the install; nothing to relaunch' }",
   "} finally {",
   // The task is a one-shot that must not outlive the update, success or failure.
   " schtasks.exe /Delete /TN '"+TaskName+"' /F | Out-Null",
   "}"
  };
  File.WriteAllText(script,string.Join(Environment.NewLine,lines)+Environment.NewLine);
  // A one-shot scheduled task, not a child process: the installer shuts the app down through
  // RestartManager, which killed the updater before it could record the installer's exit code.
  // The task is created, run once, and deleted by the script itself when it finishes.
  var command="powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \""+script+"\"";
  var create=$"schtasks.exe /Create /TN \"{TaskName}\" /TR \"{command}\" /SC ONCE /ST 23:59 /F /RL LIMITED";
  var createInfo=new System.Diagnostics.ProcessStartInfo("cmd.exe","/c "+create){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
  var created=System.Diagnostics.Process.Start(createInfo);
  if(created!=null){
   created.WaitForExit(20000);
   if(created.ExitCode!=0)Log($"the updater task could not be created (exit {created.ExitCode})");
   created.Dispose();
  }
  var runInfo=new System.Diagnostics.ProcessStartInfo("schtasks.exe",$"/Run /TN \"{TaskName}\""){UseShellExecute=false,CreateNoWindow=true};
  try{ using var ran=System.Diagnostics.Process.Start(runInfo); ran?.WaitForExit(20000); }catch(Exception ex){ Log("the updater task could not be started: "+ex.GetType().Name); }
  Log($"updater started installer={installerPath} script={script} installLog={installLog}");
 }

 const string TaskName="GymEGUpdateApply";

 /// <summary>
 /// Completes the record when the updater could not: if the last update left an installer marker
 /// with no exit code after it, the app writes what install.log says, or says plainly that it does
 /// not know. Matched by the marker's timestamp so a stale log from an earlier update is never
 /// read as this run's result. Called once at startup, off the UI thread, and it never throws.
 /// </summary>
 public static void RecordPendingInstallResult(){
  try{
   var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymOS");
   var updateLog=Path.Combine(root,"update.log");
   var installLog=Path.Combine(root,"install.log");
   if(!File.Exists(updateLog))return;
   var lines=File.ReadAllLines(updateLog);
   var marker=-1;
   for(var i=lines.Length-1;i>=0;i--)if(lines[i].Contains("installer started at ",StringComparison.Ordinal)){marker=i;break;}
   if(marker<0)return;
   for(var i=marker+1;i<lines.Length;i++)if(lines[i].Contains("installer exit code=",StringComparison.Ordinal))return;
   var stamp=lines[marker].Substring(lines[marker].IndexOf("installer started at ",StringComparison.Ordinal)+"installer started at ".Length).Trim();
   if(!DateTime.TryParseExact(stamp,"yyyy-MM-dd HH:mm:ss",System.Globalization.CultureInfo.InvariantCulture,System.Globalization.DateTimeStyles.None,out var started)){
    Log("installer result unknown (the marker has no readable timestamp)");return;
   }
   var result="unknown";
   if(File.Exists(installLog)){
    var tail=File.ReadAllLines(installLog);
    for(var i=tail.Length-1;i>=0;i--){
     var text=tail[i].Trim();
     if(text.Length<19)continue;
     if(!DateTime.TryParseExact(text.Substring(0,19),"yyyy-MM-dd HH:mm:ss",System.Globalization.CultureInfo.InvariantCulture,System.Globalization.DateTimeStyles.None,out var at))continue;
     if(at<started)break; // older than this run: never claim it as the result
     // Skip "yyyy-MM-dd HH:mm:ss.SSS" so the message does not start with a stray fraction.
     var message=text.Length>23?text.Substring(23).Trim():"";
     if(message.Length==0)continue;
     result=message.Length>160?message.Substring(0,160)+"…":message;
     break;
    }
   }
   // Deliberately not worded "installer exit code=": the repro waits for the updater's own line,
   // and a fallback that looks like it would let the check pass without the updater ever speaking.
   Log("installer result unknown (the updater did not record an exit code)");
   Log("installer result from install.log: "+result);
  }catch(Exception ex){ try{ Log("installer result could not be read: "+ex.GetType().Name); }catch{} }
 }
}
