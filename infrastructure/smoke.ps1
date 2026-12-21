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
$case = Join-Path $env:RUNNER_TEMP 'example.chronos'
$examples = & $cli examples | ConvertFrom-Json
@{format="chronos/1";name="Windows offline check";config=$examples[2].config;progress=145;engine="0.1.0"} | ConvertTo-Json -Depth 14 -Compress | Set-Content -Path $case -Encoding utf8NoBOM
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--host-resolver-rules="MAP chronos-raft-api.onrender.com ~NOTFOUND, MAP chronos-raft-lab.divinejelly32768.chatgpt.site ~NOTFOUND"'
$proc = Start-Process $app -ArgumentList ('"' + $case + '"') -PassThru
Start-Sleep -Seconds 12
$proc.Refresh()
if ($proc.HasExited -or !$proc.Responding -or !$proc.MainWindowHandle) {throw 'No responsive window'}
if (!(Test-Path "$env:LOCALAPPDATA\dev.chronos.raftlab\chronos.sqlite")) {throw 'No SQLite database'}
$db = Join-Path $env:LOCALAPPDATA 'dev.chronos.raftlab/chronos.sqlite'
python -c "import sqlite3,sys,json; rows=dict(sqlite3.connect(sys.argv[1]).execute('select name,body from records')); print(list(rows)); h=json.loads(rows['history'])[0]; print(h['name'],h['summary']['events']); assert h['name']=='Windows offline check' and h['summary']['events']==488 and 'Duplicate transaction' in h['summary']['issues']; assert json.loads(rows['resume'])['progress']==145" "$db"
if ($LASTEXITCODE) {throw 'WebView failed offline import, simulation or persistence'}
$null = $proc.CloseMainWindow()
if (!$proc.WaitForExit(10000)) {throw 'Window did not close'}
Start-Process "$root\Uninstall.exe" -ArgumentList '/S' -Wait
Start-Sleep -Seconds 4
if ((Test-Path $app) -or (Test-Path $cli) -or (Test-Path 'HKCU:\Software\Classes\ChronosLab.Project')) { throw 'Uninstall did not remove files or registry keys' }
Write-Output 'PASS installation, association, deep link registration, native CLI, window, SQLite and uninstall'
