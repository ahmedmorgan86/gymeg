namespace GymOS.Windows;

/// <summary>
/// The one place the desktop app's version comes from: the assembly version, which the build takes
/// from GymOS.Windows.csproj. The update banner, the About box and the site's download label all read
/// this same number, so they cannot disagree.
/// </summary>
public static class AppInfo {
 public static string Version {get;}=typeof(AppInfo).Assembly.GetName().Version?.ToString(3)??"0.0.0";
}
