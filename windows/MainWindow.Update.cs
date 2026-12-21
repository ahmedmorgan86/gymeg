using System;
using System.Threading.Tasks;
using System.Windows;

namespace GymOS.Windows;

// The update surface is a small pill in the bottom corner of the shell, not a bar across the window.
// It appears only when a newer version exists, says which version, and starts the update when
// clicked. The automatic check on launch stays exactly as it was. The manual check and the
// last-check state left the shell with the footer and return in the account menu in a later release;
// this file does not pretend they are still here.
public partial class MainWindow {
 System.Windows.Threading.DispatcherTimer? UpdateTimer;
 System.Windows.Threading.DispatcherTimer? RetryTimer;
 UpdateService.Manifest? Offered;
 int FailedChecks;
 bool UpdateBusy;

 internal void InitUpdates(){
  var firstCheck=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromSeconds(20)};
  firstCheck.Tick+=(_,_)=>{firstCheck.Stop();_ = CheckForUpdateAsync();};
  firstCheck.Start();
  UpdateTimer=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromHours(6)};
  UpdateTimer.Tick+=(_,_)=>_ = CheckForUpdateAsync();
  UpdateTimer.Start();
 }

 async Task CheckForUpdateAsync(){
  if(UpdateBusy)return;
  UpdateBusy=true;
  var check=await UpdateService.CheckAsync(Site);
  UpdateBusy=false;
  if(check.Manifest!=null){
   FailedChecks=0;
   RetryTimer?.Stop();
   Offered=check.Manifest;
   ShowPill("تحديث "+check.Manifest.Version,check.Manifest);
   return;
  }
  if(check.State=="current"){
   FailedChecks=0;
   RetryTimer?.Stop();
   Offered=null;
   HidePill();
   return;
  }
  // The check itself failed. Nothing is drawn in the shell for that, and it is recorded so the
  // reason is not lost just because the surface is small.
  FailedChecks++;
  var minutes=FailedChecks<3?10:60;
  UpdateService.Log($"check failed ({check.Detail}); retrying in {minutes} minutes");
  ScheduleRetry(minutes);
 }

 void ScheduleRetry(int minutes){
  RetryTimer?.Stop();
  RetryTimer=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromMinutes(minutes)};
  RetryTimer.Tick+=(_,_)=>{RetryTimer?.Stop();_ = CheckForUpdateAsync();};
  RetryTimer.Start();
 }

 void ShowPill(string text,UpdateService.Manifest? manifest){
  UpdatePillText.Text=text;
  UpdatePillButton.Tag=manifest;
  UpdatePill.Visibility=Visibility.Visible;
 }

 void HidePill(){
  UpdatePillButton.Tag=null;
  UpdatePill.Visibility=Visibility.Collapsed;
 }

 async void StartUpdate(object sender,RoutedEventArgs e){
  if(UpdateBusy||UpdatePillButton.Tag is not UpdateService.Manifest manifest)return;
  UpdateBusy=true;UpdatePillButton.IsEnabled=false;
  UpdatePillText.Text="جارٍ تنزيل التحديث…";
  try{
   var path=await UpdateService.DownloadAsync(manifest,UpdateService.DownloadDirectory(),progress=>Dispatcher.Invoke(()=>UpdatePillText.Text="جارٍ تنزيل التحديث… "+(int)Math.Round(progress*100)+"%"));
   UpdatePillText.Text="جارٍ تثبيت التحديث…";
   // The updater starts the installer after this process has actually exited, then brings the app
   // back. The app no longer launches the installer and dies in the same breath.
   UpdateService.StartDetachedUpdater(path);
   ForceExit=true;Close();
  }catch(Exception ex){
   UpdateService.Log("update failed: "+ex.GetType().Name+": "+ex.Message);
   UpdateBusy=false;
   UpdatePillButton.IsEnabled=true;
   var reason=ex.GetType().Name+": "+ex.Message;
   if(reason.Length>140)reason=reason.Substring(0,140)+"…";
   // The reason goes on the pill as well as in the log: a surface that only says "failed" is what
   // made the last install failure impossible to diagnose from his machine.
   UpdatePillText.Text="تعذر التحديث ("+reason+") · نزّل النسخة من gymeg.com/downloads/windows";
  }
 }
}
