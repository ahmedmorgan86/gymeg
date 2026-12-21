using System;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace GymOS.Windows;

/// <summary>
/// Dispatches turnstile / door relay open pulses strictly to private LAN or loopback endpoints.
/// </summary>
public static class GateRelay {
  // Fifteen seconds, not three. The device smoke test asks the mock relay for a 1.5-2 second
  // pulse and then waits for the answer, so the old 3 second ceiling was barely above the work
  // it was timing and went red on a cold runner with a plain TaskCanceledException (PR #774's
  // head, step 4). The relay itself is a local request; nothing here waits on a remote service,
  // so the ceiling exists only to stop a hung call, not to police latency.
  private static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(15) };
  private static readonly string[] BlockedHeaders = { "host", "content-length", "transfer-encoding", "connection" };

  public static bool IsPrivateLanHost(string host) {
    if (string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase)) return true;
    if (!IPAddress.TryParse(host, out var ip)) return false;
    if (IPAddress.IsLoopback(ip)) return true;
    var b = ip.GetAddressBytes();
    if (b.Length != 4) return false;
    if (b[0] == 10) return true;
    if (b[0] == 192 && b[1] == 168) return true;
    if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return true;
    return false;
  }

  public static async Task<(bool Ok, string Detail)> OpenAsync(string protocol, string endpoint, int pulseMs, string method = "POST", string headers = "", string body = "") {
    if (string.IsNullOrWhiteSpace(endpoint)) return (false, "Empty endpoint");
    var clampedMs = Math.Clamp(pulseMs, 200, 10000);

    if (protocol == "http-custom") {
      var m = (method ?? "").Trim().ToUpperInvariant();
      if (m != "GET" && m != "POST") return (false, "Method must be GET or POST");
      var url = endpoint.Replace("{pulseMs}", clampedMs.ToString()).Replace("{pulseSec}", (clampedMs / 1000.0).ToString("0.###", System.Globalization.CultureInfo.InvariantCulture)).Trim();
      if (!Uri.TryCreate(url, UriKind.Absolute, out var cu) || (cu.Scheme != "http" && cu.Scheme != "https") || !IsPrivateLanHost(cu.Host)) {
        return (false, "Only private LAN or localhost HTTP endpoints are allowed");
      }
      using var req = new HttpRequestMessage(m == "GET" ? HttpMethod.Get : HttpMethod.Post, cu);
      var lines = (headers ?? "").Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
      if (lines.Length > 8) return (false, "At most 8 headers");
      string? contentType = null;
      foreach (var line in lines) {
        var i = line.IndexOf(':');
        if (i <= 0) return (false, "Bad header line");
        var name = line[..i].Trim(); var val = line[(i + 1)..].Trim();
        if (name.Length > 100 || val.Length > 500 || name.Any(ch => ch <= ' ' || ch > '~')) return (false, "Bad header line");
        if (Array.IndexOf(BlockedHeaders, name.ToLowerInvariant()) >= 0) return (false, "Header not allowed: " + name);
        if (name.Equals("Content-Type", StringComparison.OrdinalIgnoreCase)) { contentType = val; continue; }
        if (!req.Headers.TryAddWithoutValidation(name, val)) return (false, "Bad header: " + name);
      }
      if (m == "POST") {
        var b = (body ?? "").Replace("{pulseMs}", clampedMs.ToString()).Replace("{pulseSec}", (clampedMs / 1000.0).ToString("0.###", System.Globalization.CultureInfo.InvariantCulture));
        if (b.Length > 2000) return (false, "Body too long");
        req.Content = new StringContent(b, Encoding.UTF8, string.IsNullOrWhiteSpace(contentType) ? "application/json" : contentType);
      }
      using var cr = await Http.SendAsync(req);
      return (cr.IsSuccessStatusCode, $"HTTP {(int)cr.StatusCode}");
    }

    if (protocol == "http-relay") {
      if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var uri) ||
          (uri.Scheme != "http" && uri.Scheme != "https") ||
          !IsPrivateLanHost(uri.Host)) {
        return (false, "Only private LAN or localhost HTTP relay endpoints are allowed");
      }
      var payload = JsonSerializer.Serialize(new { action = "open", pulseMs = clampedMs });
      using var content = new StringContent(payload, Encoding.UTF8, "application/json");
      using var resp = await Http.PostAsync(uri, content);
      return (resp.IsSuccessStatusCode, $"HTTP {(int)resp.StatusCode}");
    }

    var parts = endpoint.Trim().Split(':');
    var host = parts[0];
    var port = parts.Length > 1 && int.TryParse(parts[1], out var p) ? p : 4370;
    if (!IsPrivateLanHost(host) || port < 1 || port > 65535) {
      return (false, "Only private LAN host:port endpoints are allowed");
    }
    using var client = new TcpClient();
    // Same reasoning as the request timeout above: ten seconds to open a socket to a host that
    // has already been validated as LAN-only, which on a cold Windows runner can take a second
    // or two before the first connection succeeds.
    await client.ConnectAsync(host, port).WaitAsync(TimeSpan.FromSeconds(10));
    var cmd = Encoding.ASCII.GetBytes($"OPEN:{clampedMs}\n");
    await client.GetStream().WriteAsync(cmd);
    return (true, $"TCP {host}:{port}");
  }
}
