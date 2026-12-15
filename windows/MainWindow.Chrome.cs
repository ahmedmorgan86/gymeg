using System;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;

namespace GymOS.Windows;

// The parts of the window that are not the page: where it opens, what its title bar looks like,
// where a notification takes you, and the answer the music page gets back when it asks for a
// provider window.
public partial class MainWindow {
 const int DwmUseImmersiveDarkMode=20;
 const int DwmUseImmersiveDarkModeBefore20H1=19;

 [DllImport("dwmapi.dll")]
 static extern int DwmSetWindowAttribute(IntPtr hwnd,int attribute,ref int value,int size);

 string? ToastPath;

 /// <summary>
 /// Fits the window to the display it opens on (a 1440x940 default on a 1366x768 laptop used to
 /// open taller than the screen) and asks Windows for a dark title bar to match the app.
 /// </summary>
 internal void InitWindowChrome(){
  try{
   var work=SystemParameters.WorkArea;
   if(work.Width>200&&work.Height>200){
    Width=Math.Min(Width,work.Width);
    Height=Math.Min(Height,work.Height);
    Left=work.Left+Math.Max(0,(work.Width-Width)/2);
    Top=work.Top+Math.Max(0,(work.Height-Height)/2);
   }
  }catch{/* a display that cannot be measured keeps the saved size */}
  SourceInitialized+=(_,_)=>ApplyDarkTitleBar();
  DesktopLog.Write("window","opened "+Width+"x"+Height+" version "+AppInfo.Version);
 }

 void ApplyDarkTitleBar(){
  try{
   var handle=new WindowInteropHelper(this).Handle;
   if(handle==IntPtr.Zero)return;
   var on=1;
   // 20 on Windows 10 20H1 and later, 19 on the builds before it; whichever answers first wins.
   if(DwmSetWindowAttribute(handle,DwmUseImmersiveDarkMode,ref on,sizeof(int))!=0)DwmSetWindowAttribute(handle,DwmUseImmersiveDarkModeBefore20H1,ref on,sizeof(int));
  }catch{/* an older Windows keeps its own title bar */}
 }

 /// <summary>Only a same-site path is ever followed from a notification; anything else is dropped.</summary>
 static string? NormalizeAlertPath(string? value){
  if(string.IsNullOrWhiteSpace(value)||value.Length>300||value[0]!='/')return null;
  if(value.StartsWith("//",StringComparison.Ordinal)||value.Contains('\\'))return null;
  foreach(var c in value)if(char.IsControl(c))return null;
  return value;
 }

 /// <summary>Brings the window back and opens the screen the alert is about, not just the app.</summary>
 void OpenToastTarget(){
  var path=ToastPath;ToastPath=null;
  if(path==null)return;
  try{
   if(Browser?.CoreWebView2==null)return;
   Browser.CoreWebView2.Navigate(Site+path);
   DesktopLog.Write("notification","opened "+path);
  }catch(Exception ex){DesktopLog.Write("notification","could not open "+path+": "+ex.Message);}
 }

 /// <summary>Tells the music page whether this shell actually opened the provider, so it can stop claiming it did.</summary>
 void PostMusicResult(bool ok,string reason){
  try{
   var core=Browser?.CoreWebView2;
   if(core==null)return;
   if(!Uri.TryCreate(Browser?.Source?.AbsoluteUri,UriKind.Absolute,out var uri)||uri.GetLeftPart(UriPartial.Authority)!=Site)return;
   core.PostWebMessageAsJson(JsonSerializer.Serialize(new{type="gymos-music-result",ok,reason}));
  }catch{/* the page may be gone */}
 }

 /// <summary>
 /// Mutes the provider window for an announcement instead of closing it. Closing it - which is what
 /// this used to do - left the club's music gone after every announcement with no way back.
 /// </summary>
 void DuckMusic(bool duck){
  try{
   if(MusicPlayer==null)return;
   MusicPlayer.SetMuted(duck);
   DesktopLog.Write("music",duck?"muted for the announcement":"unmuted after the announcement");
  }catch(Exception ex){DesktopLog.Write("music","could not change mute: "+ex.Message);}
 }
}
