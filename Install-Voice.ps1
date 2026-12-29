$ErrorActionPreference='Stop'
$dir=Join-Path $PSScriptRoot 'state\whisper'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
function Get-VerifiedFile($name,$url,$hash){
  $file=Join-Path $dir $name
  if((Test-Path $file) -and (Get-FileHash $file).Hash -eq $hash){return}
  curl.exe -fLsS --retry 3 --max-time 1200 -o "$file.part" $url
  if($LASTEXITCODE -or (Get-FileHash "$file.part").Hash -ne $hash){throw "Whisper download verification failed for $name"}
  Move-Item -Force -LiteralPath "$file.part" -Destination $file
}
Get-VerifiedFile 'whisper.zip' 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip' 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b'
Expand-Archive -LiteralPath (Join-Path $dir 'whisper.zip') -DestinationPath $dir -Force
Get-VerifiedFile 'base.en.bin' 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin' 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002'
Get-VerifiedFile 'small.en.bin' 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin' 'c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d'


Get-VerifiedFile 'silero.bin' 'https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin' '29940d98d42b91fbd05ce489f3ecf7c72f0a42f027e4875919a28fb4c04ea2cf'
Get-VerifiedFile 'turbo.bin' 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin' '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2'
