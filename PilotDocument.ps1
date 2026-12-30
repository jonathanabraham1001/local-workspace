$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
$job=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))|ConvertFrom-Json
if($job.kind -in 'outline','house'){
 Add-Type -AssemblyName System.Drawing
 $b=[Drawing.Bitmap]::FromStream([IO.MemoryStream]::new([Convert]::FromBase64String($job.png)))
 $hits=0
 if($job.kind -eq "house"){
 foreach($p in $job.points){$found=$false;foreach($i in -5..5){foreach($j in -5..5){if($b.GetPixel([int]$p[0]+$i,[int]$p[1]+$j).GetBrightness() -lt .65){$found=$true}}};if($found){$hits++}}
 $b.Dispose();"$hits";return
 }
 foreach($a in 30,60,120,150,210,240,300,330){
 for($r=100;$r -le 120;$r++){
 $x=[int]($job.x+$r*[math]::Cos($a*[math]::PI/180));$y=[int]($job.y+$r*[math]::Sin($a*[math]::PI/180))
 if($b.GetPixel($x,$y).GetBrightness() -lt .65){$hits++;break}
 }}
 $b.Dispose()
 "$hits";return
}
if($job.kind -ne 'note' -or !$job.text){throw 'Expected a note.'}
$name='Pilot-'+[guid]::NewGuid()+'.txt'
$file=Join-Path $env:TEMP $name
New-Item -ItemType File -Path $file|Out-Null
Start-Process notepad.exe -ArgumentList ('"'+$file+'"') -WindowStyle Normal
$root=[Windows.Automation.AutomationElement]::RootElement
$condition=New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty,($name+' - Notepad'))
for($i=0;$i -lt 30;$i++){
 Start-Sleep -Milliseconds 250
 $w=$root.FindFirst('Children',$condition)
 if($w){
 $editor=$w.FindFirst('Descendants',(New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ClassNameProperty,'RichEditD2DPT')))
 if($editor){break}
 }
}
if(!$editor -or (Get-Process -Id $w.Current.ProcessId).ProcessName -ne 'Notepad'){throw 'No new editor.'}
try{$editor.SetFocus()}catch{}
$v=$editor.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
if($v.Current.Value -or $w.Current.Name -ne ($name+' - Notepad') -or $editor.Current.ProcessId -ne $w.Current.ProcessId){throw 'Editor changed.'}
$v.SetValue($job.text)
Start-Sleep -Milliseconds 250
if($v.Current.Value.TrimEnd([char]13,[char]10) -cne $job.text){throw 'Text verification failed.'}
"Verified $($job.text.Length) characters in a new Notepad draft. Save it if needed."
