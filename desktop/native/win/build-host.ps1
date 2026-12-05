$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
  throw "Compilateur C# introuvable : $csc"
}

$wvPkg = Get-ChildItem (Join-Path $env:USERPROFILE ".nuget\packages\microsoft.web.webview2") -Directory |
  Sort-Object Name -Descending | Select-Object -First 1
if (-not $wvPkg) {
  throw "Package NuGet Microsoft.Web.WebView2 introuvable."
}

$coreDll = Join-Path $wvPkg.FullName "lib\net462\Microsoft.Web.WebView2.Core.dll"
$winFormsDll = Join-Path $wvPkg.FullName "lib\net462\Microsoft.Web.WebView2.WinForms.dll"
$iconPath = Join-Path $scriptDir "app.ico"
$manifestPath = Join-Path $scriptDir "app.manifest"
$srcPath = Join-Path $scriptDir "YTMWebViewHost.cs"
$outExe = Join-Path $scriptDir "YTM-WebViewHost.exe"

Write-Host "Compilation de $outExe avec WebView2 $($wvPkg.Name)..."

$args = @(
  "/nologo",
  "/target:winexe",
  "/platform:x64",
  "/optimize+",
  "/out:$outExe",
  "/win32icon:$iconPath",
  "/win32manifest:$manifestPath",
  "/reference:System.dll",
  "/reference:System.Core.dll",
  "/reference:System.Drawing.dll",
  "/reference:System.Windows.Forms.dll",
  "/reference:System.Web.Extensions.dll",
  "/reference:$coreDll",
  "/reference:$winFormsDll",
  "/resource:$coreDll,Microsoft.Web.WebView2.Core.dll",
  "/resource:$winFormsDll,Microsoft.Web.WebView2.WinForms.dll",
  "$srcPath"
)

& $csc @args
if ($LASTEXITCODE -ne 0) {
  throw "Echec compilation csc.exe (code $LASTEXITCODE)"
}

Write-Host "OK: $outExe ($((Get-Item $outExe).Length) octets)"
