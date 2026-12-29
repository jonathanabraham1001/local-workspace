param([string]$App=$PSScriptRoot)
$ErrorActionPreference='Stop'
$dir=Join-Path $App 'state\speech'
New-Item -Force -ItemType Directory $dir|Out-Null
$runtime=Join-Path $dir 'runtime'
python.exe -m venv $runtime
if($LASTEXITCODE){throw 'Python environment unavailable'}
& "$runtime\Scripts\python.exe" -m pip install --disable-pip-version-check piper-tts==1.4.1
if($LASTEXITCODE){throw 'Piper installation failed'}
$hashes=@{'en_US-lessac-medium.onnx'='5EFE09E69902187827AF646E1A6E9D269DEE769F9877D17B16B1B46EEAAF019F';'en_US-lessac-medium.onnx.json'='EFE19C417BED055F2D69908248C6BA650FA135BC868B0E6ABB3DA181DAB690A0'}
foreach($name in $hashes.Keys){
 $file=Join-Path $dir $name
 curl.exe -fLsS --retry 2 -o "$file.part" "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/$name"
 if($LASTEXITCODE -or (Get-FileHash "$file.part").Hash -ne $hashes[$name]){throw 'Voice checksum mismatch'}
 Move-Item -Force -LiteralPath "$file.part" -Destination $file
}
