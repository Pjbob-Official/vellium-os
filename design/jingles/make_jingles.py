"""Vellium startup jingles: 10 four-note options, synthesised from scratch (numpy only).
Writes jingles/out/NN-name.wav (48 kHz stereo) + .mp3 via ffmpeg.
usage: python3 make_jingles.py
"""
import numpy as np, wave, subprocess, os

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)


def hz(note):
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    n = names[note[0]]
    i = 1
    if note[i] in '#b':
        n += 1 if note[i] == '#' else -1
        i += 1
    octave = int(note[i:])
    return 440.0 * 2 ** ((n + 12 * (octave + 1) - 69) / 12)


def tvec(dur):
    return np.arange(int(dur * SR)) / SR


def env(t, a=0.004, d=1.5):
    return np.minimum(1, t / a) * np.exp(-t / d)


# ---------- voices: each returns mono samples ----------
def fm_bell(f, dur=3.0, ratio=3.5, index=4.0, decay=1.2):
    t = tvec(dur)
    I = index * np.exp(-t / (decay * 0.35))
    s = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * ratio * t))
    s += 0.25 * np.sin(2 * np.pi * f * 2.001 * t) * np.exp(-t / (decay * 0.5))
    return s * env(t, 0.002, decay)


def glass(f, dur=3.5, decay=1.6):
    # free-bar modes give a crystalline, slightly inharmonic chime
    t = tvec(dur)
    s = np.zeros_like(t)
    for m, a, dk in [(1, 1, 1), (2.756, 0.5, 0.6), (5.404, 0.25, 0.35), (8.933, 0.12, 0.2)]:
        s += a * np.sin(2 * np.pi * f * m * t + m) * np.exp(-t / (decay * dk))
    return s * env(t, 0.0015, 10)


def pluck(f, dur=2.0, bright=1.0, decay=0.7):
    # saw whose upper harmonics die first (a decaying low-pass)
    t = tvec(dur)
    s = np.zeros_like(t)
    for k in range(1, 40):
        if f * k > 18000:
            break
        s += (1 / k) * np.sin(2 * np.pi * f * k * t) * np.exp(-t * k * 2.2 / bright)
    return s * env(t, 0.003, decay)


def pad(f, dur=3.5, attack=0.25, decay=2.5):
    t = tvec(dur)
    s = np.zeros_like(t)
    for det in (-0.12, 0, 0.11):
        ff = f * 2 ** (det / 12)
        for k in range(1, 14):
            s += (1 / k) * np.sin(2 * np.pi * ff * k * t + det * k) * np.exp(-t * k * 0.35)
    return s / 3 * np.minimum(1, t / attack) * np.exp(-t / decay)


def chip(f, dur=1.2, decay=0.5):
    t = tvec(dur)
    s = np.zeros_like(t)
    for k in range(1, 30, 2):
        if f * k > 16000:
            break
        s += (1 / k) * np.sin(2 * np.pi * f * k * t)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 6 * t) * np.minimum(1, t / 0.3)
    return s * env(t, 0.002, decay) * vib


def anvil(f, dur=3.0):
    # struck-metal: inharmonic partials + a noisy click
    t = tvec(dur)
    s = np.zeros_like(t)
    for m, a, dk in [(1, 1, 1.4), (2.32, 0.6, 0.8), (4.25, 0.45, 0.5), (6.63, 0.3, 0.3), (9.38, 0.2, 0.18)]:
        s += a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / dk)
    rng = np.random.default_rng(int(f))
    s += 0.6 * rng.standard_normal(len(t)) * np.exp(-t / 0.012)
    return s * env(t, 0.0008, 10)


def sub(f, dur=3.0, decay=1.8):
    t = tvec(dur)
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2 * t)
    return s * env(t, 0.01, decay)


def riser(dur=0.6):
    t = tvec(dur)
    rng = np.random.default_rng(5)
    n = rng.standard_normal(len(t))
    # crude band-pass sweep via differencing + smoothing
    n = np.convolve(n, np.ones(6) / 6, mode='same')
    return n * (t / dur) ** 2.5 * 0.25


# ---------- mixing ----------
def reverb(x, seconds=2.2, mix=0.28, seed=1, bright=0.5):
    n = int(seconds * SR)
    rng = np.random.default_rng(seed)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t / (seconds / 6.9))
    k = max(1, int(1 + (1 - bright) * 12))
    ir = np.convolve(ir, np.ones(k) / k, mode='same')  # darker tail
    ir[: int(0.012 * SR)] = 0  # pre-delay
    ir /= np.sqrt(np.sum(ir ** 2))
    L = len(x) + n
    N = 1 << (L - 1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)[:L]
    dry = np.concatenate([x, np.zeros(n)])
    return dry * (1 - mix) + wet * mix * 3


def render(events, total=4.0, verb=(2.2, 0.28, 0.5), width=0.5):
    """events: list of (time, mono_samples, gain, pan[-1..1])"""
    n = int(total * SR)
    L = np.zeros(n)
    R = np.zeros(n)
    for t0, s, g, pan in events:
        i = int(t0 * SR)
        s = s[: max(0, n - i)] * g
        L[i:i + len(s)] += s * np.sqrt((1 - pan * width) / 2)
        R[i:i + len(s)] += s * np.sqrt((1 + pan * width) / 2)
    secs, mix, bright = verb
    L = reverb(L, secs, mix, 1, bright)
    R = reverb(R, secs, mix, 2, bright)
    st = np.stack([L, R], 1)
    st = np.tanh(st / (np.max(np.abs(st)) + 1e-9) * 1.15)  # gentle glue
    st *= 10 ** (-1 / 20) / np.max(np.abs(st))
    # trim trailing silence and fade out
    keep = np.where(np.max(np.abs(st), 1) > 10 ** (-60 / 20))[0]
    st = st[: keep[-1] + 1] if len(keep) else st
    fade = min(len(st), int(0.3 * SR))
    st[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return st


def save(name, st):
    path = os.path.join(OUT, name + '.wav')
    pcm = (np.clip(st, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(['/opt/homebrew/bin/ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-b:a', '192k',
                    os.path.join(OUT, name + '.mp3')], check=True)
    print(f'{name}: {len(st) / SR:.2f}s')


def four(voice, notes, times, gains=(0.8, 0.8, 0.85, 1.0), pans=(-0.6, -0.2, 0.2, 0.6), **kw):
    return [(t, voice(hz(n), **kw), g, p) for t, n, g, p in zip(times, notes, gains, pans)]


J = {}

# 1 Crystal Rise: bright FM bells climbing an E major arpeggio
J['01-crystal-rise'] = render(four(fm_bell, ['E5', 'B5', 'E6', 'G#6'], [0, 0.16, 0.32, 0.55], ratio=3.5, index=3.0, decay=1.4)
                             + [(0.55, sub(hz('E3')), 0.35, 0)], total=4.2, verb=(2.6, 0.3, 0.7))

# 2 Forge Strike: struck metal, low and heavy, A minor-ish
J['02-forge-strike'] = render(four(anvil, ['A3', 'E4', 'A4', 'C#5'], [0, 0.22, 0.44, 0.8], gains=(1, 0.8, 0.8, 1))
                             + [(0.8, sub(hz('A1'), 3.5, 2.2), 0.6, 0)], total=4.0, verb=(2.0, 0.25, 0.4))

# 3 Glacier: slow glass chimes over a soft pad, D major 9
J['03-glacier'] = render(four(glass, ['D5', 'A5', 'E6', 'F#6'], [0, 0.32, 0.64, 1.0], decay=2.0)
                        + [(0.95, pad(hz('D4'), 3.5, 0.5, 2.0), 0.25, -0.3), (0.95, pad(hz('A4'), 3.5, 0.5, 2.0), 0.2, 0.3)],
                        total=4.8, verb=(3.2, 0.38, 0.6))

# 4 Power Up: snappy synth plucks, classic console major rise
J['04-power-up'] = render(four(pluck, ['G4', 'C5', 'E5', 'G5'], [0, 0.11, 0.22, 0.36], bright=1.4, decay=0.6)
                         + [(0.36, pluck(hz('C6'), 2.0, 2.0, 0.9), 0.35, 0), (0.36, sub(hz('C3'), 2, 1.0), 0.4, 0)],
                         total=3.0, verb=(1.6, 0.22, 0.6))

# 5 Vault: cinematic low hit then a gem chime answers
J['05-vault'] = render([(0, sub(hz('C2'), 3.5, 2.5), 0.9, 0), (0, anvil(hz('C3')), 0.5, 0), (0.0, riser(0.01), 0, 0)]
                      + four(fm_bell, ['G4', 'C5', 'D5', 'G5'], [0.45, 0.62, 0.79, 1.05], ratio=1.4, index=2.0, decay=1.6),
                      total=4.6, verb=(2.8, 0.3, 0.45))

# 6 Chrome Bloom: dreamy Lydian, shimmering glass
J['06-chrome-bloom'] = render(four(glass, ['C5', 'D5', 'F#5', 'B5'], [0, 0.24, 0.48, 0.78], decay=2.4)
                             + four(fm_bell, ['C6', 'D6', 'F#6', 'B6'], [0.01, 0.25, 0.49, 0.79], gains=(0.2, 0.2, 0.2, 0.3), ratio=2.0, index=1.0, decay=1.5)
                             + [(0.78, pad(hz('C4'), 3.8, 0.6, 2.5), 0.25, 0)], total=5.0, verb=(3.6, 0.42, 0.75))

# 7 Pulse: polished chiptune, quick E major run
J['07-pulse'] = render(four(chip, ['E5', 'G#5', 'B5', 'E6'], [0, 0.09, 0.18, 0.3], gains=(0.5, 0.5, 0.55, 0.7), decay=0.35)
                      + [(0.3, chip(hz('B6'), 1.2, 0.5), 0.18, 0.5), (0.3, sub(hz('E3'), 1.6, 0.8), 0.5, 0)],
                      total=2.4, verb=(1.4, 0.2, 0.7))

# 8 Resolve: falls from up high and lands home
J['08-resolve'] = render(four(fm_bell, ['B5', 'F#5', 'D#5', 'E5'], [0, 0.17, 0.34, 0.6], gains=(0.7, 0.75, 0.8, 1.0), pans=(0.6, 0.2, -0.2, 0), ratio=3.5, index=2.5, decay=1.5)
                        + [(0.6, glass(hz('B5')), 0.35, 0.4), (0.6, sub(hz('E2'), 3, 1.8), 0.5, 0)], total=4.2, verb=(2.5, 0.3, 0.6))

# 9 Edge: dark minor add9, metallic and moody
J['09-edge'] = render(four(fm_bell, ['A4', 'C5', 'E5', 'B5'], [0, 0.2, 0.4, 0.68], ratio=2.76, index=5.0, decay=1.4)
                     + [(0.68, sub(hz('A1'), 3.5, 2.0), 0.7, 0), (0.68, pad(hz('A3'), 3.5, 0.3, 1.8), 0.25, 0)],
                     total=4.4, verb=(2.8, 0.32, 0.4))

# 10 Ascend: open fourths and fifths, heroic but clean
J['10-ascend'] = render(four(pluck, ['D4', 'A4', 'D5', 'E5'], [0, 0.2, 0.4, 0.7], bright=0.9, decay=1.0)
                       + four(glass, ['D5', 'A5', 'D6', 'E6'], [0, 0.2, 0.4, 0.7], gains=(0.3, 0.3, 0.3, 0.45), decay=1.6)
                       + [(0.7, pad(hz('A3'), 3.5, 0.4, 2.0), 0.3, 0), (0.7, sub(hz('D2'), 3, 1.6), 0.5, 0)],
                       total=4.4, verb=(2.6, 0.3, 0.6))

# PICKED (2026-12-17) v2: Resolve's melody on Glacier's glass chimes, slowed, drier, and
# grown to 8 notes (call: B F# D# E, answer: G# F# D# E). Plays 2.5 s -> 7 s of the boot video.
def fit(st, length, fade=0.9):
    n = int(length * SR)
    st = np.concatenate([st, np.zeros((max(0, n - len(st)), 2))])[:n]
    f = int(fade * SR)
    st[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
    return st


MEL = [('B5', 0.0), ('F#5', 0.45), ('D#5', 0.9), ('E5', 1.4), ('G#5', 1.95), ('F#5', 2.4), ('D#5', 2.85), ('E5', 3.4)]
ev = []
for i, (n, t0) in enumerate(MEL):
    last = i == len(MEL) - 1
    ev.append((t0, glass(hz(n), 4.0, 2.6 if last else 1.6), 1.0 if last else 0.8, [0.5, 0.2, -0.2, 0, 0.4, 0.15, -0.25, 0][i]))
ev += [(3.4, glass(hz('B6'), 3.0, 1.6), 0.22, 0.4), (3.4, glass(hz('E6'), 3.0, 1.8), 0.18, -0.4),
       (1.4, pad(hz('E4'), 2.2, 0.4, 1.4), 0.16, -0.3), (1.4, pad(hz('B4'), 2.2, 0.4, 1.4), 0.12, 0.3),
       (3.35, pad(hz('E4'), 3.0, 0.3, 1.6), 0.22, -0.3), (3.35, pad(hz('G#4'), 3.0, 0.3, 1.6), 0.16, 0),
       (3.35, pad(hz('B4'), 3.0, 0.3, 1.6), 0.18, 0.3), (3.4, sub(hz('E2'), 3.0, 1.4), 0.3, 0)]
J['vellium-jingle'] = fit(render(ev, total=4.5, verb=(1.5, 0.16, 0.6)), 4.5)

# Shutdown: the home note sinks down an E major chord, soft and short
sd = [(0.0, glass(hz('E5'), 3.0, 1.4), 0.7, 0.3), (0.35, glass(hz('B4'), 3.0, 1.4), 0.7, 0.1),
      (0.7, glass(hz('G#4'), 3.0, 1.5), 0.7, -0.1), (1.1, glass(hz('E4'), 3.0, 2.0), 0.85, -0.2),
      (1.1, pad(hz('E3'), 2.4, 0.3, 1.2), 0.2, 0)]
J['vellium-shutdown'] = fit(render(sd, total=3.0, verb=(1.5, 0.16, 0.5)), 3.0, 1.0)

for name, st in J.items():
    save(name, st)
