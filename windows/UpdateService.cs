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
  Log($"running the verified installer {path}");
  var info=new System.Diagnostics.ProcessStartInfo(path){UseShellExecute=true,Arguments="/SILENT /SUPPRESSMSGBOXES /NORESTART"};
  System.Diagnostics.Process.Start(info);
 }
}
