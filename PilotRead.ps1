param([int]$Window,[int]$Owner)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient
$w=[Windows.Automation.AutomationElement]::FromHandle([IntPtr]$Window)
if($w.Current.ProcessId -ne $Owner -or (Get-Process -Id $Owner).ProcessName -ne 'Notepad' -or $w.Current.IsOffscreen){throw 'Window changed'}
$a=$w.FindFirst('Descendants',(New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ClassNameProperty,'RichEditD2DPT')))
if(!$a -or $a.Current.IsPassword -or $a.Current.IsOffscreen){throw 'No visible editor.'}
$v=$a.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
@{text=[string]$v.Current.Value}|ConvertTo-Json -Compress
