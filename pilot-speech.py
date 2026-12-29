import io
import sys
import wave
import winsound
from piper import PiperVoice

voice = PiperVoice.load("en_US-lessac-medium.onnx")
audio = io.BytesIO()
with wave.open(audio, "wb") as output:
    voice.synthesize_wav(sys.stdin.buffer.read().decode("utf-8")[:600], output)
if "--check" in sys.argv:
    print(len(audio.getvalue()))
else:
    winsound.PlaySound(audio.getvalue(), winsound.SND_MEMORY)
