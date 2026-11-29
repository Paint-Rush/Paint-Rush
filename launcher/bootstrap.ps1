param([Parameter(Mandatory=$true)][string]$Root, [switch]$NoBrowser, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Root = [IO.Path]::GetFullPath($Root)
$runtime = Join-Path $env:LOCALAPPDATA 'PaintRush'
$hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($Root))).Replace('-','').Substring(0,12)
$stateDir = Join-Path $runtime "projects\$hash"
$toolsDir = Join-Path $runtime 'tools'
New-Item -ItemType Directory -Force $stateDir,$toolsDir | Out-Null
$launchLock = $null
if (-not $CheckOnly) {
    try { $launchLock = [IO.File]::Open((Join-Path $stateDir 'launch.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None) }
    catch { Write-Output 'Another Paint Rush setup is already running.'; exit 2 }
}
$statusFile = Join-Path $stateDir 'status.txt'
$logFile = Join-Path $stateDir 'launcher.log'
$configFile = Join-Path $stateDir 'config.json'
$script:config = @{}
if (Test-Path $configFile) {
    $saved = Get-Content -LiteralPath $configFile -Raw | ConvertFrom-Json
    $saved.PSObject.Properties | ForEach-Object { $script:config[$_.Name] = $_.Value }
}

function Status([string]$message) {
    [IO.File]::WriteAllText($statusFile,$message,[Text.Encoding]::UTF8)
    Add-Content -LiteralPath $logFile -Value ("{0:s} {1}" -f (Get-Date),$message) -Encoding UTF8
}
function Save-Config { $script:config | ConvertTo-Json | Set-Content -LiteralPath $configFile -Encoding UTF8 }
function File-Hash([string]$path) {
    $stream=[IO.File]::OpenRead($path); $sha=[Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
    finally { $stream.Dispose(); $sha.Dispose() }
}
function Quote([string]$value) { return '"' + $value.Replace('"','\"') + '"' }
function Run([string]$exe,[string[]]$argv,[string]$directory,[string]$name) {
    $out = Join-Path $stateDir "$name.out.log"; $err = Join-Path $stateDir "$name.err.log"
    $info=New-Object Diagnostics.ProcessStartInfo
    $info.FileName=$exe; $info.Arguments=(($argv | ForEach-Object { Quote $_ }) -join ' '); $info.WorkingDirectory=$directory
    $info.UseShellExecute=$false; $info.CreateNoWindow=$true; $info.RedirectStandardOutput=$true; $info.RedirectStandardError=$true
    $p=New-Object Diagnostics.Process; $p.StartInfo=$info; [void]$p.Start()
    $stdout=$p.StandardOutput.ReadToEndAsync(); $stderr=$p.StandardError.ReadToEndAsync()
    $p.WaitForExit()
    [IO.File]::WriteAllText($out,$stdout.Result); [IO.File]::WriteAllText($err,$stderr.Result)
    $code=$p.ExitCode; $p.Dispose()
    if ($code -ne 0) { throw "$name failed (exit $code). Logs: $err" }
}
function Background([string]$exe,[string[]]$argv,[string]$directory,[string]$name) {
    $out = Join-Path $stateDir "$name.out.log"; $err = Join-Path $stateDir "$name.err.log"
    $p = Start-Process -FilePath $exe -ArgumentList (($argv | ForEach-Object { Quote $_ }) -join ' ') -WorkingDirectory $directory -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
    return $p.Id
}
function Probe([string]$exe,[string[]]$argv,[string]$directory=$Root) {
    $out=Join-Path $stateDir 'probe.out.log'; $err=Join-Path $stateDir 'probe.err.log'
    $info=New-Object Diagnostics.ProcessStartInfo
    $info.FileName=$exe; $info.Arguments=(($argv | ForEach-Object { Quote $_ }) -join ' '); $info.WorkingDirectory=$directory
    $info.UseShellExecute=$false; $info.CreateNoWindow=$true; $info.RedirectStandardOutput=$true; $info.RedirectStandardError=$true
    $p=New-Object Diagnostics.Process; $p.StartInfo=$info; [void]$p.Start()
    $stdout=$p.StandardOutput.ReadToEndAsync(); $stderr=$p.StandardError.ReadToEndAsync()
    if (-not $p.WaitForExit(15000)) { $p.Kill(); $p.Dispose(); return $false }
    [IO.File]::WriteAllText($out,$stdout.Result); [IO.File]::WriteAllText($err,$stderr.Result)
    $ok=$p.ExitCode -eq 0; $p.Dispose(); return $ok
}
function Read-Url([string]$url) {
    try { return Invoke-RestMethod -Uri $url -TimeoutSec 3 } catch { return $null }
}
function Free-Port([int]$first) {
    foreach ($port in $first..($first+30)) {
        $listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback,$port)
        try { $listener.Start(); $listener.Stop(); return $port } catch { $listener.Stop() }
    }
    throw 'No local port is available.'
}
function Wait-Url([string]$url,[int]$seconds=60) {
    $until = (Get-Date).AddSeconds($seconds)
    do { $reply = Read-Url $url; if ($null -ne $reply) { return $reply }; Start-Sleep -Milliseconds 500 } while ((Get-Date) -lt $until)
    throw "Server did not become ready: $url. See $stateDir"
}
function Download([string]$url,[string]$destination) {
    if (-not $url.StartsWith('https://')) { throw 'Only HTTPS downloads are allowed.' }
    Invoke-WebRequest -Uri $url -OutFile "$destination.partial" -UseBasicParsing -TimeoutSec 600
    Move-Item -LiteralPath "$destination.partial" -Destination $destination -Force
}
function Random-Secret {
    $bytes = New-Object byte[] 32; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose()
    return ([BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant())
}
function Find-Node {
    $candidates = @((Join-Path $toolsDir 'node\node.exe'))
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd) { $candidates += $cmd.Source }
    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) {
            try { $v = [version]((& $candidate --version).Trim().TrimStart('v')); if ($v -ge [version]'22.12') { return $candidate } } catch {}
        }
    }
    return $null
}
function Ensure-Node {
    $node = Find-Node; if ($node) { return $node }
    Status 'Node.js 준비 중...'
    $release = @(Invoke-RestMethod 'https://nodejs.org/dist/index.json') | Where-Object { $_.version -match '^v24\.' -and $_.lts } | Select-Object -First 1
    if (-not $release) { throw 'Could not find the supported Node.js LTS release.' }
    $name = "node-$($release.version)-win-x64.zip"; $zip = Join-Path $toolsDir $name
    $base = "https://nodejs.org/dist/$($release.version)/"
    Download ($base+$name) $zip
    $sums = (Invoke-WebRequest ($base+'SHASUMS256.txt') -UseBasicParsing).Content
    $line = ($sums -split "`n" | Where-Object { $_.Trim().EndsWith($name) } | Select-Object -First 1)
    if (-not $line -or (File-Hash $zip) -ine ($line -split '\s+')[0]) { throw 'Node.js checksum mismatch.' }
    $unpack = Join-Path $toolsDir ('node-'+$release.version)
    Expand-Archive -LiteralPath $zip -DestinationPath $unpack -Force
    $source = Join-Path $unpack "node-$($release.version)-win-x64"
    New-Item -ItemType Directory -Force (Join-Path $toolsDir 'node') | Out-Null
    Copy-Item -Path (Join-Path $source '*') -Destination (Join-Path $toolsDir 'node') -Recurse -Force
    return (Join-Path $toolsDir 'node\node.exe')
}
function Find-Python {
    $candidates = @((Join-Path $toolsDir 'Python313\python.exe'))
    $cmd = Get-Command python.exe -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source -notmatch 'WindowsApps') { $candidates += $cmd.Source }
    $candidates += @(Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName)
    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) {
            if (Probe $candidate @('-c','import sys; sys.exit(0 if (3,11) <= sys.version_info[:2] < (3,16) and sys.maxsize > 2**32 else 1)')) { return $candidate }
        }
    }
    return $null
}
function Ensure-Python {
    $python = Find-Python; if ($python) { return $python }
    Status 'Python 준비 중...'
    $listing = (Invoke-WebRequest 'https://www.python.org/downloads/windows/' -UseBasicParsing).Content
    $version = [regex]::Matches($listing,'https://www\.python\.org/ftp/python/(3\.13\.\d+)/python-3\.13\.\d+-amd64\.exe') | ForEach-Object { [version]$_.Groups[1].Value } | Sort-Object -Descending | Select-Object -First 1
    if (-not $version) { throw 'Could not find a supported Python installer.' }
    $installer = Join-Path $toolsDir 'python-setup.exe'
    Download "https://www.python.org/ftp/python/$version/python-$version-amd64.exe" $installer
    $signature = Get-AuthenticodeSignature -LiteralPath $installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Python Software Foundation') { throw 'Python installer signature verification failed.' }
    $target = Join-Path $toolsDir 'Python313'
    Run $installer @('/quiet','InstallAllUsers=0','Include_launcher=0','Include_test=0','Shortcuts=0','PrependPath=0',"TargetDir=$target") $toolsDir 'python-install'
    return (Join-Path $target 'python.exe')
}
function Ensure-Postgres {
    $candidates = @((Join-Path $toolsDir 'postgres\pgsql\bin\pg_ctl.exe'))
    $candidates += @(Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\pg_ctl.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object FullName)
    foreach ($candidate in $candidates) { if (Test-Path $candidate) { return (Split-Path $candidate) } }
    Status 'PostgreSQL 준비 중...'
    $page = (Invoke-WebRequest 'https://www.enterprisedb.com/download-postgresql-binaries' -UseBasicParsing).Content
    $links = [regex]::Matches($page,'https://get\.enterprisedb\.com/postgresql/postgresql-18\.\d+-\d+-windows-x64-binaries\.zip')
    if ($links.Count -eq 0) { throw 'The official PostgreSQL download page changed. See launcher/README.md.' }
    $zip = Join-Path $toolsDir 'postgres.zip'; Download $links[0].Value $zip
    Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $toolsDir 'postgres') -Force
    $bin = Join-Path $toolsDir 'postgres\pgsql\bin'
    if (-not (Test-Path (Join-Path $bin 'pg_ctl.exe'))) { throw 'PostgreSQL archive does not contain pg_ctl.exe.' }
    return $bin
}
function Ensure-VisualRuntime {
    if ((Test-Path "$env:WINDIR\System32\vcruntime140.dll") -and (Test-Path "$env:WINDIR\System32\msvcp140.dll")) { return }
    Status 'Windows 실행 구성 요소 준비 중...'
    $installer=Join-Path $toolsDir 'vc_redist.x64.exe'
    Download 'https://aka.ms/vs/17/release/vc_redist.x64.exe' $installer
    $signature=Get-AuthenticodeSignature -LiteralPath $installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Microsoft Corporation') { throw 'Microsoft runtime signature verification failed.' }
    # Windows may show its normal UAC prompt for this system component.
    $p=Start-Process -FilePath $installer -ArgumentList '/install /quiet /norestart' -Verb RunAs -WindowStyle Hidden -PassThru
    $handle=$p.Handle; $p.WaitForExit()
    if (-not (Test-Path "$env:WINDIR\System32\vcruntime140.dll")) { throw 'Windows runtime installation did not finish; a restart may be required.' }
}

try {
    $project = @((Join-Path $Root '.analysis\latest'), $Root) | Where-Object {
        (Test-Path (Join-Path $_ 'Frontend\dev.html') -PathType Leaf) -and
        (Test-Path (Join-Path $_ 'Frontend\package-lock.json') -PathType Leaf) -and
        (Test-Path (Join-Path $_ 'Backend\app\solo.py') -PathType Leaf)
    } | Select-Object -First 1
    if (-not $project) { throw 'Could not find the current Paint Rush sources. Extract the full submission ZIP and keep the EXE beside Backend and Frontend.' }
    $front = Join-Path $project 'Frontend'; $back = Join-Path $project 'Backend'
    if ($CheckOnly) {
        [ordered]@{ project=$project; node=(Find-Node); python=(Find-Python); lockfile=(Test-Path "$front\package-lock.json"); databaseEnv=(Test-Path "$back\.env") } | ConvertTo-Json
        exit 0
    }
    Status '실행 환경 확인 중...'
    $node = Ensure-Node; $python = Ensure-Python
    Ensure-VisualRuntime
    $env:PATH = (Split-Path $node)+';'+(Split-Path $python)+';'+$env:PATH
    $env:PIP_DISABLE_PIP_VERSION_CHECK='1'; $env:PYTHONUTF8='1'
    $venvPython = Join-Path $back '.venv\Scripts\python.exe'
    # Reuse an already-complete interpreter on this PC; otherwise isolate installs.
    if (Test-Path $venvPython) { $python = $venvPython }
    $complete = Probe $python @('-c','import fastapi,uvicorn,sqlalchemy,psycopg,jwt,pwdlib,dotenv,httpx,argon2,pydantic')
    $reqHash = File-Hash "$back\requirements.txt"
    if (-not $complete -or ($config.RequirementsHash -and $config.RequirementsHash -ne $reqHash)) {
        Status '서버 패키지 설치/업데이트 중...'
        if (-not (Test-Path $venvPython)) { Run $python @('-m','venv',(Join-Path $back '.venv')) $back 'create-venv' }
        $python = $venvPython
        Run $python @('-m','pip','install','--upgrade','-r',(Join-Path $back 'requirements.txt')) $back 'python-packages'
    }
    $config.RequirementsHash=$reqHash
    $lockHash = File-Hash "$front\package-lock.json"
    $nodeComplete = Probe $node @('--input-type=module','-e',"for (const name of ['vite','react','react-dom','pixi.js','@vitejs/plugin-react','typescript','esbuild']) import.meta.resolve(name);") $front
    if (-not $nodeComplete -or ($config.LockHash -and $config.LockHash -ne $lockHash)) {
        Status '화면 패키지 설치/업데이트 중...'
        $npm = Join-Path (Split-Path $node) 'node_modules\npm\bin\npm-cli.js'
        Run $node @($npm,'ci','--no-audit','--no-fund') $front 'node-packages'
    }
    $config.LockHash=$lockHash
    Status '데이터베이스 확인 중...'
    $envCheck = "from dotenv import dotenv_values; from sqlalchemy import create_engine; from pathlib import Path; import sys; v=dotenv_values(Path(sys.argv[1])/'.env'); u=v.get('DATABASE_URL'); e=create_engine(u,connect_args={'connect_timeout':3}) if u else None; c=e.connect() if e else None; sys.exit(0 if c is not None else 1)"
    if (Test-Path "$back\.env") {
        if (-not (Probe $python @('-c',$envCheck,$back))) { throw 'Existing Backend/.env database is unavailable. Its data/configuration was preserved.' }
        Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
        Remove-Item Env:JWT_SECRET_KEY -ErrorAction SilentlyContinue
    } else {
        if (-not $config.DatabaseUrl) {
            $legacy = 'postgresql+psycopg://postgres@127.0.0.1:55432/paint_rush_dev'
            if (Probe $python @('-c',"from sqlalchemy import create_engine; e=create_engine('$legacy',connect_args={'connect_timeout':2}); e.connect().close()")) { $config.DatabaseUrl=$legacy }
        }
        if ($config.DatabaseUrl) {
            $env:DATABASE_URL=$config.DatabaseUrl
            $dbReady=Probe $python @('-c',"import os; from sqlalchemy import create_engine; create_engine(os.environ['DATABASE_URL'],connect_args={'connect_timeout':2}).connect().close()")
        } else { $dbReady=$false }
        if (-not $dbReady) {
            $pgBin=Ensure-Postgres
            if (-not $config.DatabaseDir -and $config.DatabaseUrl -eq 'postgresql+psycopg://postgres@127.0.0.1:55432/paint_rush_dev') {
                $old=@(Get-ChildItem "$env:TEMP\claude\*\*\scratchpad\pgdata\PG_VERSION" -ErrorAction SilentlyContinue | Select-Object -First 1)
                if ($old.Count) { $config.DatabaseDir=Split-Path $old[0].FullName; $config.DatabasePort=55432 }
                else { throw 'The previous development DB is offline and its files could not be found. No replacement database was created.' }
            }
            if (-not $config.DatabaseDir) {
                $config.DatabaseDir=Join-Path $stateDir 'database'; $config.DatabasePort=Free-Port 55433
                $config.DatabasePassword=Random-Secret
                $passwordFile=Join-Path $stateDir 'init-password.tmp'
                [IO.File]::WriteAllText($passwordFile,$config.DatabasePassword)
                try { Run (Join-Path $pgBin 'initdb.exe') @('-D',$config.DatabaseDir,'-U','postgres','--encoding=UTF8','--locale=C','--auth-host=scram-sha-256','--auth-local=scram-sha-256',"--pwfile=$passwordFile") $stateDir 'database-init' }
                finally { Remove-Item -LiteralPath $passwordFile -ErrorAction SilentlyContinue }
                $config.DatabaseUrl="postgresql+psycopg://postgres:$($config.DatabasePassword)@127.0.0.1:$($config.DatabasePort)/paint_rush_dev"
                Save-Config
            }
            $dataMajor=(Get-Content (Join-Path $config.DatabaseDir 'PG_VERSION') -Raw).Trim()
            $binaryVersion=& (Join-Path $pgBin 'pg_ctl.exe') --version
            if ($binaryVersion -notmatch "\b$dataMajor\.") { throw "DB requires PostgreSQL $dataMajor binaries; automatic major DB upgrades are disabled." }
            Status '데이터베이스 시작 중...'
            Run (Join-Path $pgBin 'pg_ctl.exe') @('-D',$config.DatabaseDir,'-l',(Join-Path $stateDir 'postgres.log'),'-o',"-h 127.0.0.1 -p $($config.DatabasePort)",'-w','start') $stateDir 'database-start'
            $env:DATABASE_URL=$config.DatabaseUrl
            if ($config.DatabasePassword) {
                $create="import os,psycopg; from sqlalchemy.engine import make_url; from psycopg import sql; u=make_url(os.environ['DATABASE_URL']); c=psycopg.connect(host=u.host,port=u.port,user=u.username,password=u.password,dbname='postgres',autocommit=True); found=c.execute('SELECT 1 FROM pg_database WHERE datname=%s',('paint_rush_dev',)).fetchone(); c.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier('paint_rush_dev'))) if not found else None; c.close()"
                Run $python @('-c',$create) $back 'database-create'
            }
        }
        $env:DATABASE_URL=$config.DatabaseUrl
        if (-not $config.JwtSecret) { $config.JwtSecret=Random-Secret }
        $env:JWT_SECRET_KEY=$config.JwtSecret
    }
    Status '게임 서버 준비 중...'
    $env:PAINT_RUSH_DEV_TOOLS='1'
    $sameProject=$config.SourceProject -eq $project
    $previousApiPort=if ($sameProject) { $config.ApiPort } else { 0 }
    $apiPort=0
    if ($previousApiPort) {
        $health=Read-Url "http://127.0.0.1:$previousApiPort/openapi.json"
        $features=Read-Url "http://127.0.0.1:$previousApiPort/api/dev/features"
        if ($health.info.title -eq 'Paint Rush' -and $health.paths.PSObject.Properties.Name -contains '/api/solo' -and $features.scenario_presets -and $features.account_required) {
            $apiPort=[int]$previousApiPort
        }
    }
    if (-not $apiPort) {
        $apiPort=Free-Port 8000
        $config.BackendPid=Background $python @('-m','uvicorn','app.main:app','--app-dir',$back,'--host','127.0.0.1','--port',"$apiPort") $back 'backend'
        Wait-Url "http://127.0.0.1:$apiPort/openapi.json" | Out-Null
    }
    $config.SourceProject=$project
    $config.ApiPort=$apiPort
    $env:PAINT_RUSH_API_TARGET="http://127.0.0.1:$apiPort"
    $env:PAINT_RUSH_LAUNCHER='1'
    Status '사이트 준비 중...'
    $frontPort=0
    # Only reuse a frontend known to this launcher, after checking its API proxy.
    if ($config.FrontendPort -and $sameProject -and $previousApiPort -eq $apiPort) {
        $check=Read-Url "http://127.0.0.1:$($config.FrontendPort)/api/dev/features"
        if ($check.scenario_presets -and $check.account_required -and (Read-Url "http://127.0.0.1:$($config.FrontendPort)/dev.html")) { $frontPort=[int]$config.FrontendPort }
    }
    if (-not $frontPort) {
        $frontPort=Free-Port 5174
        $config.FrontendPid=Background $node @((Join-Path $front 'node_modules\vite\bin\vite.js'),'--host','127.0.0.1','--port',"$frontPort",'--strictPort') $front 'frontend'
        Wait-Url "http://127.0.0.1:$frontPort/characters" | Out-Null
        Wait-Url "http://127.0.0.1:$frontPort/dev.html" | Out-Null
    }
    $config.FrontendPort=$frontPort; $config.Url="http://127.0.0.1:$frontPort/dev.html"; Save-Config
    if (-not $NoBrowser) { Start-Process $config.Url }
    Status "READY $($config.Url)"
    Write-Output $config.Url
    exit 0
} catch {
    Status ('ERROR '+$_.Exception.Message)
    Write-Error $_.Exception.Message
    exit 1
}
