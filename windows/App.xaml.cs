using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
namespace GymOS.Windows;
public partial class App : Application {
  internal const string InstanceMutexName = @"Local\GymEG-Desktop-Instance";
  internal const string WakeEventName = @"Local\GymEG-Desktop-Wake";
  private static Mutex? InstanceMutex;

  protected override void OnStartup(StartupEventArgs e) {
    // A CI entry point that exercises the production update path without a mouse: the app hands the
    // verified installer to the same detached updater the banner uses, and exits. It exists so the
    // update can be proven end to end on a real Windows machine instead of only in source tests.
    if (e.Args.Length == 2 && e.Args[0] == "--apply-update" && File.Exists(e.Args[1])) {
      UpdateService.StartDetachedUpdater(e.Args[1]);
      Shutdown(0);
      return;
    }
    // If the last update's helper never got to record the installer's result, finish the record
    // now. It reads two small files, runs off the UI thread, and never throws, so it cannot delay
    // or block the window.
    _ = Task.Run(UpdateService.RecordPendingInstallResult);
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
