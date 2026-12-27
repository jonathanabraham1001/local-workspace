$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$info=[System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | Select-Object -First 1
if(!$info){throw 'Install Windows offline Speech Recognition first.'}
$recognizer=New-Object System.Speech.Recognition.SpeechRecognitionEngine($info)
try {
  $recognizer.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $audio=[IO.MemoryStream]::new([Convert]::FromBase64String([Console]::In.ReadToEnd()))
  $recognizer.SetInputToWaveStream($audio)
  $result=$recognizer.Recognize([TimeSpan]::FromSeconds(20))
  if(!$result){throw 'Speech was unclear. Try again.'}
  [Console]::OutputEncoding=[Text.Encoding]::UTF8
  [Console]::Write($result.Text)
} finally {$recognizer.Dispose()}

