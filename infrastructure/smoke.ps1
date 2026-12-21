$ErrorActionPreference = 'Stop'
$setup = (Resolve-Path 'infrastructure/CHRONOS-0.1.0-x64-setup.exe').Path
$root = Join-Path $env:LOCALAPPDATA 'Programs\CHRONOS'
$code = (Start-Process $setup -ArgumentList '/S' -Wait -PassThru).ExitCode
if ($code -ne 0) { throw "Setup failed $code" }
$app = Join-Path $root 'CHRONOS.exe'
$cli = Join-Path $root 'chronos-cli.exe'
if (!(Test-Path $app) -or !(Test-Path $cli)) { throw 'Missing binaries' }
if (!(Test-Path 'HKCU:\Software\Classes\ChronosLab.Project')) { throw 'Missing file association' }
if (!(Test-Path 'HKCU:\Software\Classes\chronos')) { throw 'Missing deep link' }
$r = & $cli run 3 | ConvertFrom-Json
if ($r.issues[0].kind -ne 'Duplicate transaction') {throw 'Native checker failed'}
$proc = Start-Process $app -PassThru
Start-Sleep -Seconds 12
$proc.Refresh()
if ($proc.HasExited -or !$proc.Responding -or !$proc.MainWindowHandle) {throw 'No responsive window'}
if (!(Test-Path "$env:LOCALAPPDATA\dev.chronos.raftlab\chronos.sqlite")) {throw 'No SQLite database'}
$null = $proc.CloseMainWindow()
if (!$proc.WaitForExit(10000)) {throw 'Window did not close'}
Start-Process "$root\Uninstall.exe" -ArgumentList '/S' -Wait
Start-Sleep -Seconds 4
if ((Test-Path $app) -or (Test-Path $cli) -or (Test-Path 'HKCU:\Software\Classes\ChronosLab.Project')) { throw 'Uninstall did not remove files or registry keys' }
Write-Output 'PASS installation, association, deep link registration, native CLI, window, SQLite and uninstall'
