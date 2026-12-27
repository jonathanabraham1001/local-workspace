param([switch]$ServerOnly)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$node = (Get-Command node.exe).Source
$ollama = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
try { $null = Invoke-RestMethod 'http://127.0.0.1:11434/api/version' -TimeoutSec 2 }
catch {
  $env:OLLAMA_NO_CLOUD = '1'
  $env:OLLAMA_VULKAN = '1'
  $env:OLLAMA_CONTEXT_LENGTH = '8192'
  $env:OLLAMA_HOST = '127.0.0.1:11434'
  Start-Process -FilePath $ollama -ArgumentList 'serve' -WindowStyle Hidden
}
$workspaceReady = $false
try {
  $probe = Invoke-RestMethod 'http://127.0.0.1:43118/api/state' -TimeoutSec 2
  $workspaceReady = $probe.version -eq 1 -and $probe.model -eq 'ollama/qwen3:8b'
} catch {}
if (-not $workspaceReady) {
  Start-Process -FilePath $node -ArgumentList 'server.cjs' -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $root 'state\server.log') -RedirectStandardError (Join-Path $root 'state\server-error.log')
}
$deadline = (Get-Date).AddSeconds(30)
do {
  try { $probe = Invoke-RestMethod 'http://127.0.0.1:43118/api/state' -TimeoutSec 2; $workspaceReady = $probe.version -eq 1 }
  catch { $workspaceReady = $false }
  if (-not $workspaceReady) { Start-Sleep -Milliseconds 500 }
} until ($workspaceReady -or (Get-Date) -gt $deadline)
if (-not $workspaceReady) { throw "Workspace server did not become ready. Check state\server-error.log." }
if ($ServerOnly) { Write-Output 'Workspace running at http://127.0.0.1:43118/'; exit 0 }
$edge=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Microsoft\Edge\Application\msedge.exe'
$profile=Join-Path $root 'state\workspace-window-v3'
Start-Process -FilePath $edge -ArgumentList @(('--user-data-dir="' + $profile + '"'),'--app=http://127.0.0.1:43118/','--no-first-run','--disable-sync','--disable-background-networking','--window-size=1440,900') -WindowStyle Normal
