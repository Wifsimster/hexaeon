# Met le jeu compilé dans son installeur.
#   pwsh tools/installer/build.ps1 -Exe target/release/hexaeon.exe -Version 0.1.0 -Out release
param([Parameter(Mandatory)][string]$Exe, [Parameter(Mandatory)][string]$Version, [string]$Out = 'release')
$ErrorActionPreference = 'Stop'
$said = (Get-Item $Exe).VersionInfo.ProductVersion
if ($said -ne $Version) { throw "Le programme dit $said, pas $Version : compiler avec HEXAEON_VERSION=$Version." }

# Sur les machines de GitHub, puis là où Tauri le pose sur un poste de travail.
$bins = @(if ($env:WIX) { "$($env:WIX.TrimEnd('\'))\bin" }) + "$env:LOCALAPPDATA\tauri\WixTools314"
$wix = $bins | Where-Object { Test-Path "$_\candle.exe" } | Select-Object -First 1
if (-not $wix) { throw 'WiX 3.14 est introuvable.' }

New-Item -ItemType Directory -Force $Out | Out-Null
$work = Join-Path ([IO.Path]::GetTempPath()) "hexaeon-msi-$PID"
$icon = Resolve-Path "$PSScriptRoot/../../crates/client/icon.ico"
& "$wix\candle.exe" -nologo -arch x64 "-dVersion=$Version" "-dExe=$(Resolve-Path $Exe)" "-dIcon=$icon" -out "$work\hexaeon.wixobj" "$PSScriptRoot\hexaeon.wxs"
if ($LASTEXITCODE) { throw 'candle a échoué.' }
# Trois avertissements sur des choix voulus : REINSTALLMODE (40), revenir en arrière (61), un dossier personnel (91).
& "$wix\light.exe" -nologo -spdb -sice:ICE40 -sice:ICE61 -sice:ICE91 -out "$Out\Hexaeon.msi" "$work\hexaeon.wixobj"
if ($LASTEXITCODE) { throw 'light a échoué.' }
Remove-Item -Recurse -Force $work
Copy-Item $Exe "$Out\Hexaeon.exe" -Force
Get-Item "$Out\Hexaeon.*" | Select-Object Name, Length
