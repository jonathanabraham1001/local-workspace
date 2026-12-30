param([string]$App=$PSScriptRoot,[string]$Root=(Join-Path $env:LOCALAPPDATA 'AllyPilot'),[switch]$CheckOnly)
$ErrorActionPreference='Stop'
$dest=Join-Path $Root 'app'
$modules=Join-Path $Root 'tools\node_modules'
$source=Join-Path (Split-Path $App) 'tools\node_modules'
if(!$CheckOnly -and (Test-Path "$dest\state\pilot.lock")){
  $owner=Get-Content "$dest\state\pilot.lock" -Raw
  if($owner.Trim() -match '^\d+$' -and (Get-Process -Id ([int]$owner) -ErrorAction SilentlyContinue)){throw 'Close Pilot before updating.'}
}
New-Item -ItemType Directory -Force -Path $dest,$modules,"$dest\state","$dest\public","$dest\fonts"|Out-Null
foreach($file in 'pilot-create.cjs','pilot-stack.py','pilot-chess.py','pilot-web.cjs','pilot-note.cjs','PilotRead.ps1','pilot-intent.cjs','pilot-speech.py','Install-Speech.ps1','pilot-actions.cjs','PilotDocument.ps1','native.cjs','pilot.cjs','server.cjs','studio.cjs','scene.py','PilotWidget.ps1','desktop-control.cjs','local-chat.cjs','integrations.cjs','site-copy.cjs','pilot-browser.cjs','Install-Voice.ps1','CodeAlly.ico','public\index.html','public\app.js','public\styles.css'){
 Copy-Item -LiteralPath (Join-Path $App $file) -Destination (Join-Path $dest $file) -Force
}
Get-ChildItem "$App\fonts" -File|Copy-Item -Destination "$dest\fonts" -Force
if(!$CheckOnly){
 foreach($pkg in 'playwright','playwright-core','agent-desktop'){
   Copy-Item -LiteralPath (Join-Path $source $pkg) -Destination $modules -Recurse -Force
 }
 if(Test-Path "$App\state\whisper\Release"){
   New-Item -ItemType Directory -Force -Path "$dest\state\whisper"|Out-Null
   Copy-Item -LiteralPath "$App\state\whisper\Release" -Destination "$dest\state\whisper" -Recurse -Force
   foreach($model in 'base.en.bin','small.en.bin','silero.bin','turbo.bin'){
    if(Test-Path "$App\state\whisper\$model"){Copy-Item -LiteralPath "$App\state\whisper\$model" -Destination "$dest\state\whisper" -Force}
   }
 }
}
$desktop=if($CheckOnly){$Root}else{[Environment]::GetFolderPath('DesktopDirectory')}
$link=Join-Path $desktop 'Ally Pilot.lnk'
$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath=(Get-Command node.exe).Source
$shortcut.Arguments='"'+(Join-Path $dest 'pilot.cjs')+'"'
$shortcut.WorkingDirectory=$dest
$shortcut.WindowStyle=7
$shortcut.IconLocation=(Join-Path $dest 'CodeAlly.ico')
$shortcut.Save()
Write-Output "Standalone Pilot shortcut $link"

