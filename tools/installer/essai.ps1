# Installe le jeu, y joue par son raccourci, le répare et le désinstalle, comme quelqu'un le ferait.
# Retire donc le jeu s'il est déjà installé ici ; les réglages, eux, restent.
#   pwsh tools/installer/essai.ps1 -Msi release/Hexaeon.msi -Version 0.1.0
param([Parameter(Mandatory)][string]$Msi, [Parameter(Mandatory)][string]$Version, [string]$Folder = 'essai', [int]$Max = 600)
$ErrorActionPreference = 'Stop'

$home_ = "$env:LOCALAPPDATA\Programs\Hexaeon"
$game = "$home_\Hexaeon.exe"
$links = 'Desktop', 'Programs' | ForEach-Object { "$([Environment]::GetFolderPath($_))\Hexaeon.lnk" }
$report = Join-Path ([IO.Path]::GetTempPath()) 'hexaeon-msi.log'
function Assert($ok, $message) { if (-not $ok) { throw $message } }
function Msiexec($verb) {
    # 1618 : Windows installe déjà autre chose, on attend son tour.
    for ($try = 0; $try -lt 40; $try++) {
        $done = Start-Process msiexec -ArgumentList "$verb `"$(Resolve-Path $Msi)`" /qn /l*v `"$report`"" -Wait -PassThru
        if ($done.ExitCode -ne 1618) { break }
        Start-Sleep 15
    }
    if ($done.ExitCode) { Get-Content $report -Tail 80 }
    Assert ($done.ExitCode -eq 0) "msiexec $verb a échoué : $($done.ExitCode)"
}

Msiexec '/i'
foreach ($file in @($game) + $links) { Assert (Test-Path $file) "il manque $file" }
Assert ((Get-Item $game).VersionInfo.ProductVersion -eq $Version) 'ce n''est pas la bonne version'
$target = (New-Object -ComObject WScript.Shell).CreateShortcut($links[0]).TargetPath
Assert ($target -eq $game) "le raccourci ouvre $target"

# Une minute de jeu, avec des réglages à part. Sans carte graphique, le jeu choisit de lui-même la qualité légère la première
# fois (`look::detail`) ; un réglage déjà là l'en empêche, et la haute manque de mémoire ici.
New-Item -ItemType Directory -Force "$Folder/Hexaeon" | Out-Null
$here = (Resolve-Path $Folder).Path
'{"name":"Essai","updates":false,"learned":true,"details":{"shadows":1,"grass":1,"reach":0,"bloom":false,"smooth":"Fxaa","render":75}}' | Set-Content "$here/Hexaeon/settings.json"
$appdata = $env:APPDATA
$env:APPDATA = $here
$script = 'attend 4; photo menu; clique 15,46; attend 2; tape Entree; attend 6; photo jeu'
$run = Start-Process $target -PassThru -WorkingDirectory $here -ArgumentList '--script', "`"$script`"" -RedirectStandardError "$here/err.txt" -RedirectStandardOutput "$here/out.txt"
$ended = $run.WaitForExit($Max * 1000)
if (-not $ended) { $run.Kill() }
$env:APPDATA = $appdata
Get-Content "$here/err.txt", "$here/out.txt" | Select-Object -Last 40
Assert $ended "le jeu n'a pas fini son essai en $Max secondes"
Assert ($run.ExitCode -eq 0) "le jeu s'est arrêté avec le code $($run.ExitCode)"
foreach ($photo in 'menu', 'jeu') { Assert ((Get-Item "$here/captures/$photo.png").Length -gt 100KB) "l'image « $photo » est presque vide" }

# Après une mise à jour automatique, le programme n'est plus celui du MSI : le rouvrir doit remettre le jeu en état.
Copy-Item "$env:SystemRoot\System32\notepad.exe" $game -Force
Set-Content "$game.0.0.1.old" 'ancien'
Msiexec '/i'
Assert ((Test-Path $game) -and (Get-Item $game).VersionInfo.ProductVersion -eq $Version) 'rouvrir le MSI ne remet pas le jeu en état'

Msiexec '/x'
foreach ($file in @($home_) + $links) { Assert (-not (Test-Path $file)) "$file est resté" }
"Installé, ouvert, réparé et désinstallé : Hexaeon $Version"
