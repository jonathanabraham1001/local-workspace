param([Parameter(Mandatory=$true)][string]$OutDir)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$zip=Join-Path $OutDir 'Code-Ally-Windows.zip'
$exe=Join-Path $OutDir 'Code-Ally-Setup.exe'
git archive --format=zip "--output=$zip" HEAD
if($LASTEXITCODE){throw 'Could not create the source archive.'}
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:exe /platform:x64 /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "/resource:$zip,CodeAlly.zip" "/out:$exe" /win32icon:CodeAlly.ico Setup.cs
if($LASTEXITCODE){throw 'Setup compilation failed.'}
& $exe --check
if($LASTEXITCODE){throw 'Setup validation failed.'}
Get-FileHash $zip,$exe
