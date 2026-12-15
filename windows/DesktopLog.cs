using System;
using System.IO;

namespace GymOS.Windows;

/// <summary>
/// Append-only record of what the desktop shell did, in %LOCALAPPDATA%\GymOS\desktop.log.
/// The update path keeps its own update.log (that contract is what the update proof reads); this
/// file covers everything else - music, notifications, the window itself - so a machine that
/// misbehaves can be diagnosed from the machine instead of from a guess.
/// </summary>
public static class DesktopLog {
 public static void Write(string category,string message){
  try{
   var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GymOS");
   Directory.CreateDirectory(root);
   File.AppendAllText(Path.Combine(root,"desktop.log"),DateTimeOffset.Now.ToString("yyyy-MM-dd HH:mm:ss")+" "+category+" "+message+Environment.NewLine);
  }catch{/* a log that cannot be written must never stop the app */}
 }
}
