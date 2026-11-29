$ErrorActionPreference = 'Stop'
$source = $PSScriptRoot
$root = Split-Path $source
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $compiler)) { throw '.NET Framework C# compiler was not found.' }
& $compiler /nologo /target:winexe /platform:x64 /optimize+ "/out:$root\Paint-Rush-Start.exe" "/resource:$source\bootstrap.ps1,bootstrap.ps1" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "$source\Launcher.cs"
if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }
Get-Item -LiteralPath "$root\Paint-Rush-Start.exe" | Select-Object Name,Length
