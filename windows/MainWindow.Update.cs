using System;
using System.Threading.Tasks;
using System.Windows;

namespace GymOS.Windows;

// In-app update surface: one banner under the title bar, an update button, and a "later" button.
// The app never installs anything the user did not ask for.
public partial class MainWindow {
 System.Windows.Threading.DispatcherTimer? UpdateTimer;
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
  var manifest=await UpdateService.FetchAsync(Site);
  if(manifest==null)return;
  UpdateService.Log("showing the update banner for "+manifest.Version);
  Dispatcher.Invoke(()=>{
   UpdateBannerText.Text="فيه تحديث جديد ("+manifest.Version+"). اضغط «تحديث الآن» والتطبيق يحدّث نفسه.";
   UpdateAction.Tag=manifest;
   UpdateAction.IsEnabled=true;
   UpdateBanner.Visibility=Visibility.Visible;
  });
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
   UpdateService.LaunchInstaller(path);
   ForceExit=true;Close();
  }catch(Exception ex){
   UpdateService.Log("update failed: "+ex.GetType().Name+": "+ex.Message);
   UpdateBusy=false;
   UpdateAction.IsEnabled=true;
   UpdateBannerText.Text="تعذر التحديث التلقائي. نزّل النسخة الجديدة من gymeg.com/downloads/windows";
  }
 }
}
