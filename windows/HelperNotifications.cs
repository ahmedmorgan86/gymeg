using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace GymOS.Windows;

/// <summary>
/// The background half of the app. It holds its own paired token, asks the server for the
/// staff alerts that were also pushed to phones, and shows each one as a tray toast. It does
/// not need the WebView2 page, so a signed-out page or a closed window does not stop it, and
/// if it fails the rest of the app keeps working. The token is encrypted for this Windows
/// user with DPAPI, so another account on the same PC cannot read it.
/// </summary>
public sealed class HelperNotifications : IDisposable {
  static readonly byte[] Entropy=Encoding.UTF8.GetBytes("GymEG-helper-v1");
  static string Folder=>Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymEG");
  static string TokenFile=>Path.Combine(Folder,"helper.token");
  readonly string site;
  readonly Action<string,string,string?> toast;
  readonly HttpClient http=new(){Timeout=TimeSpan.FromSeconds(45)};
  CancellationTokenSource? stopping;
  string? token;

  public HelperNotifications(string site,Action<string,string,string?> toast){
    this.site=site.TrimEnd('/');
    this.toast=toast;
  }

  public bool Paired=>Read() is not null;

  static string? Read(){
    try{
      if(!File.Exists(TokenFile))return null;
      var raw=ProtectedData.Unprotect(File.ReadAllBytes(TokenFile),Entropy,DataProtectionScope.CurrentUser);
      var text=Encoding.UTF8.GetString(raw);
      return text.Length is>20 and<800?text:null;
    }catch{return null;}
  }

  static void Write(string value){
    Directory.CreateDirectory(Folder);
    var bytes=ProtectedData.Protect(Encoding.UTF8.GetBytes(value),Entropy,DataProtectionScope.CurrentUser);
    File.WriteAllBytes(TokenFile,bytes);
  }

  static void Erase(){try{File.Delete(TokenFile);}catch{/* A missing token is the state we want. */}}

  /// <summary>Checks a token with one immediate poll, stores it only if the server accepts it, then starts the loop.</summary>
  public async Task<bool> PairAsync(string candidate){
    if(candidate.Length is<20 or>800)return false;
    token=candidate;
    if(!await ProbeAsync()){token=null;return false;}
    Write(candidate);
    Start();
    return true;
  }

  public void Forget(){token=null;Erase();Stop();}

  async Task<bool> ProbeAsync(){
    try{
      using var request=new HttpRequestMessage(HttpMethod.Get,site+"/api/helper/alerts?wait=0");
      request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
      using var response=await http.SendAsync(request,CancellationToken.None);
      return response.IsSuccessStatusCode;
    }catch{return false;}
  }

  public void Start(){
    if(stopping!=null)return;
    token=Read();
    if(token==null)return;
    stopping=new CancellationTokenSource();
    _=Task.Run(()=>LoopAsync(stopping.Token));
  }

  public void Stop(){
    try{stopping?.Cancel();}catch{/* Already gone. */}
    stopping?.Dispose();
    stopping=null;
  }

  async Task LoopAsync(CancellationToken stop){
    var pause=TimeSpan.FromSeconds(3);
    while(!stop.IsCancellationRequested){
      try{
        using var request=new HttpRequestMessage(HttpMethod.Get,site+"/api/helper/alerts?wait=20");
        request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
        using var response=await http.SendAsync(request,stop);
        if(response.StatusCode==System.Net.HttpStatusCode.Unauthorized){Stop();return;}
        if(!response.IsSuccessStatusCode)throw new InvalidOperationException("helper "+(int)response.StatusCode);
        var body=await response.Content.ReadAsStringAsync(stop);
        using var json=JsonDocument.Parse(body);
        if(json.RootElement.TryGetProperty("alerts",out var alerts)&&alerts.ValueKind==JsonValueKind.Array)
          foreach(var alert in alerts.EnumerateArray()){
            var title=alert.TryGetProperty("title",out var t)&&t.ValueKind==JsonValueKind.String?t.GetString()??"":"";
            var text=alert.TryGetProperty("body",out var b)&&b.ValueKind==JsonValueKind.String?b.GetString()??"":"";
            var url=alert.TryGetProperty("url",out var l)&&l.ValueKind==JsonValueKind.String?l.GetString()??"":"";
            if(title.Length>0||text.Length>0)toast(title,text,AlertPath(url));
          }
        pause=TimeSpan.FromSeconds(1);
      }catch(OperationCanceledException){return;}
      catch{pause=TimeSpan.FromSeconds(15);}
      try{await Task.Delay(pause,stop);}catch{return;}
    }
  }

  /// <summary>Only a same-site path is followed from a notification; the server writes /clubs or /member.</summary>
  static string? AlertPath(string? value){
    if(string.IsNullOrWhiteSpace(value)||value.Length>300||value[0]!='/')return null;
    if(value.StartsWith("//",System.StringComparison.Ordinal)||value.Contains('\\'))return null;
    foreach(var c in value)if(char.IsControl(c))return null;
    return value;
  }

  public void Dispose(){Stop();http.Dispose();}
}
