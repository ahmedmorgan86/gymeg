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

 /// <summary>Runs the verified installer silently. The caller closes the app right after.</summary>
 public static void LaunchInstaller(string path){
  var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymOS");
  Directory.CreateDirectory(root);
  var installLog=Path.Combine(root,"install.log");
  // /LOG makes the installer keep its own record next to ours, so an installer-side failure is
  // written by the installer itself rather than by a process that has already exited.
  var arguments=$"/SILENT /SUPPRESSMSGBOXES /NORESTART /LOG=\"{installLog}\"";
  var started=System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(path,arguments){UseShellExecute=false});
  Log($"installer started pid={started?.Id.ToString()??"(none)"} args={arguments} log={installLog}");
  WatchInstaller(started?.Id,root,installLog);
 }

 /// <summary>
 /// A detached watcher, because the app has to close before the installer can replace its files, so
 /// the last line of the record would otherwise never be written. It waits for the installer to
 /// disappear, then appends the exit code when Windows will give it, and the installer's own last
 /// lines either way. It is a separate process on purpose: it has to outlive this one.
 /// </summary>
 static void WatchInstaller(int? pid,string root,string installLog){
  if(pid==null)return;
  try{
   var script=Path.Combine(root,"install-watch.ps1");
   var updateLog=Path.Combine(root,"update.log");
   var lines=new[]{
    "$ErrorActionPreference='SilentlyContinue'",
    $"$id={pid.Value}",
    "$deadline=(Get-Date).AddMinutes(20)",
    "while((Get-Date) -lt $deadline){",
    "  $p=Get-Process -Id $id -ErrorAction SilentlyContinue",
    "  if(-not $p){break}",
    "  Start-Sleep -Seconds 2",
    "}",
    "$code='unknown'",
    "try{$code=[string]$p.ExitCode}catch{}",
    "$stamp=(Get-Date).ToString('yyyy-MM-dd HH:mm:ss')",
    $"Add-Content -Path '{updateLog}' -Value ($stamp+' installer finished pid='+$id+' exit='+$code)",
    $"$tail=Get-Content -Path '{installLog}' -Tail 5 -ErrorAction SilentlyContinue",
    $"if($tail){{Add-Content -Path '{updateLog}' -Value ($stamp+' install.log: '+($tail -join ' | '))}}"
   };
   File.WriteAllText(script,string.Join(Environment.NewLine,lines)+Environment.NewLine);
   System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("powershell.exe",$"-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{script}\""){UseShellExecute=false,CreateNoWindow=true});
   Log($"installer watcher started for pid={pid.Value} script={script}");
  }catch(Exception ex){
   Log($"installer watcher could not start: {ex.GetType().Name}: {ex.Message}");
  }
 }
}
