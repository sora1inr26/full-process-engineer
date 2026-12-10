param(
  [switch]$SkipBuild,
  [switch]$NoShortcut
)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
Set-Location $root
$out = Join-Path $root 'release\FPE'
$temp = Join-Path $root 'release\electron-build'

$listener = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
  throw 'FPE is still running on 8787. Quit it from the tray before packaging.'
}

if (-not $SkipBuild) {
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'npm run build failed' }
}

$electronZip = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'electron\Cache') -Recurse -Filter 'electron-v45.7.0-win32-x64.zip' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $electronZip) { throw 'Electron runtime cache not found. Run npm install electron once.' }

if (Test-Path $temp) { Remove-Item -Recurse -Force $temp }
New-Item -ItemType Directory -Force -Path $temp | Out-Null
Expand-Archive -LiteralPath $electronZip.FullName -DestinationPath $temp -Force
Rename-Item -Path (Join-Path $temp 'electron.exe') -NewName 'FPE.exe'

$asar = Join-Path $root 'node_modules\.bin\asar.cmd'
& $asar pack (Join-Path $root 'packaging\electron') (Join-Path $temp 'resources\app.asar')
if ($LASTEXITCODE -ne 0) { throw 'app.asar packaging failed' }

Copy-Item -Recurse -Force (Join-Path $root 'dist') (Join-Path $temp 'dist')
Copy-Item -Recurse -Force (Join-Path $root 'skills') (Join-Path $temp 'skills')
Copy-Item -Force (Join-Path $root 'packaging\app.ico') (Join-Path $temp 'app.ico')
Copy-Item -Force (Join-Path $root 'packaging\README.txt') (Join-Path $temp 'README.txt')
Copy-Item -Force (Join-Path $root 'THIRD_PARTY_NOTICES.md') (Join-Path $temp 'THIRD_PARTY_NOTICES.md')
Copy-Item -Force (Get-Command node.exe).Source (Join-Path $temp 'node.exe')

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
Move-Item $temp $out

& node (Join-Path $root 'packaging\snapshot-data.mjs') (Join-Path $root 'data') (Join-Path $out 'data')
if ($LASTEXITCODE -ne 0) { throw 'data snapshot failed' }

if (-not $NoShortcut) {
  $ws = New-Object -ComObject WScript.Shell
  $lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'FPE.lnk'
  $sc = $ws.CreateShortcut($lnk)
  $sc.TargetPath = "$out\FPE.exe"
  $sc.WorkingDirectory = $out
  $sc.IconLocation = "$out\app.ico,0"
  $sc.Description = 'FPE · Full Process Engineer'
  $sc.Save()
  $programs = Join-Path ([Environment]::GetFolderPath('Programs')) 'FPE'
  New-Item -ItemType Directory -Force -Path $programs | Out-Null
  $start = $ws.CreateShortcut((Join-Path $programs 'FPE.lnk'))
  $start.TargetPath = "$out\FPE.exe"
  $start.WorkingDirectory = $out
  $start.IconLocation = "$out\app.ico,0"
  $start.Description = 'FPE · Full Process Engineer'
  $start.Save()
  Write-Output "Desktop shortcut: $lnk"
}

$size = (Get-ChildItem $out -Recurse -File | Measure-Object -Property Length -Sum).Sum
Write-Output "Electron app: $out"
Write-Output ("Size: " + [math]::Round($size / 1MB, 1) + " MB")
exit 0
