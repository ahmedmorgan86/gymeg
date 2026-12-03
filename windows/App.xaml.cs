using System.Threading;
using System.Windows;
namespace GymOS.Windows;
public partial class App : Application {
  internal const string InstanceMutexName = @"Local\GymEG-Desktop-Instance";
  internal const string WakeEventName = @"Local\GymEG-Desktop-Wake";
  private static Mutex? InstanceMutex;

  protected override void OnStartup(StartupEventArgs e) {
    InstanceMutex = new Mutex(true, InstanceMutexName, out bool isPrimary);
    if (!isPrimary) {
      try {
        using var wake = EventWaitHandle.OpenExisting(WakeEventName);
        wake.Set();
      } catch {
        // Primary instance may still be initializing its wake handle.
      }
      Shutdown(0);
      return;
    }
    base.OnStartup(e);
  }

  protected override void OnExit(ExitEventArgs e) {
    try {
      InstanceMutex?.ReleaseMutex();
    } catch {
      // Secondary or unowned exit.
    }
    InstanceMutex?.Dispose();
    InstanceMutex = null;
    base.OnExit(e);
  }
}
