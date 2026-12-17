"""
Makes the app's press sounds, modules/tap-sound/android/src/main/res/raw/<name>.wav. Settings > Sound chooses between them.
Run with: python scripts/build-sounds.py   (standard library only)

A new recipe also needs a line in src/domain/sound.ts and in the module's TapSoundModule.kt.
"""
import math
import os
import random
import struct
import wave

RATE = 44100


def tone(length, start, end, loud, decay, curve=1.0):
    """A sine that slides from `start` to `end` hertz while dying away."""
    count = int(RATE * length)
    out, phase = [], 0.0
    for n in range(count):
        t = n / count
        phase += 2 * math.pi * (start + (end - start) * t ** curve) / RATE
        rise = min(1.0, n / (RATE * 0.0015))  # in at once, but without a click
        out.append(loud * rise * math.exp(-decay * t) * (1 - t) * math.sin(phase))
    return out


def puff(length, loud, soft=0.25):
    """A short breath of noise with the hiss taken off: the touch at the start of a sound."""
    rng = random.Random(7)
    count = int(RATE * length)
    out, last = [], 0.0
    for n in range(count):
        last += soft * (rng.uniform(-1, 1) - last)
        out.append(loud * last * (1 - n / count) ** 2)
    return out


def mix(*parts):
    out = [0.0] * max(len(p) for p in parts)
    for part in parts:
        for i, v in enumerate(part):
            out[i] += v
    return out


# A phone's speaker carries little below about 400 hertz, so even the low sounds have a higher note in them.
RECIPES = {
    # A lips-pop: one short note that barely moves.
    'pop': lambda: mix(tone(0.045, 620, 760, 1.0, 5.0), puff(0.005, 0.35)),
    # Lower and rounder, like a fingertip on a table.
    'thock': lambda: mix(tone(0.060, 420, 300, 1.0, 5.5), tone(0.030, 840, 620, 0.35, 7.0), puff(0.006, 0.5, 0.18)),
    # A knuckle on wood: two notes at once.
    'knock': lambda: mix(tone(0.050, 540, 500, 1.0, 6.0), tone(0.028, 1180, 1100, 0.45, 8.0)),
    # Light and high, a fingernail tick.
    'tick': lambda: mix(tone(0.024, 1700, 1300, 1.0, 5.0), puff(0.004, 0.4, 0.5)),
    # No note at all, only the touch: a soft key.
    'key': lambda: puff(0.020, 1.0, 0.3),
}

PEAK = 0.92  # every sound is brought up to the same level, just under full


def level(samples):
    top = max(abs(v) for v in samples) or 1.0
    return [v * PEAK / top for v in samples]


def write(path, samples):
    frames = b''.join(struct.pack('<h', int(32767 * max(-1.0, min(1.0, v)))) for v in samples)
    with wave.open(path, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(frames)


OUT = 'modules/tap-sound/android/src/main/res/raw'
os.makedirs(OUT, exist_ok=True)
for name, recipe in RECIPES.items():
    write(f'{OUT}/{name}.wav', level(recipe()))
