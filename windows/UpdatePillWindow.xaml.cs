using System;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;

namespace GymOS.Windows;

// The pill is its own top-level window, not a Border inside the shell.
//
// Measured on 23 December: the pill sat at a real rectangle inside the window (814,661 182x31) and
// not one of its pixels reached the screen. WebView2 draws over every WPF element in the same
// window whatever its Panel.ZIndex, so the pill and the splash were both invisible over the page.
// A separate window is a separate surface: it is drawn above the page, and it stays visible when
// the page itself fails to load, which is exactly when an update matters most.
public partial class UpdatePillWindow : Window {
 [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
 [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
 [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr handle, out RECT rect);
 [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr handle, ref POINT point);
 [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr handle, IntPtr insertAfter, int x, int y, int width, int height, uint flags);
 const uint NoSize = 0x0001, NoZOrder = 0x0004, NoActivate = 0x0010;
 const int Corner = 18;

 internal event EventHandler? PillClicked;

 internal UpdateService.Manifest? Offered { get; private set; }

 internal UpdatePillWindow() {
  InitializeComponent();
  UpdatePillButton.Click += (_, _) => PillClicked?.Invoke(this, EventArgs.Empty);
  SizeChanged += (_, _) => Place();
 }

 // One corner, one message: an offered update replaces the failed-check line instead of stacking on
 // top of it.
 internal void Offer(string text, UpdateService.Manifest? manifest) {
  Offered = manifest;
  UpdatePillText.Text = text;
  UpdatePill.Visibility = Visibility.Visible;
  UpdateNote.Visibility = Visibility.Collapsed;
  Reveal();
 }

 internal void Say(string text) { UpdatePillText.Text = text; }

 internal void Clear() {
  Offered = null;
  UpdatePill.Visibility = Visibility.Collapsed;
  if (UpdateNote.Visibility != Visibility.Visible) Hide();
 }

 internal void Note() {
  UpdateNoteText.Text = "تعذر التحقق من التحديث / Could not check for updates";
  UpdateNote.Visibility = Visibility.Visible;
  Reveal();
 }

 internal void ClearNote() {
  UpdateNote.Visibility = Visibility.Collapsed;
  if (UpdatePill.Visibility != Visibility.Visible) Hide();
 }

 internal void SetBusy(bool busy) {
  UpdatePillButton.IsEnabled = !busy;
  UpdatePillButton.Cursor = busy ? null : Cursors.Hand;
 }

 void Reveal() {
  if (!IsVisible) Show();
  Place();
  UpdateLayout();
  Place();
 }

 // Bottom-right of the owner's client area, 18 device pixels in, the corner the Border used to sit
 // in. SetWindowPos in device pixels: Window.Left/Top are DIPs and mixing the two drifts by the
 // title bar and the DPI scale.
 internal void Place() {
  var owner = Owner;
  if (owner == null) return;
  var mine = new WindowInteropHelper(this).Handle;
  var theirs = new WindowInteropHelper(owner).Handle;
  if (mine == IntPtr.Zero || theirs == IntPtr.Zero) return;
  if (!GetClientRect(theirs, out var client)) return;
  var origin = new POINT();
  if (!ClientToScreen(theirs, ref origin)) return;
  var scale = VisualTreeHelper.GetDpi(this).DpiScaleX;
  var width = (int)Math.Ceiling(ActualWidth * scale);
  var height = (int)Math.Ceiling(ActualHeight * scale);
  var inset = (int)Math.Round(Corner * scale);
  SetWindowPos(mine, IntPtr.Zero, origin.X + client.Right - width - inset, origin.Y + client.Bottom - height - inset, 0, 0, NoSize | NoZOrder | NoActivate);
 }
}
