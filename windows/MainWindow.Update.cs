using System;
using System.Threading.Tasks;
using System.Windows;

namespace GymOS.Windows;

// In-app update surface: one banner under the title bar, an update button, and a "later" button.
// The app never installs anything the user did not ask for. The footer carries the version and the
// state of the last check, so a machine that is not being offered an update still says so instead
// of staying silent.
public partial class MainWindow {
 System.Windows.Threading.DispatcherTimer? UpdateTimer;
 System.Windows.Threading.DispatcherTimer? RetryTimer;
 UpdateService.Manifest? Offered;
 int FailedChecks;
 bool UpdateBusy;

 internal void InitUpdates(){
  VersionText.Text="GymEG "+AppInfo.Version;
  CheckStateText.Text="لسه ما اتحققش";
  var firstCheck=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromSeconds(20)};
  firstCheck.Tick+=(_,_)=>{firstCheck.Stop();_ = CheckForUpdateAsync(false);};
  firstCheck.Start();
  UpdateTimer=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromHours(6)};
  UpdateTimer.Tick+=(_,_)=>_ = CheckForUpdateAsync(false);
  UpdateTimer.Start();
 }

 void ManualCheck(object sender,RoutedEventArgs e)=>_ = CheckForUpdateAsync(true);

 async Task CheckForUpdateAsync(bool manual){
  if(UpdateBusy)return;
  UpdateBusy=true;
  CheckNowButton.IsEnabled=false;
  if(manual){
   CheckStateText.Text="جارٍ التحقق…";
   ShowBanner("جارٍ التحقق من التحديث…",null);
  }
  var check=await UpdateService.CheckAsync(Site);
  UpdateBusy=false;
  CheckNowButton.IsEnabled=true;
  var stamp=DateTime.Now.ToString("HH:mm");
  if(check.Manifest!=null){
   FailedChecks=0;
   RetryTimer?.Stop();
   Offered=check.Manifest;
   CheckStateText.Text="تحديث متاح ("+check.Manifest.Version+")";
   ShowBanner("فيه تحديث جديد ("+check.Manifest.Version+"). اضغط «تحديث الآن» والتطبيق يحدّث نفسه.",check.Manifest);
   return;
  }
  if(check.State=="current"){
   FailedChecks=0;
   RetryTimer?.Stop();
   Offered=null;
   CheckStateText.Text="محدّث · آخر تحقق "+stamp;
   if(manual)ShowBanner("أنت على أحدث إصدار ("+AppInfo.Version+").",null);
   else if(UpdateAction.Tag==null)UpdateBanner.Visibility=Visibility.Collapsed;
   return;
  }
  // The check itself failed. Say so, and try again shortly instead of waiting six hours.
  FailedChecks++;
  var minutes=FailedChecks<3?10:60;
  CheckStateText.Text="تعذر التحقق · إعادة المحاولة "+DateTime.Now.AddMinutes(minutes).ToString("HH:mm");
  if(manual)ShowBanner("تعذر التحقق من التحديث ("+check.Detail+"). هيعيد المحاولة لوحده، أو اضغط «تحقق» تاني.",null);
  ScheduleRetry(minutes);
 }

 void ScheduleRetry(int minutes){
  RetryTimer?.Stop();
  RetryTimer=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromMinutes(minutes)};
  RetryTimer.Tick+=(_,_)=>{RetryTimer?.Stop();_ = CheckForUpdateAsync(false);};
  RetryTimer.Start();
 }

 void ShowBanner(string text,UpdateService.Manifest? manifest){
  UpdateBannerText.Text=text;
  UpdateAction.Tag=manifest;
  UpdateAction.Visibility=manifest==null?Visibility.Collapsed:Visibility.Visible;
  UpdateBanner.Visibility=Visibility.Visible;
 }

 void DismissUpdate(object sender,RoutedEventArgs e){UpdateBanner.Visibility=Visibility.Collapsed;}

 async void StartUpdate(object sender,RoutedEventArgs e){
  if(UpdateBusy||UpdateAction.Tag is not UpdateService.Manifest manifest)return;
  UpdateBusy=true;UpdateAction.IsEnabled=false;
  UpdateBanner.Visibility=Visibility.Visible;
  UpdateBannerText.Text="جارٍ تنزيل التحديث…";
  try{
   var path=await UpdateService.DownloadAsync(manifest,UpdateService.DownloadDirectory(),progress=>Dispatcher.Invoke(()=>UpdateBannerText.Text="جارٍ تنزيل التحديث… "+(int)Math.Round(progress*100)+"%"));
   UpdateBannerText.Text="جارٍ تثبيت التحديث…";
   // The updater starts the installer after this process has actually exited, then brings the app
   // back. The app no longer launches the installer and dies in the same breath.
   UpdateService.StartDetachedUpdater(path);
   ForceExit=true;Close();
  }catch(Exception ex){
   UpdateService.Log("update failed: "+ex.GetType().Name+": "+ex.Message);
   UpdateBusy=false;
   UpdateAction.IsEnabled=true;
   var reason=ex.GetType().Name+": "+ex.Message;
   if(reason.Length>140)reason=reason.Substring(0,140)+"…";
   // The reason goes in the banner as well as the log: a banner that only says "failed" is what
   // made the last install failure impossible to diagnose from his machine.
   UpdateBannerText.Text="تعذر التحديث التلقائي ("+reason+"). نزّل النسخة الجديدة من gymeg.com/downloads/windows";
  }
 }
}
