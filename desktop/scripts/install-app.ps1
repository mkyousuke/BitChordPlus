[CmdletBinding()]
param()
$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$BuiltExe = Join-Path $ProjectRoot "build-exe\YT-Music-BitChord.exe"
$BackupExe = Join-Path $ProjectRoot "backup\YT-Music-BitChord-v2.2.5.exe"
$InstallDir = "C:\Users\Maxime\AppData\Local\Programs\YT-Music-BitChord"
$InstalledExe = Join-Path $InstallDir "YT-Music-BitChord.exe"
$InfoPath = Join-Path $InstallDir ".install-info.json"
$DataDir = Join-Path $env:LOCALAPPDATA "YT-Music-BitChord"
$LockFile = Join-Path $DataDir "instance.json"

if (-not (Test-Path -LiteralPath $BuiltExe)) {
  throw "Exécutable compilé introuvable : $BuiltExe"
}
if ((Get-Item -LiteralPath $BuiltExe).Length -lt 50MB) {
  throw "L'exécutable compilé semble invalide (< 50 Mo) : $BuiltExe"
}
if (-not (Test-Path -LiteralPath $BackupExe)) {
  throw "Sauvegarde v2.2.5 introuvable : $BackupExe. Installation interrompue par sécurité."
}

Write-Host "1/4 Arrêt propre de l'instance en cours..."
if (Test-Path -LiteralPath $LockFile) {
  try {
    $inst = [System.IO.File]::ReadAllText($LockFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($inst -and $inst.port) {
      $wc = New-Object System.Net.WebClient
      $wc.Headers.Add("Content-Type", "application/json")
      [void]$wc.UploadString("http://127.0.0.1:$($inst.port)/api/internal/shutdown", "POST", "{}")
      Start-Sleep -Milliseconds 1200
    }
  } catch {}
}

$deadline = (Get-Date).AddSeconds(4)
while ((Get-Date) -lt $deadline) {
  $procs = Get-Process -Name "YT-Music-BitChord", "YTM-WebViewHost" -ErrorAction SilentlyContinue
  if (-not $procs) { break }
  if ((Get-Date) -gt $deadline.AddSeconds(-2)) {
    $procs | Stop-Process -Force -ErrorAction SilentlyContinue
  }
  Start-Sleep -Milliseconds 300
}

Write-Host "2/4 Déploiement de YT-Music-BitChord.exe v4.0.8..."
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Copy-Item -LiteralPath $BuiltExe -Destination $InstalledExe -Force

Write-Host "3/4 Mise à jour des métadonnées et du registre Windows..."
$info = [ordered]@{
  appId            = "YTMusicBitChord"
  appName          = "YouTube Music — BitChord"
  exeName          = "YT-Music-BitChord.exe"
  version          = "4.0.8"
  installDir       = $InstallDir
  exePath          = $InstalledExe
  icoPath          = (Join-Path $InstallDir "app.ico")
  uninstallPs1Path = (Join-Path $InstallDir "uninstall.ps1")
  desktopShortcut  = "C:\Users\Maxime\Desktop\YouTube Music — BitChord.lnk"
  startMenuDir     = "C:\Users\Maxime\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\YouTube Music — BitChord"
  installedAt      = "2026-11-16T11:09:51.767Z"
  updatedAt        = (Get-Date).ToUniversalTime().ToString("o")
}
[System.IO.File]::WriteAllText($InfoPath, ($info | ConvertTo-Json -Depth 4), [System.Text.Encoding]::UTF8)

$regKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\YTMusicBitChord"
if (Test-Path -LiteralPath $regKey) {
  Set-ItemProperty -LiteralPath $regKey -Name "DisplayVersion" -Value "4.0.8" -ErrorAction SilentlyContinue
}

Write-Host "4/4 Lancement de YouTube Music — BitChord v4.0.8..."
Start-Sleep -Milliseconds 900
$launched = $false
for ($i = 0; $i -lt 5; $i++) {
  try {
    Start-Process -FilePath $InstalledExe -WorkingDirectory $InstallDir -ErrorAction Stop
    $launched = $true
    break
  } catch {
    Start-Sleep -Milliseconds 800
  }
}
if (-not $launched) {
  throw "Impossible de lancer $InstalledExe après la copie."
}
Write-Host "Installation terminée avec succès."
