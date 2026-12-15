namespace GymOS.Windows;
public static class DeploymentOrigin {
 public const string Current="https://gymeg.com";
 public static string Resolve(string? value){
  if(!Uri.TryCreate(value,UriKind.Absolute,out var uri)||!string.IsNullOrEmpty(uri.UserInfo)||uri.AbsolutePath!="/"||!string.IsNullOrEmpty(uri.Query)||!string.IsNullOrEmpty(uri.Fragment))throw new InvalidOperationException("Set an HTTPS deployment origin in gymos.json.");
  // HTTPS everywhere except loopback, where the traffic never leaves the machine: that exception is
  // what lets the update proof run on a CI machine whose trust store cannot be changed without a
  // dialog nobody can answer. A remote origin still has to be HTTPS.
  if(uri.Scheme!="https"&&!(uri.Scheme=="http"&&uri.IsLoopback))throw new InvalidOperationException("Set an HTTPS deployment origin in gymos.json.");
  // Keep customer-owned deployment origins, but migrate known retired public hosts.
  if(new[]{"gymeg.vercel.app","pushtorq.vercel.app","gymos-enterprise.vercel.app","gym-os-liart.vercel.app","gymos-web-pulse.bouncybowl4.chatgpt.site"}.Contains(uri.Host,StringComparer.OrdinalIgnoreCase))return Current;
  return uri.GetLeftPart(UriPartial.Authority);
 }
}
