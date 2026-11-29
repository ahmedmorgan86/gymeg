namespace GymOS.Windows;
using System.Text.RegularExpressions;
// Google sign-in runs inside the app window: the OAuth state and nonce cookies
// are set in this WebView, so the callback only succeeds when Google returns
// to the same WebView. Sending accounts.google.* to the system browser made the
// callback arrive without those cookies and fail with google_failed.
public static class GoogleSignIn {
 static readonly Regex AccountsHost=new(@"^accounts\.google\.(com|com\.eg|co\.[a-z]{2})$",RegexOptions.CultureInvariant|RegexOptions.IgnoreCase);
 public static bool IsHost(Uri uri)=>uri.Scheme=="https"&&uri.IsDefaultPort&&string.IsNullOrEmpty(uri.UserInfo)&&AccountsHost.IsMatch(uri.Host);
}
