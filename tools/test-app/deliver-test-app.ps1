#Requires -Version 7.4
<#
.SYNOPSIS
    Baut eine eigenständige Testversion von PartBuddy am Homeserver und liefert sie an den Server
    selbst und an den Gaming-PC.

.DESCRIPTION
    1. electron-vite build und electron-builder --dir (B10) mit der Version 0.1.0-test.<Datum>.<Nummer>.
    2. Am Server wird sie nach %USERPROFILE%\.partbuddy\test-app\app ausgepackt. Die Verknüpfung
       »PartBuddy (Test)« auf dem Server-Desktop startet sie mit eigenem Profil
       (test-app\profile, --user-data-dir) auf dem installierten SolidCraft.
    3. An den Gaming-PC geht dasselbe tar nur, wenn Manuel diesen Vorgang freigegeben hat (seit
       23.12.2026): Das Skript fragt dafür die PC-Sperre, deren Pfad in %USERPROFILE%\.partbuddy\pc-gate.txt
       steht. Nur sie gibt Adresse und Schlüssel heraus, und nur in einem laufenden Vorgang; dafür das
       Skript über sie starten (-Vorgang <name> -Datei <dieses Skript>). Sonst endet es nach dem Server mit
       klarer Meldung. Verknüpfung dort ohne eigenes Profil (Manuels Profil wählt sein SolidCraft selbst).
    Die alte Fassung wird jeweils erst nach dem Auspacken ersetzt. Läuft die Testversion an einem
    Ziel gerade oder ist der PC nicht erreichbar, bleibt dieses Ziel, wie es ist, und der nächste
    Aufruf liefert (Meldung im Protokoll).

    Nie nach AppData schreiben (MSIX-Umleitung): Protokoll und Zähler liegen in %USERPROFILE%\.partbuddy.
#>
[CmdletBinding()]
param(
    [switch]$SkipBuild
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$Desktop = Join-Path $RepoRoot 'apps\desktop'
$Unpacked = Join-Path $Desktop 'dist\win-unpacked'
$StateDir = Join-Path $env:USERPROFILE '.partbuddy'
$LogFile = Join-Path $StateDir 'deliver-test-app.log'
$CounterFile = Join-Path $StateDir 'test-app-build-number.txt'

function Write-Log([string]$Message) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
    $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $Message
    Add-Content -Path $LogFile -Value $line -Encoding utf8
    Write-Host $line
}

function Assert-LastExit([string]$What) {
    if ($LASTEXITCODE -ne 0) { throw "$What ist fehlgeschlagen (Exit-Code $LASTEXITCODE)." }
}

function ConvertTo-Encoded([string]$Script) {
    [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes("`$ProgressPreference='SilentlyContinue'`n" + $Script))
}

# Führt ein PowerShell-Skript am PC aus (Windows PowerShell 5.1); -EncodedCommand umgeht jedes Quoting.
function Invoke-Pc([string]$Script) {
    & ssh @SshArgs $Target "powershell -NoProfile -NonInteractive -EncodedCommand $(ConvertTo-Encoded $Script)" 2>&1 |
        Where-Object { "$_" -notmatch 'post-quantum|store now, decrypt|openssh\.com/pq' }
}

# Dasselbe am Server, ebenfalls in Windows PowerShell 5.1, damit beide Ziele denselben Tausch fahren.
function Invoke-Here([string]$Script) {
    & powershell.exe -NoProfile -NonInteractive -EncodedCommand (ConvertTo-Encoded $Script) 2>&1
}

$RunningCheck = "@(Get-CimInstance Win32_Process -Filter `"Name='PartBuddy.exe' OR Name='electron.exe'`" | ? { `$_.CommandLine -like '*\.partbuddy\test-app*' }).Count"

# Packt test-app\incoming.tar aus, tauscht app gegen die neue Fassung und legt die Verknüpfung an.
# $local (vorangestellt) wählt das eigene Profil für den Server; SolidCraft ist dort das installierte (ab 0.40.1).
$Swap = @'
$ErrorActionPreference = 'Stop'
$t = Join-Path $env:USERPROFILE '.partbuddy\test-app'
$new = Join-Path $t 'app-new'; $app = Join-Path $t 'app'; $old = Join-Path $t 'app-old'
foreach ($d in $new, $old) { if (Test-Path $d) { Get-ChildItem $d -Force | ? { $_.LinkType } | % { cmd /c rmdir "$($_.FullName)" }; Remove-Item $d -Recurse -Force } }
New-Item -ItemType Directory $new | Out-Null
tar -xf (Join-Path $t 'incoming.tar') -C $new
if ($LASTEXITCODE -ne 0) { throw 'tar -xf fehlgeschlagen' }
Remove-Item (Join-Path $t 'incoming.tar') -Force
if (Test-Path $app) {
    # Junctions (frühere Testversion: node_modules ins Repo) nur als Verweis entfernen, nie ihr Ziel.
    Get-ChildItem $app -Force | ? { $_.LinkType } | % { cmd /c rmdir "$($_.FullName)" }
    Rename-Item $app 'app-old'
}
Rename-Item $new 'app'
if (Test-Path $old) { Remove-Item $old -Recurse -Force }
$lnkArgs = ''
if ($local) {
    $prof = Join-Path $t 'profile'
    $lnkArgs = "--user-data-dir=`"$prof`""
    # Die frühere Vorgabe (portable rc.3/rc.4) ist unter der Mindestversion 0.40.1: entfernen, dann
    # findet die Suche das installierte SolidCraft. Eine eigene Wahl im Zahnrad-Menü bleibt erhalten.
    $sc = Join-Path $prof 'solidcraft-settings.json'
    if ((Test-Path $sc) -and (Get-Content $sc -Raw) -match 'solidcraft-0\.40\.0-rc\.[34]') { Remove-Item $sc }
}
$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'PartBuddy (Test).lnk'))
$lnk.TargetPath = Join-Path $app 'PartBuddy.exe'; $lnk.Arguments = $lnkArgs; $lnk.WorkingDirectory = $app
$ico = Join-Path $t 'partbuddy.ico'; if (Test-Path $ico) { $lnk.IconLocation = $ico }
$lnk.Save()
'geliefert: ' + (Get-Item (Join-Path $app 'PartBuddy.exe')).VersionInfo.ProductVersion
'@

try {
    # --- Build --------------------------------------------------------------------------------
    $number = if (Test-Path $CounterFile) { [int](Get-Content $CounterFile -Raw) + 1 } else { 39 }
    $version = '0.1.0-test.{0:yyyyMMdd}.{1}' -f (Get-Date), $number
    if (-not $SkipBuild) {
        Write-Log "Baue Testversion $version"
        Push-Location $Desktop
        try {
            & pnpm exec electron-vite build
            Assert-LastExit 'electron-vite build'
            & pnpm exec electron-builder --win --dir --publish never "-c.extraMetadata.name=partbuddy-test" "-c.extraMetadata.version=$version"
            Assert-LastExit 'electron-builder --dir'
        }
        finally { Pop-Location }
    }
    if (-not (Test-Path (Join-Path $Unpacked 'PartBuddy.exe'))) { throw "Kein Build unter $Unpacked." }
    $tar = Join-Path ([IO.Path]::GetTempPath()) 'partbuddy-test-app.tar'
    & tar -cf $tar -C $Unpacked .
    Assert-LastExit 'tar'
    $delivered = $false

    # --- Server ---------------------------------------------------------------------------------
    if ([int](Invoke-Here $RunningCheck | Select-Object -Last 1) -gt 0) {
        Write-Log 'Testversion läuft am Server gerade, Lieferung dort beim nächsten Mal.'
    }
    else {
        $local = Join-Path $StateDir 'test-app'
        New-Item -ItemType Directory -Force $local | Out-Null
        Copy-Item $tar (Join-Path $local 'incoming.tar') -Force
        $result = Invoke-Here ("`$local = `$true`n" + $Swap)
        if (-not ($result -match '^geliefert')) { throw "Tausch am Server fehlgeschlagen: $($result -join ' | ')" }
        Write-Log "Testversion $version am Server geliefert ($($result | Select-Object -Last 1))."
        $delivered = $true
    }

    # --- Gaming-PC ------------------------------------------------------------------------------
    $gateFile = Join-Path $StateDir 'pc-gate.txt'
    $gate = if (Test-Path $gateFile) { (Get-Content $gateFile -Raw).Trim() }
    $open = $false
    $answer = @("Pfad der PC-Sperre fehlt in $gateFile")
    if ($gate) {
        $answer = @(& pwsh -NoProfile -NonInteractive -File $gate 2>&1 | ForEach-Object { "$_" })
        $open = $LASTEXITCODE -eq 0 -and $answer.Count -eq 2 -and $answer[0] -match '^[\w.-]+@[\w.-]+$'
    }
    if ($open) {
        $Target, $keyFile = $answer
        $SshArgs = @('-i', $keyFile, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'LogLevel=ERROR')
        & ssh @SshArgs $Target 'exit 0' 2>$null
    }
    if (-not $open) {
        Write-Log "Nicht an den Gaming-PC geliefert, Manuels Freigabe fehlt: $($answer -join ' ')"
    }
    elseif ($LASTEXITCODE -ne 0) {
        Write-Log "Gaming-PC $Target nicht erreichbar, Lieferung dort beim nächsten Mal."
    }
    elseif ([int](Invoke-Pc $RunningCheck | Select-Object -Last 1) -gt 0) {
        Write-Log 'Testversion läuft am PC gerade, Lieferung dort beim nächsten Mal.'
    }
    else {
        Invoke-Pc "New-Item -ItemType Directory -Force `"`$env:USERPROFILE\.partbuddy\test-app`" | Out-Null" | Out-Null
        & scp @SshArgs -q $tar "${Target}:.partbuddy/test-app/incoming.tar"
        Assert-LastExit 'scp'
        $result = Invoke-Pc ("`$local = `$false`n" + $Swap)
        if (-not ($result -match '^geliefert')) { throw "Tausch am PC fehlgeschlagen: $($result -join ' | ')" }
        Write-Log "Testversion $version an $Target geliefert ($($result | Select-Object -Last 1))."
        $delivered = $true
    }
    Remove-Item $tar -Force
    if ($delivered) { Set-Content -Path $CounterFile -Value $number -NoNewline }
}
catch {
    Write-Log "Fehler: $($_.Exception.Message)"
    exit 1
}
