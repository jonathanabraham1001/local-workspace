param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$base=Join-Path $env:LOCALAPPDATA 'CodeAlly'
if($CheckOnly){$base=Join-Path $env:TEMP ('Ally check '+[guid]::NewGuid())}
$dest=Join-Path $base 'app'
$tools=Join-Path $base 'tools'
function RunStep {
  param($Exe,[string[]]$Arguments)
  & $Exe @Arguments
  if($LASTEXITCODE){throw "Step failed: $Exe $Arguments. Fix the error above and run setup again."}
}
Write-Host 'Code Ally | Windows setup' -ForegroundColor Green
Write-Host "Install folder: $dest"
Write-Host 'Downloads public packages and local Qwen3 8B weights if missing. Allow 12 GB free.'
if(!$CheckOnly -and (Read-Host 'Type YES to install and create a desktop shortcut') -ne 'YES'){exit 0}
foreach($item in @(@('node.exe','OpenJS.NodeJS.LTS'),@('git.exe','Git.Git'),@('python.exe','Python.Python.3.13'),@('ollama.exe','Ollama.Ollama'))){
  $cmd=Get-Command $item[0] -ErrorAction SilentlyContinue
  if(!$cmd -or ($item[0] -eq 'python.exe' -and $cmd.Source -like '*\WindowsApps\*')){
    if($CheckOnly){Write-Host "Missing $($item[1])";continue}
    RunStep winget.exe @('install','--exact','--id',$item[1],'--source','winget')
    $env:Path=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')
  }
}
New-Item -ItemType Directory -Force -Path $dest,$tools,(Join-Path $dest 'state') | Out-Null
foreach($file in 'pilot-create.cjs','pilot-stack.py','pilot-chess.py','pilot-web.cjs','pilot-note.cjs','PilotRead.ps1','pilot-intent.cjs','pilot-actions.cjs','PilotDocument.ps1','pilot-speech.py','Install-Speech.ps1','native.cjs','pilot.cjs','Install-Pilot.ps1','PilotWidget.ps1','studio.cjs','pilot-browser.cjs','scene.py','site-copy.cjs','offline.js','CodeAlly.ico','Install-Voice.ps1','portfolio.cjs','server.cjs','integrations.cjs','desktop-control.cjs','extract-document.py','local-chat.cjs','Start-Workspace.ps1','README.md','LICENSE'){
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $dest -Force
}
foreach($dir in 'public','template','fonts'){
  $target=Join-Path $dest $dir
  New-Item -ItemType Directory -Path $target -Force | Out-Null
  Get-ChildItem (Join-Path $PSScriptRoot $dir) -File | Copy-Item -Destination $target -Force
}
RunStep node.exe @('--check',(Join-Path $dest 'server.cjs'))
RunStep node.exe @('--test',(Join-Path $dest 'template\page.test.cjs'))
if(!$CheckOnly){
  RunStep npm.cmd @('install','--prefix',$tools,'@opencode/cli@2.6.4','@playwright/mcp@0.0.88','agent-desktop@1.4.1','--no-audit','--no-fund')
  Push-Location (Join-Path $tools 'node_modules\@opencode\cli')
  try {RunStep node.exe @('postinstall.mjs')} finally {Pop-Location}
  Push-Location (Join-Path $tools 'node_modules\agent-desktop')
  try {RunStep node.exe @('scripts/postinstall.js')} finally {Pop-Location}
  RunStep node.exe @((Join-Path $tools 'node_modules\playwright\cli.js'),'install','firefox')
  RunStep python.exe @('-m','pip','install','--target',(Join-Path $dest 'state\python-deps'),'pypdf')
  if ((Read-Host 'Install offline English Whisper voice models and CLI (about 1.3 GB)? Type YES or press Enter to skip') -eq 'YES') { & (Join-Path $dest 'Install-Voice.ps1') }
  $env:OLLAMA_VULKAN='1'
  $env:OLLAMA_NO_CLOUD='1'
  if(!(Get-Process ollama -ErrorAction SilentlyContinue)){Start-Process ollama.exe -ArgumentList serve -WindowStyle Hidden; Start-Sleep 4}
  if(!(ollama.exe list | Select-String '^qwen3:8b\s')){RunStep ollama.exe @('pull','qwen3:8b')}
  if(!(ollama.exe list | Select-String '^nemotron-3-nano:4b\s') -and (Read-Host 'Optional NVIDIA Nemotron 3 Nano 4B for quick chats under the NVIDIA Open Model License (about 3 GB). Type YES or press Enter to skip') -eq 'YES'){RunStep ollama.exe @('pull','nemotron-3-nano:4b')}
}
if($CheckOnly){ & (Join-Path $dest 'Install-Pilot.ps1') -App $dest -Root (Join-Path $base 'PilotCheck') -CheckOnly }
else{ & (Join-Path $dest 'Install-Pilot.ps1') -App $dest }
if(!$CheckOnly -and (Read-Host 'Install optional local Piper voice (Lessac English, see README for terms)? Type YES or press Enter to skip') -eq 'YES'){ & (Join-Path $dest 'Install-Speech.ps1') -App (Join-Path $env:LOCALAPPDATA 'AllyPilot\app') }
if(!$CheckOnly -and (Read-Host 'Install optional Zig compiler for Pilot C examples? Type YES or press Enter to skip') -eq 'YES'){ RunStep python.exe @('-m','pip','install','--target',(Join-Path $env:LOCALAPPDATA 'AllyPilot\app\state\compiler'),'ziglang==0.14.1') }
if(!$CheckOnly -and !(ollama.exe list | Select-String '^qwen3.5:4b') -and (Read-Host 'Download optional Qwen 3.5 4B for local paraphrase matching? Type YES or press Enter to skip') -eq 'YES'){RunStep ollama.exe @('pull','qwen3.5:4b')}
$folder=if($CheckOnly){$base}else{[Environment]::GetFolderPath('DesktopDirectory')}
$link=Join-Path $folder 'Code Ally.lnk'
if((Test-Path $link) -and !(Test-Path (Join-Path $base 'installed.flag'))){$link=Join-Path $folder 'Code Ally (local install).lnk'}
$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath="$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$shortcut.Arguments='-NoProfile -ExecutionPolicy Bypass -File "'+(Join-Path $dest 'Start-Workspace.ps1')+'"'
$shortcut.WorkingDirectory=$dest
$shortcut.IconLocation=(Join-Path $dest 'CodeAlly.ico')
$shortcut.Save()
Write-Host "Shortcut: $link"
if(!$CheckOnly){Set-Content (Join-Path $base 'installed.flag') 'installed'; Start-Process -FilePath $link -WindowStyle Normal}


