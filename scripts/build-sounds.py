"""
Makes the app's one sound, assets/sounds/pop.wav: a small, soft pop for a tap.
Run with: python scripts/build-sounds.py   (standard library only)

It is a short tone that falls in pitch as it dies away, the way a bubble or a cork sounds.
"""
import math
import struct
import wave

RATE = 44100
LENGTH = 0.075           # seconds
HIGH, LOW = 620.0, 250.0  # where the pitch starts and ends, in hertz
LOUD = 0.32               # of full scale: humble

frames = bytearray()
phase = 0.0
count = int(RATE * LENGTH)
for n in range(count):
    t = n / count
    pitch = LOW + (HIGH - LOW) * (1 - t) ** 2.2
    phase += 2 * math.pi * pitch / RATE
    # In at once but not with a click (two milliseconds), then away quickly.
    rise = min(1.0, n / (RATE * 0.002))
    fall = math.exp(-5.5 * t) * (1 - t)
    frames += struct.pack('<h', int(32767 * LOUD * rise * fall * math.sin(phase)))

with wave.open('assets/sounds/pop.wav', 'wb') as out:
    out.setnchannels(1)
    out.setsampwidth(2)
    out.setframerate(RATE)
    out.writeframes(bytes(frames))
