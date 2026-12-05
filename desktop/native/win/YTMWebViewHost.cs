using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace YTMWebViewHost
{
    internal static class NativeMethods
    {
        public const int WM_NCCALCSIZE = 0x0083;
        public const int WM_NCHITTEST = 0x0084;
        public const int WM_NCLBUTTONDOWN = 0x00A1;
        public const int WM_GETMINMAXINFO = 0x0024;
        public const int WM_SYSCOMMAND = 0x0112;

        public const int HTCLIENT = 1;
        public const int HTCAPTION = 2;
        public const int HTLEFT = 10;
        public const int HTRIGHT = 11;
        public const int HTTOP = 12;
        public const int HTTOPLEFT = 13;
        public const int HTTOPRIGHT = 14;
        public const int HTBOTTOM = 15;
        public const int HTBOTTOMLEFT = 16;
        public const int HTBOTTOMRIGHT = 17;

        public const int SW_RESTORE = 9;
        public const int SW_SHOW = 5;

        public const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
        public const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
        public const int DWMWCP_ROUND = 2;

        public const uint MONITOR_DEFAULTTONEAREST = 2;

        [StructLayout(LayoutKind.Sequential)]
        public struct POINT
        {
            public int x;
            public int y;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct NCCALCSIZE_PARAMS
        {
            public RECT rgrc0;
            public RECT rgrc1;
            public RECT rgrc2;
            public IntPtr lppos;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct MINMAXINFO
        {
            public POINT ptReserved;
            public POINT ptMaxSize;
            public POINT ptMaxPosition;
            public POINT ptMinTrackSize;
            public POINT ptMaxTrackSize;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        public struct MONITORINFO
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct MARGINS
        {
            public int cxLeftWidth;
            public int cxRightWidth;
            public int cyTopHeight;
            public int cyBottomHeight;
        }

        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool ReleaseCapture();

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        public static extern IntPtr SendMessage(IntPtr hWnd, int Msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsZoomed(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

        [DllImport("user32.dll")]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern IntPtr GetProp(IntPtr hWnd, string lpString);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern bool SetProp(IntPtr hWnd, string lpString, IntPtr hData);

        [DllImport("dwmapi.dll")]
        public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        [DllImport("dwmapi.dll")]
        public static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref MARGINS pMarInset);

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        public static extern int SetCurrentProcessExplicitAppUserModelID(string AppID);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern IntPtr LoadLibrary(string lpFileName);

        public static readonly IntPtr DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = new IntPtr(-4);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        [DllImport("shcore.dll")]
        public static extern int SetProcessDpiAwareness(int awareness);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();
    }

    internal sealed class HostOptions
    {
        public bool FocusExisting;
        public string ClassName = "YTMusicBitChordMainWindow";
        public string Url = "http://127.0.0.1:5173";
        public string Title = "BitChord+";
        public int Width = 1320;
        public int Height = 840;
        public int MinWidth = 880;
        public int MinHeight = 580;
        public bool Resizable = true;
        public string DataDir = "";
        public string LoaderDll = "";
        public string AppId = "BitChord.YouTubeMusic";
        public string RelaunchExe = "";
        public string RelaunchName = "BitChord+";
        public int ParentPid = 0;
        public bool AllowDevTools = false;

        public static HostOptions Parse(string[] args)
        {
            var opts = new HostOptions();
            foreach (var raw in args)
            {
                if (string.IsNullOrEmpty(raw)) continue;
                if (raw == "--focus-existing") { opts.FocusExisting = true; continue; }
                if (raw == "--devtools" || raw == "--devtools=1") { opts.AllowDevTools = true; continue; }
                int eq = raw.IndexOf('=');
                if (eq <= 2 || !raw.StartsWith("--")) continue;
                string key = raw.Substring(2, eq - 2);
                string val = raw.Substring(eq + 1);
                switch (key)
                {
                    case "class-name": if (!string.IsNullOrEmpty(val)) opts.ClassName = val; break;
                    case "url": if (!string.IsNullOrEmpty(val)) opts.Url = val; break;
                    case "title": if (!string.IsNullOrEmpty(val)) opts.Title = val; break;
                    case "width": int.TryParse(val, out opts.Width); break;
                    case "height": int.TryParse(val, out opts.Height); break;
                    case "min-width": int.TryParse(val, out opts.MinWidth); break;
                    case "min-height": int.TryParse(val, out opts.MinHeight); break;
                    case "resizable": opts.Resizable = val != "0" && !string.Equals(val, "false", StringComparison.OrdinalIgnoreCase); break;
                    case "data-dir": opts.DataDir = val; break;
                    case "loader-dll": opts.LoaderDll = val; break;
                    case "app-id": if (!string.IsNullOrEmpty(val)) opts.AppId = val; break;
                    case "relaunch-exe": opts.RelaunchExe = val; break;
                    case "relaunch-name": opts.RelaunchName = val; break;
                    case "parent-pid": int.TryParse(val, out opts.ParentPid); break;
                }
            }
            if (opts.Width < 320) opts.Width = 1320;
            if (opts.Height < 240) opts.Height = 840;
            if (opts.MinWidth < 320) opts.MinWidth = 880;
            if (opts.MinHeight < 240) opts.MinHeight = 580;
            return opts;
        }
    }

    internal sealed class HostForm : Form
    {
        private readonly HostOptions _opts;
        private readonly WebView2 _webView;
        private readonly System.Windows.Forms.Timer _parentTimer;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();
        private bool _isFullscreen;
        private FormWindowState _preFsWindowState = FormWindowState.Normal;
        private Rectangle _preFsBounds;
        private bool _webViewReady;

        private const int ResizeBorder = 6;
        private const int NormalFramePad = 3;

        public HostForm(HostOptions opts)
        {
            _opts = opts;
            AutoScaleMode = AutoScaleMode.None;
            Text = opts.Title;
            BackColor = Color.FromArgb(10, 10, 14);
            ForeColor = Color.White;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(opts.Width, opts.Height);
            MinimumSize = new Size(opts.MinWidth, opts.MinHeight);
            FormBorderStyle = opts.Resizable ? FormBorderStyle.Sizable : FormBorderStyle.FixedSingle;
            MaximizeBox = opts.Resizable;
            MinimizeBox = true;
            Padding = new Padding(opts.Resizable ? NormalFramePad : 0);
            DoubleBuffered = true;

            try
            {
                var ico = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (ico != null) Icon = ico;
            }
            catch { }

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(255, 10, 10, 14),
                AllowExternalDrop = false
            };
            Controls.Add(_webView);

            _parentTimer = new System.Windows.Forms.Timer { Interval = 1500 };
            _parentTimer.Tick += OnParentWatchTick;
            if (_opts.ParentPid > 0) _parentTimer.Start();

            Shown += OnFormShown;
            SizeChanged += OnFormSizeChanged;
            FormClosed += OnFormClosed;
        }

        private void OnFormClosed(object sender, FormClosedEventArgs e)
        {
            try { _parentTimer.Stop(); _parentTimer.Dispose(); } catch { }
            try { _webView.Dispose(); } catch { }
        }

        private void OnParentWatchTick(object sender, EventArgs e)
        {
            if (_opts.ParentPid <= 0) return;
            try
            {
                var p = Process.GetProcessById(_opts.ParentPid);
                if (p == null || p.HasExited)
                {
                    _parentTimer.Stop();
                    Close();
                }
            }
            catch
            {
                _parentTimer.Stop();
                Close();
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try
            {
                NativeMethods.SetProp(Handle, "BitChordHostWindow:" + _opts.ClassName, new IntPtr(1));
                int dark = 1;
                NativeMethods.DwmSetWindowAttribute(Handle, NativeMethods.DWMWA_USE_IMMERSIVE_DARK_MODE, ref dark, 4);
                int round = NativeMethods.DWMWCP_ROUND;
                NativeMethods.DwmSetWindowAttribute(Handle, NativeMethods.DWMWA_WINDOW_CORNER_PREFERENCE, ref round, 4);
                var margins = new NativeMethods.MARGINS { cxLeftWidth = 0, cxRightWidth = 0, cyTopHeight = 1, cyBottomHeight = 0 };
                NativeMethods.DwmExtendFrameIntoClientArea(Handle, ref margins);
            }
            catch { }
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == NativeMethods.WM_NCCALCSIZE && m.WParam != IntPtr.Zero)
            {
                if (NativeMethods.IsZoomed(Handle) && !_isFullscreen)
                {
                    var ncp = (NativeMethods.NCCALCSIZE_PARAMS)Marshal.PtrToStructure(m.LParam, typeof(NativeMethods.NCCALCSIZE_PARAMS));
                    var hMon = NativeMethods.MonitorFromWindow(Handle, NativeMethods.MONITOR_DEFAULTTONEAREST);
                    var mi = new NativeMethods.MONITORINFO { cbSize = Marshal.SizeOf(typeof(NativeMethods.MONITORINFO)) };
                    if (hMon != IntPtr.Zero && NativeMethods.GetMonitorInfo(hMon, ref mi))
                    {
                        ncp.rgrc0 = mi.rcWork;
                        Marshal.StructureToPtr(ncp, m.LParam, false);
                    }
                }
                m.Result = IntPtr.Zero;
                return;
            }

            if (m.Msg == NativeMethods.WM_GETMINMAXINFO)
            {
                base.WndProc(ref m);
                try
                {
                    if (!_isFullscreen)
                    {
                        var mmi = (NativeMethods.MINMAXINFO)Marshal.PtrToStructure(m.LParam, typeof(NativeMethods.MINMAXINFO));
                        var hMon = NativeMethods.MonitorFromWindow(Handle, NativeMethods.MONITOR_DEFAULTTONEAREST);
                        var mi = new NativeMethods.MONITORINFO { cbSize = Marshal.SizeOf(typeof(NativeMethods.MONITORINFO)) };
                        if (hMon != IntPtr.Zero && NativeMethods.GetMonitorInfo(hMon, ref mi))
                        {
                            mmi.ptMaxPosition.x = mi.rcWork.Left - mi.rcMonitor.Left;
                            mmi.ptMaxPosition.y = mi.rcWork.Top - mi.rcMonitor.Top;
                            mmi.ptMaxSize.x = mi.rcWork.Right - mi.rcWork.Left;
                            mmi.ptMaxSize.y = mi.rcWork.Bottom - mi.rcWork.Top;
                        }
                        mmi.ptMinTrackSize.x = MinimumSize.Width;
                        mmi.ptMinTrackSize.y = MinimumSize.Height;
                        Marshal.StructureToPtr(mmi, m.LParam, true);
                    }
                }
                catch { }
                return;
            }

            if (m.Msg == NativeMethods.WM_NCHITTEST && _opts.Resizable && WindowState == FormWindowState.Normal && !_isFullscreen)
            {
                int lparam = m.LParam.ToInt32();
                int x = (short)(lparam & 0xFFFF);
                int y = (short)((lparam >> 16) & 0xFFFF);
                var pt = PointToClient(new Point(x, y));
                bool left = pt.X <= ResizeBorder;
                bool right = pt.X >= ClientSize.Width - ResizeBorder;
                bool top = pt.Y <= ResizeBorder;
                bool bottom = pt.Y >= ClientSize.Height - ResizeBorder;

                if (top && left) { m.Result = (IntPtr)NativeMethods.HTTOPLEFT; return; }
                if (top && right) { m.Result = (IntPtr)NativeMethods.HTTOPRIGHT; return; }
                if (bottom && left) { m.Result = (IntPtr)NativeMethods.HTBOTTOMLEFT; return; }
                if (bottom && right) { m.Result = (IntPtr)NativeMethods.HTBOTTOMRIGHT; return; }
                if (left) { m.Result = (IntPtr)NativeMethods.HTLEFT; return; }
                if (right) { m.Result = (IntPtr)NativeMethods.HTRIGHT; return; }
                if (top) { m.Result = (IntPtr)NativeMethods.HTTOP; return; }
                if (bottom) { m.Result = (IntPtr)NativeMethods.HTBOTTOM; return; }
            }

            base.WndProc(ref m);
        }

        private void OnFormSizeChanged(object sender, EventArgs e)
        {
            UpdateFramePadding();
            PushWindowState();
        }

        private void UpdateFramePadding()
        {
            int want = (_isFullscreen || WindowState == FormWindowState.Maximized || !_opts.Resizable) ? 0 : NormalFramePad;
            if (Padding.Left != want) Padding = new Padding(want);
        }

        private async void OnFormShown(object sender, EventArgs e)
        {
            try
            {
                if (!string.IsNullOrEmpty(_opts.LoaderDll) && File.Exists(_opts.LoaderDll))
                {
                    try { NativeMethods.LoadLibrary(_opts.LoaderDll); } catch { }
                    try
                    {
                        var dir = Path.GetDirectoryName(_opts.LoaderDll);
                        if (!string.IsNullOrEmpty(dir))
                        {
                            CoreWebView2Environment.SetLoaderDllFolderPath(dir);
                        }
                    }
                    catch { }
                }

                string userData = string.IsNullOrEmpty(_opts.DataDir) ? null : _opts.DataDir;
                var env = await CoreWebView2Environment.CreateAsync(null, userData, null);
                await _webView.EnsureCoreWebView2Async(env);

                var core = _webView.CoreWebView2;
                var settings = core.Settings;
                settings.AreDefaultContextMenusEnabled = false;
                settings.IsStatusBarEnabled = false;
                settings.IsZoomControlEnabled = false;
                settings.IsBuiltInErrorPageEnabled = false;
                settings.AreBrowserAcceleratorKeysEnabled = false;
                settings.AreDevToolsEnabled = _opts.AllowDevTools;
                settings.IsGeneralAutofillEnabled = false;
                settings.IsPasswordAutosaveEnabled = false;

                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "window.__BITCHORD_WIN_HOST__ = true;" +
                    "try { document.documentElement.classList.add('win-native-host'); } catch(e){}"
                );

                core.WebMessageReceived += OnWebMessageReceived;
                core.ContainsFullScreenElementChanged += OnContainsFullScreenElementChanged;
                core.NavigationCompleted += (s, args) => PushWindowState();
                core.NewWindowRequested += OnNewWindowRequested;
                core.DocumentTitleChanged += (s, args) =>
                {
                    try
                    {
                        var t = core.DocumentTitle;
                        if (!string.IsNullOrEmpty(t)) Text = t;
                    }
                    catch { }
                };

                _webViewReady = true;
                _webView.Source = new Uri(_opts.Url);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                Environment.ExitCode = 2;
                Close();
            }
            catch
            {
                Environment.ExitCode = 2;
                Close();
            }
        }

        private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            try
            {
                string uri = e.Uri ?? "";
                if (uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                    uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
                {
                    Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
                }
            }
            catch { }
        }

        private void OnContainsFullScreenElementChanged(object sender, object e)
        {
            try
            {
                bool fs = _webView.CoreWebView2 != null && _webView.CoreWebView2.ContainsFullScreenElement;
                SetMonitorFullscreen(fs);
            }
            catch { }
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                var raw = e.TryGetWebMessageAsString();
                if (string.IsNullOrEmpty(raw)) return;
                var map = _json.Deserialize<Dictionary<string, object>>(raw);
                if (map == null || !map.ContainsKey("type")) return;
                var type = Convert.ToString(map["type"]) ?? "";
                switch (type)
                {
                    case "window:minimize":
                        WindowState = FormWindowState.Minimized;
                        break;
                    case "window:maximize":
                        if (_isFullscreen) SetMonitorFullscreen(false);
                        WindowState = (WindowState == FormWindowState.Maximized)
                            ? FormWindowState.Normal
                            : FormWindowState.Maximized;
                        UpdateFramePadding();
                        PushWindowState();
                        break;
                    case "window:close":
                    case "window:quit":
                        Close();
                        break;
                    case "window:drag":
                        if (!_isFullscreen)
                        {
                            NativeMethods.ReleaseCapture();
                            NativeMethods.SendMessage(Handle, NativeMethods.WM_NCLBUTTONDOWN, (IntPtr)NativeMethods.HTCAPTION, IntPtr.Zero);
                        }
                        break;
                    case "window:fullscreen-enter":
                        SetMonitorFullscreen(true);
                        break;
                    case "window:fullscreen-exit":
                        SetMonitorFullscreen(false);
                        break;
                    case "window:get-state":
                        PushWindowState();
                        break;
                }
            }
            catch { }
        }

        private void SetMonitorFullscreen(bool enable)
        {
            if (enable == _isFullscreen) return;
            _isFullscreen = enable;
            if (enable)
            {
                _preFsWindowState = WindowState;
                _preFsBounds = Bounds;
                UpdateFramePadding();
                var screen = Screen.FromHandle(Handle);
                if (WindowState == FormWindowState.Maximized)
                {
                    WindowState = FormWindowState.Normal;
                }
                Bounds = screen.Bounds;
            }
            else
            {
                UpdateFramePadding();
                if (_preFsWindowState == FormWindowState.Maximized)
                {
                    WindowState = FormWindowState.Maximized;
                }
                else if (_preFsBounds.Width > 200 && _preFsBounds.Height > 150)
                {
                    Bounds = _preFsBounds;
                }
            }
            UpdateFramePadding();
            PushWindowState();
        }

        private void PushWindowState()
        {
            if (!_webViewReady || _webView.CoreWebView2 == null) return;
            try
            {
                bool maximized = WindowState == FormWindowState.Maximized;
                string script = string.Format(
                    "window.__BITCHORD_WINDOW_STATE__={{maximized:{0},fullscreen:{1}}};window.dispatchEvent(new CustomEvent('bitchord:window-state',{{detail:window.__BITCHORD_WINDOW_STATE__}}));",
                    maximized ? "true" : "false",
                    _isFullscreen ? "true" : "false"
                );
                _webView.CoreWebView2.ExecuteScriptAsync(script);
            }
            catch { }
        }
    }

    internal static class Program
    {
        private static readonly Dictionary<string, byte[]> EmbeddedAssemblies = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);

        [STAThread]
        private static int Main(string[] args)
        {
            AppDomain.CurrentDomain.AssemblyResolve += OnAssemblyResolve;
            return RunApp(args);
        }

        private static Assembly OnAssemblyResolve(object sender, ResolveEventArgs args)
        {
            try
            {
                string simpleName = new AssemblyName(args.Name).Name;
                if (EmbeddedAssemblies.ContainsKey(simpleName))
                {
                    return Assembly.Load(EmbeddedAssemblies[simpleName]);
                }

                var self = Assembly.GetExecutingAssembly();
                string[] resNames = self.GetManifestResourceNames();
                foreach (string resName in resNames)
                {
                    if (resName.EndsWith(simpleName + ".dll", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(resName, simpleName, StringComparison.OrdinalIgnoreCase))
                    {
                        using (var stream = self.GetManifestResourceStream(resName))
                        {
                            if (stream == null) continue;
                            byte[] data = new byte[stream.Length];
                            int read = 0;
                            while (read < data.Length)
                            {
                                int n = stream.Read(data, read, data.Length - read);
                                if (n <= 0) break;
                                read += n;
                            }
                            EmbeddedAssemblies[simpleName] = data;
                            return Assembly.Load(data);
                        }
                    }
                }
            }
            catch { }
            return null;
        }

        private static void EnableDpiAwareness()
        {
            try
            {
                if (NativeMethods.SetProcessDpiAwarenessContext(NativeMethods.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2))
                    return;
            }
            catch { }
            try
            {
                NativeMethods.SetProcessDpiAwareness(2); // Process_Per_Monitor_DPI_Aware
                return;
            }
            catch { }
            try { NativeMethods.SetProcessDPIAware(); } catch { }
        }

        private static int RunApp(string[] args)
        {
            var opts = HostOptions.Parse(args);

            if (opts.FocusExisting)
            {
                bool found = TryFocusExisting(opts.ClassName);
                return found ? 0 : 1;
            }

            EnableDpiAwareness();

            if (!string.IsNullOrEmpty(opts.AppId))
            {
                try { NativeMethods.SetCurrentProcessExplicitAppUserModelID(opts.AppId); } catch { }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            var form = new HostForm(opts);
            Application.Run(form);
            return Environment.ExitCode;
        }

        private static bool TryFocusExisting(string className)
        {
            IntPtr foundHwnd = IntPtr.Zero;
            string propName = "BitChordHostWindow:" + className;
            NativeMethods.EnumWindows((hwnd, lp) =>
            {
                if (NativeMethods.GetProp(hwnd, propName) != IntPtr.Zero)
                {
                    foundHwnd = hwnd;
                    return false;
                }
                return true;
            }, IntPtr.Zero);

            if (foundHwnd == IntPtr.Zero) return false;
            if (NativeMethods.IsIconic(foundHwnd))
            {
                NativeMethods.ShowWindow(foundHwnd, NativeMethods.SW_RESTORE);
            }
            else if (!NativeMethods.IsWindowVisible(foundHwnd))
            {
                NativeMethods.ShowWindow(foundHwnd, NativeMethods.SW_SHOW);
            }
            NativeMethods.SetForegroundWindow(foundHwnd);
            return true;
        }
    }
}
