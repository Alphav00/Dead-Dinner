"""Procedural audio for the Dead-Dinner kit.

Writes 29 short SFX WAVs, one low-health loop, three music cues (base/chase
loops share the exact 72 s grid), and a diner ambience loop. All sounds are
synthesized here from sine/noise primitives; no third-party samples are used.

Run from the repository root:
    python art-source/kit/audio/generate_audio.py
"""
from __future__ import annotations

import json
import math
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RUNTIME = ROOT / "public" / "assets" / "kit" / "audio"
REPORT_PATH = HERE / "audio_report.json"

TWO_PI = 2.0 * np.pi


# ---------------------------------------------------------------------------
# Primitive helpers
# ---------------------------------------------------------------------------

def rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def tvec(n: int) -> np.ndarray:
    return np.arange(n, dtype=np.float64) / SR


def osc_phase(freq, n: int) -> np.ndarray:
    if np.isscalar(freq):
        return TWO_PI * float(freq) * tvec(n)
    arr = np.asarray(freq, dtype=np.float64)
    return TWO_PI * np.cumsum(arr) / SR


def sine(ph: np.ndarray) -> np.ndarray:
    return np.sin(ph)


def tri(ph: np.ndarray, harmonics: int = 5) -> np.ndarray:
    out = np.zeros_like(ph)
    for i in range(harmonics):
        k = 2 * i + 1
        sign = 1.0 if i % 2 == 0 else -1.0
        out += sign * np.sin(k * ph) / (k * k)
    return out * (8.0 / (math.pi ** 2))


def saw(ph: np.ndarray, harmonics: int = 8) -> np.ndarray:
    out = np.zeros_like(ph)
    for k in range(1, harmonics + 1):
        out += np.sin(k * ph) / k
    return out * (2.0 / math.pi)


def square(ph: np.ndarray, harmonics: int = 7) -> np.ndarray:
    out = np.zeros_like(ph)
    for i in range(harmonics):
        k = 2 * i + 1
        out += np.sin(k * ph) / k
    return out * (4.0 / math.pi)


def filt(x: np.ndarray, lo: float | None = None, hi: float | None = None, slope: float = 3.0) -> np.ndarray:
    n = len(x)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    w = np.ones_like(freqs)
    if lo is not None:
        w *= 1.0 / (1.0 + (lo / np.maximum(freqs, 1e-6)) ** slope)
    if hi is not None:
        w *= 1.0 / (1.0 + (freqs / hi) ** slope)
    return np.fft.irfft(spec * w, n=n)


def fade_edges(x: np.ndarray, ms: float = 4.0) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    n = min(n, len(x) // 2)
    if n <= 0:
        return x
    ramp = np.linspace(0.0, 1.0, n)
    x[:n] *= ramp
    x[-n:] *= ramp[::-1]
    return x


def normalize(x: np.ndarray, peak: float) -> np.ndarray:
    m = float(np.max(np.abs(x))) if len(x) else 0.0
    if m < 1e-9:
        return x
    return x * (peak / m)


def exp_env(n: int, decay: float, attack: float = 0.004) -> np.ndarray:
    t = tvec(n)
    return np.minimum(1.0, t / max(attack, 1e-5)) * np.exp(-t / decay)


def pulse_env(n: int, attack: float, release: float) -> np.ndarray:
    t = tvec(n)
    dur = n / SR
    a = np.clip(t / max(attack, 1e-5), 0.0, 1.0)
    r = np.clip((dur - t) / max(release, 1e-5), 0.0, 1.0)
    return (a * a * (3 - 2 * a)) * (r * r * (3 - 2 * r))


def midi(note: int) -> float:
    return 440.0 * (2.0 ** ((note - 69) / 12.0))


def chord_freqs(bar_root: float, semitones: list[int]) -> list[float]:
    return [bar_root * (2.0 ** (s / 12.0)) for s in semitones]


def add_mono(buf: np.ndarray, start: int, sig: np.ndarray, gain: float = 1.0) -> None:
    n = len(buf)
    if n == 0 or len(sig) == 0:
        return
    start %= n
    end = start + len(sig)
    if end <= n:
        buf[start:end] += sig * gain
    else:
        first = n - start
        buf[start:] += sig[:first] * gain
        buf[: end - n] += sig[first:] * gain


def add_stereo(left: np.ndarray, right: np.ndarray, start: int, sig: np.ndarray, gain: float = 1.0, pan: float = 0.0) -> None:
    theta = (pan + 1.0) * math.pi / 4.0
    add_mono(left, start, sig, gain * math.cos(theta))
    add_mono(right, start, sig, gain * math.sin(theta))


def write_wav(path: Path, data: np.ndarray, sr: int = SR) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    arr = np.asarray(data, dtype=np.float64)
    if arr.ndim == 2:
        channels = arr.shape[1]
        interleaved = arr
    else:
        channels = 1
        interleaved = arr
    pcm = (np.clip(interleaved, -1.0, 1.0) * 32767.0).round().astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def encode_ogg(wav_path: Path, ogg_path: Path, quality: float = 4.5) -> None:
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(wav_path),
        "-c:a",
        "libvorbis",
        "-q:a",
        str(quality),
        "-ar",
        str(SR),
        str(ogg_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg failed for {ogg_path.name}: {result.stderr.strip()}")


def write_ogg(path: Path, data: np.ndarray, quality: float = 4.5) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        wav_tmp = Path(tmp) / (path.stem + ".wav")
        write_wav(wav_tmp, data)
        encode_ogg(wav_tmp, path, quality)


def stats(x: np.ndarray) -> dict[str, float]:
    arr = np.asarray(x, dtype=np.float64)
    peak = float(np.max(np.abs(arr)))
    rms = float(np.sqrt(np.mean(arr * arr)))
    return {"peak": round(peak, 4), "rms": round(rms, 4)}


# ---------------------------------------------------------------------------
# SFX
# ---------------------------------------------------------------------------

def sfx_player_step(i: int) -> np.ndarray:
    r = rng(101 + i)
    n = int(0.13 * SR)
    t = tvec(n)
    noise = filt(r.standard_normal(n), lo=350 + i * 60, hi=2600 + i * 260, slope=2.0)
    env = np.exp(-t * 36.0)
    thump = np.sin(TWO_PI * (128.0 - i * 14.0) * t) * np.exp(-t * 48.0)
    scuff = np.sin(TWO_PI * (520.0 + i * 70.0) * t) * np.exp(-t * 70.0) * 0.25
    sig = noise * env * 0.55 + thump * 0.5 + scuff
    return fade_edges(normalize(sig, 0.42), 4.0)


def sfx_player_hurt() -> np.ndarray:
    n = int(0.42 * SR)
    t = tvec(n)
    freq = 880.0 * np.exp(-t * 4.6) + 240.0
    freq = freq * (1.0 + 0.025 * np.sin(TWO_PI * 26.0 * t) * np.exp(-t * 5.0))
    ph = osc_phase(freq, n)
    tone = 0.55 * tri(ph, 5) + 0.35 * sine(ph) + 0.1 * square(ph, 3)
    env = np.minimum(1.0, t / 0.008) * np.exp(-t * 5.2)
    r = rng(201)
    noise = filt(r.standard_normal(n), lo=900, hi=3200, slope=2.0) * np.exp(-t * 28.0) * 0.35
    sig = tone * env + noise
    return fade_edges(normalize(sig, 0.68), 6.0)


def sfx_player_death() -> np.ndarray:
    n = int(1.15 * SR)
    t = tvec(n)
    freq = 620.0 * np.exp(-t * 2.6) + 70.0
    freq = freq * (1.0 + 0.03 * np.sin(TWO_PI * 7.0 * t))
    ph = osc_phase(freq, n)
    tone = 0.5 * tri(ph, 6) + 0.28 * square(ph, 4) + 0.2 * sine(ph)
    env = np.minimum(1.0, t / 0.012) * np.exp(-t * 2.1)
    r = rng(202)
    thud = np.sin(TWO_PI * 80.0 * np.exp(-t * 1.4) * t) * np.exp(-t * 9.0) * 0.5
    noise = filt(r.standard_normal(n), lo=180, hi=1600, slope=2.0) * np.exp(-t * 7.0) * 0.25
    # wobble after the initial slide
    wobble = 1.0 + 0.25 * np.sin(TWO_PI * 5.5 * t) * np.clip((t - 0.3) / 0.2, 0.0, 1.0)
    sig = tone * env * wobble + thud + noise
    return fade_edges(normalize(sig, 0.72), 10.0)


def sfx_blaster(i: int) -> np.ndarray:
    n = int(0.17 * SR)
    t = tvec(n)
    f0 = 1480.0 + i * 260.0
    f1 = 255.0 + i * 60.0
    freq = f0 * ((f1 / f0) ** (t / (n / SR)))
    ph = osc_phase(freq, n)
    env = np.minimum(1.0, t / 0.0025) * np.exp(-t * 21.0)
    sig = 0.55 * sine(ph) + 0.38 * tri(ph * 1.0, 4) + 0.18 * square(ph, 3)
    r = rng(301 + i)
    click = filt(r.standard_normal(n), lo=1200, hi=6000, slope=2.0) * np.exp(-t * 130.0) * 0.5
    body = np.sin(TWO_PI * (190.0 - i * 20.0) * t) * np.exp(-t * 35.0) * 0.3
    sig = sig * env + click + body
    return fade_edges(normalize(sig, 0.64), 3.0)


def sfx_bullet_impact(i: int) -> np.ndarray:
    n = int(0.16 * SR)
    t = tvec(n)
    r = rng(401 + i)
    noise = filt(r.standard_normal(n), lo=900, hi=4800, slope=2.0) * np.exp(-t * 70.0) * 0.7
    ping_f = 980.0 + i * 280.0
    ping = np.sin(TWO_PI * ping_f * t) * np.exp(-t * 42.0) * 0.5
    ping2 = np.sin(TWO_PI * ping_f * 1.52 * t) * np.exp(-t * 55.0) * 0.25
    thock = np.sin(TWO_PI * 150.0 * t) * np.exp(-t * 55.0) * 0.4
    sig = noise + ping + ping2 + thock
    return fade_edges(normalize(sig, 0.55), 3.0)


def sfx_zombie_groan(i: int) -> np.ndarray:
    dur = [0.62, 0.5, 0.72][i]
    n = int(dur * SR)
    t = tvec(n)
    base = [104.0, 92.0, 118.0][i]
    freq = base * (1.0 - 0.22 * t / dur) * (1.0 + 0.045 * np.sin(TWO_PI * (6.0 + i) * t))
    ph = osc_phase(freq, n)
    growl = np.sin(ph) + 0.55 * np.sin(2 * ph + 0.3) + 0.35 * np.sin(3 * ph) + 0.18 * np.sin(4 * ph)
    growl *= 0.65 + 0.35 * np.sin(TWO_PI * (10.0 + i * 2.0) * t + 0.7)
    if i == 1:
        growl = filt(growl, lo=70, hi=520, slope=2.0) * 0.9 + 0.12 * np.sin(TWO_PI * 54 * t)
    else:
        growl = filt(growl, lo=80, hi=900, slope=2.0)
    env = pulse_env(n, 0.04, 0.09)
    sig = growl * env
    r = rng(501 + i)
    breath = filt(r.standard_normal(n), lo=250, hi=1100, slope=2.0) * 0.12 * np.sin(np.pi * t / dur)
    return fade_edges(normalize(sig + breath, 0.52), 8.0)


def sfx_runner_squeal(i: int) -> np.ndarray:
    n = int(0.3 * SR)
    t = tvec(n)
    dur = n / SR
    peak_f = 1450.0 + i * 190.0
    freq = 760.0 + (peak_f - 760.0) * np.clip(t / 0.075, 0.0, 1.0)
    freq = freq * (1.0 - 0.35 * np.clip((t - 0.09) / (dur - 0.09), 0.0, 1.0))
    freq = freq * (1.0 + 0.035 * np.sin(TWO_PI * 34.0 * t))
    ph = osc_phase(freq, n)
    sig = 0.6 * tri(ph, 4) + 0.3 * sine(ph) + 0.12 * square(ph * 2.0, 2)
    env = np.minimum(1.0, t / 0.012) * np.exp(-t * 6.0) * np.clip((dur - t) / 0.05, 0.0, 1.0)
    return fade_edges(normalize(sig * env, 0.5), 5.0)


def sfx_zombie_hit(i: int) -> np.ndarray:
    n = int(0.2 * SR)
    t = tvec(n)
    r = rng(601 + i)
    f = 165.0 - i * 20.0
    thump = np.sin(TWO_PI * f * np.exp(-t * 2.5) * t) * np.exp(-t * 24.0)
    noise = filt(r.standard_normal(n), lo=280, hi=1900 - i * 250, slope=2.0) * np.exp(-t * 34.0) * 0.6
    squish = np.sin(TWO_PI * (420.0 - i * 60.0) * t) * np.exp(-t * 50.0) * 0.25
    sig = thump * 0.8 + noise + squish
    return fade_edges(normalize(sig, 0.58), 4.0)


def sfx_zombie_die(i: int) -> np.ndarray:
    dur = [0.5, 0.58, 0.46][i]
    n = int(dur * SR)
    t = tvec(n)
    f0 = [430.0, 360.0, 480.0][i]
    freq = f0 * np.exp(-t * 6.5) + 82.0
    freq = freq * (1.0 + 0.05 * np.sin(TWO_PI * (13.0 + i) * t))
    ph = osc_phase(freq, n)
    blob = 0.55 * sine(ph) + 0.3 * tri(ph, 4)
    env = np.minimum(1.0, t / 0.012) * np.exp(-t * 4.5)
    r = rng(701 + i)
    splat = filt(r.standard_normal(n), lo=260, hi=2000, slope=2.0) * np.exp(-((t - dur * 0.55) ** 2) / 0.004) * 0.45
    bubbles = np.sin(TWO_PI * (600.0 + i * 80.0) * t) * np.exp(-t * 15.0) * 0.15
    sig = blob * env + splat + bubbles
    return fade_edges(normalize(sig, 0.58), 8.0)


def sfx_zombie_spawn() -> np.ndarray:
    n = int(0.6 * SR)
    t = tvec(n)
    dur = n / SR
    r = rng(801)
    noise = r.standard_normal(n)
    noise = filt(noise, lo=400, hi=2600, slope=2.0)
    swell = (t / dur) ** 1.6 * np.clip((dur - t) / 0.08, 0.0, 1.0)
    freq = 180.0 + 380.0 * (t / dur) ** 1.4
    fph = osc_phase(freq, n)
    tone = 0.5 * sine(fph) + 0.25 * tri(fph, 4)
    env = (t / dur) ** 1.2 * np.clip((dur - t) / 0.12, 0.0, 1.0)
    sig = noise * swell * 0.55 + tone * env * 0.55
    return fade_edges(normalize(sig, 0.5), 6.0)


def _knock(freq: float, dur: float, seed: int, gain: float = 1.0) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    r = rng(seed)
    body = np.sin(TWO_PI * (freq * np.exp(-t * 4.0) + 95.0) * t) * np.exp(-t * 30.0)
    knock_noise = filt(r.standard_normal(n), lo=280, hi=1700, slope=2.0) * np.exp(-t * 65.0) * 0.6
    body2 = np.sin(TWO_PI * (freq * 2.3) * t) * np.exp(-t * 55.0) * 0.25
    return (body + knock_noise + body2) * gain


def sfx_board_build() -> np.ndarray:
    n = int(0.44 * SR)
    out = np.zeros(n)
    for idx, (start, freq) in enumerate([(0.0, 250.0), (0.13, 285.0), (0.26, 205.0)]):
        k = _knock(freq, 0.17, 901 + idx)
        s = int(start * SR)
        seg = k[: n - s]
        out[s : s + len(seg)] += seg * (0.85 if idx < 2 else 1.0)
    return fade_edges(normalize(out, 0.62), 5.0)


def sfx_board_hit(i: int) -> np.ndarray:
    k = _knock(235.0 + i * 45.0, 0.19, 911 + i) if False else _knock(235.0 + i * 45.0, 0.19, 911 + i)
    return fade_edges(normalize(k, 0.55), 4.0)


def sfx_board_break() -> np.ndarray:
    n = int(0.56 * SR)
    t = tvec(n)
    r = rng(921)
    bursts = np.zeros(n)
    for start, amp in [(0.0, 1.0), (0.045, 0.7), (0.11, 0.9), (0.19, 0.55), (0.26, 0.35)]:
        mm = int(0.08 * SR)
        tt = tvec(mm)
        burst = filt(r.standard_normal(mm), lo=420, hi=3600, slope=1.8) * np.exp(-tt * 48.0)
        s = int(start * SR)
        seg = burst[: n - s]
        bursts[s : s + len(seg)] += seg * amp
    boom = np.sin(TWO_PI * (130.0 * np.exp(-t * 2.0) + 55.0) * t) * np.exp(-t * 14.0) * 0.7
    crack1 = np.sin(TWO_PI * 330.0 * t) * np.exp(-t * 38.0) * 0.3
    SIG = bursts * 0.6 + boom + crack1
    return fade_edges(normalize(SIG, 0.68), 6.0)


def sfx_credit_tick() -> np.ndarray:
    n = int(0.34 * SR)
    t = tvec(n)
    parts = [(1318.5, 0.11, 1.0), (1760.0, 0.09, 0.55), (2637.0, 0.055, 0.32), (3951.0, 0.035, 0.16)]
    sig = np.zeros(n)
    for f, dec, amp in parts:
        sig += amp * np.sin(TWO_PI * f * t) * np.exp(-t / dec)
    sig *= np.minimum(1.0, t / 0.002)
    return fade_edges(normalize(sig, 0.46), 4.0)


def _jingle(notes: list[tuple[float, int, float]], total_dur: float, seed: int, final_chord: list[int] | None = None) -> np.ndarray:
    n = int(total_dur * SR)
    out = np.zeros(n)
    for start, note, dur in notes:
        f = midi(note)
        nn = int(dur * SR)
        tt = tvec(nn)
        ph = TWO_PI * f * tt
        sig = 0.55 * tri(ph, 4) + 0.35 * sine(ph) + 0.15 * saw(ph, 5)
        env = np.minimum(1.0, tt / 0.008) * np.exp(-tt * 4.0) * np.clip((dur - tt) / 0.03, 0.0, 1.0)
        s = int(start * SR)
        seg = sig * env
        seg = seg[: n - s]
        out[s : s + len(seg)] += seg
    if final_chord:
        start = notes[-1][0]
        for note in final_chord:
            f = midi(note)
            nn = int((total_dur - start) * SR)
            tt = tvec(nn)
            ph = TWO_PI * f * tt
            sig = (0.45 * tri(ph, 4) + 0.3 * sine(ph) + 0.1 * saw(ph, 4)) * np.exp(-tt * 2.3) * np.minimum(1.0, tt / 0.006)
            s = int(start * SR)
            seg = sig[: n - s]
            out[s : s + len(seg)] += seg * 0.6
    r = rng(seed)
    glock = np.zeros(n)
    for start in np.arange(0.0, total_dur - 0.1, 0.11):
        f = midi(88 + int(start * 100) % 8)
        nn = int(0.25 * SR)
        tt = tvec(nn)
        g = np.sin(TWO_PI * f * tt) * np.exp(-tt * 16.0) * 0.1
        s = int(start * SR)
        seg = g[: n - s]
        glock[s : s + len(seg)] += seg
    noise = filt(r.standard_normal(n), lo=3500, hi=9000, slope=2.0) * np.exp(-tvec(n) * 4.5) * 0.05
    return out + glock + noise


def sfx_wave_start() -> np.ndarray:
    notes = [(0.0, 69, 0.18), (0.12, 72, 0.18), (0.24, 76, 0.18), (0.36, 81, 0.5)]
    sig = _jingle(notes, 0.95, 931, final_chord=[69, 76, 81])
    return fade_edges(normalize(sig, 0.62), 6.0)


def sfx_wave_clear() -> np.ndarray:
    notes = [(0.0, 72, 0.2), (0.14, 76, 0.2), (0.28, 79, 0.2), (0.42, 84, 0.32), (0.72, 88, 0.55)]
    sig = _jingle(notes, 1.35, 941, final_chord=[72, 76, 79, 84])
    return fade_edges(normalize(sig, 0.64), 8.0)


def sfx_ui_tap() -> np.ndarray:
    n = int(0.09 * SR)
    t = tvec(n)
    freq = 980.0 - 230.0 * (t / (n / SR))
    ph = osc_phase(freq, n)
    sig = np.sin(ph) * np.exp(-t * 42.0) + 0.25 * np.sin(2 * ph) * np.exp(-t * 60.0)
    r = rng(951)
    click = filt(r.standard_normal(n), lo=1800, hi=6500, slope=2.0) * np.exp(-t * 120.0) * 0.25
    return fade_edges(normalize(sig + click, 0.38), 3.0)


def sfx_ui_denied() -> np.ndarray:
    n = int(0.28 * SR)
    out = np.zeros(n)
    for idx, (start, freq) in enumerate([(0.0, 196.0), (0.13, 155.6)]):
        nn = int(0.105 * SR)
        tt = tvec(nn)
        ph = osc_phase(freq, nn)
        sig = filt(square(ph, 5) + 0.4 * tri(ph, 3), lo=90, hi=1400, slope=1.8)
        env = np.minimum(1.0, tt / 0.006) * np.exp(-tt * 14.0) * np.clip((0.105 - tt) / 0.015, 0.0, 1.0)
        s = int(start * SR)
        seg = (sig * env)[: n - s]
        out[s : s + len(seg)] += seg
    return fade_edges(normalize(out, 0.4), 5.0)


# ---------------------------------------------------------------------------
# Low-health loop
# ---------------------------------------------------------------------------

def make_low_health_loop() -> np.ndarray:
    dur = 4.0
    n = int(dur * SR)
    buf = np.zeros(n)
    # heartbeat (lub-dub) every second
    for beat in range(4):
        for offset, f0, amp in [(0.0, 72.0, 1.0), (0.19, 58.0, 0.7)]:
            nn = int(0.22 * SR)
            tt = tvec(nn)
            freq = f0 * np.exp(-tt * 6.0) + 34.0
            ph = osc_phase(freq, nn)
            env = np.minimum(1.0, tt / 0.006) * np.exp(-tt * 16.0)
            sig = np.sin(ph) * env * amp
            add_mono(buf, int((beat + offset) * SR), sig)
    # tense alarm pulses on every half-second
    for i in range(8):
        start = i * 0.5 + 0.25
        nn = int(0.3 * SR)
        tt = tvec(nn)
        f = 622.25 if i % 2 == 0 else 659.25
        env = pulse_env(nn, 0.03, 0.12)
        sig = (0.55 * np.sin(TWO_PI * f * tt) + 0.25 * tri(TWO_PI * f * 0.5 * tt, 3)) * env * 0.35
        add_mono(buf, int(start * SR), sig)
    return fade_edges(normalize(buf, 0.58), 3.0)


# ---------------------------------------------------------------------------
# Music synthesis
# ---------------------------------------------------------------------------

BPM = 120.0
BEAT = 60.0 / BPM          # 0.5 s
BAR = BEAT * 4.0           # 2.0 s
BARS = 36
LOOP_SECONDS = BARS * BAR  # 72.0 s
LOOP_N = int(round(LOOP_SECONDS * SR))

# 4-bar progression: Am, F, C, G
CHORDS = [
    {"name": "Am", "root": 110.00, "tones": [9, 12, 16]},       # A3 C4 E4 relative to A2? handled explicitly below
]

BAR_CHORDS = [
    {"name": "Am", "bass": 110.00, "pad": [220.00, 261.63, 329.63], "arp": [440.00, 523.25, 659.25, 880.00]},
    {"name": "F", "bass": 87.31, "pad": [174.61, 220.00, 261.63], "arp": [349.23, 440.00, 523.25, 698.46]},
    {"name": "C", "bass": 130.81, "pad": [261.63, 329.63, 392.00], "arp": [523.25, 659.25, 783.99, 1046.50]},
    {"name": "G", "bass": 98.00, "pad": [196.00, 246.94, 293.66], "arp": [392.00, 493.88, 587.33, 783.99]},
]


def bar_start(bar: int, beat: float = 0.0) -> int:
    return int(round((bar * 4.0 + beat) * BEAT * SR))


# --- Drum one-shots --------------------------------------------------------

def drum_kick(strength: float = 1.0) -> np.ndarray:
    n = int(0.24 * SR)
    t = tvec(n)
    freq = 48.0 + 92.0 * np.exp(-t * 38.0)
    ph = osc_phase(freq, n)
    body = np.sin(ph) * np.exp(-t * 19.0)
    click = np.exp(-t * 180.0) * 0.35
    r = rng(1001)
    noise = filt(r.standard_normal(n), lo=800, hi=4500, slope=2.0) * click * 0.25
    sig = normalize(body + noise, 0.9) * strength
    return fade_edges(sig, 3.0)


def drum_rim(strength: float = 1.0) -> np.ndarray:
    n = int(0.17 * SR)
    t = tvec(n)
    r = rng(1002)
    noise = filt(r.standard_normal(n), lo=1100, hi=5200, slope=2.0) * np.exp(-t * 46.0)
    clap = np.zeros(n)
    for off in (0.0, 0.012, 0.026):
        mm = int(0.05 * SR)
        tt = tvec(mm)
        seg = filt(r.standard_normal(mm), lo=900, hi=4200, slope=2.0) * np.exp(-tt * 80.0)
        s = int(off * SR)
        clap[s : s + len(seg)] += seg[: n - s] * (1.0 if off == 0.0 else 0.75)
    tone = np.sin(TWO_PI * 195.0 * t) * np.exp(-t * 55.0) * 0.5
    sig = normalize(noise * 0.5 + clap * 0.75 + tone, 0.7) * strength
    return fade_edges(sig, 3.0)


def drum_hat(open_hat: bool = False, strength: float = 1.0) -> np.ndarray:
    dur = 0.13 if open_hat else 0.055
    n = int(dur * SR)
    t = tvec(n)
    r = rng(1003)
    noise = filt(r.standard_normal(n), lo=6000, hi=12000, slope=2.0)
    env = np.exp(-t * (22.0 if open_hat else 78.0))
    sig = normalize(noise * env, 0.6) * strength
    return fade_edges(sig, 2.0)


def drum_tom(freq: float, strength: float = 1.0) -> np.ndarray:
    n = int(0.22 * SR)
    t = tvec(n)
    f = freq * np.exp(-t * 5.0) + 48.0
    ph = osc_phase(f, n)
    sig = np.sin(ph) * np.exp(-t * 15.0)
    return fade_edges(normalize(sig, 0.75) * strength, 3.0)


def drum_crash(strength: float = 1.0) -> np.ndarray:
    n = int(1.1 * SR)
    t = tvec(n)
    r = rng(1004)
    noise = filt(r.standard_normal(n), lo=3800, hi=11000, slope=1.8)
    env = np.minimum(1.0, t / 0.004) * np.exp(-t * 3.6)
    sig = normalize(noise * env, 0.6) * strength
    return fade_edges(sig, 6.0)


# --- Pitched instruments ---------------------------------------------------

def synth_bass(freq: float, dur: float, decay: float = 0.22, drive: float = 0.35) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    ph = osc_phase(freq, n)
    sig = 0.72 * np.sin(ph) + 0.28 * filt(saw(ph * 2.0, 6), hi=520, slope=2.0)
    sig += drive * 0.25 * tri(ph, 4)
    env = np.minimum(1.0, t / 0.006) * np.exp(-t / decay)
    env *= np.clip((dur - t) / 0.025, 0.0, 1.0)
    return normalize(sig * env, 0.8)


def synth_lead(freq: float, dur: float, vibrato: float = 0.009, decay: float = 0.35) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    fcurve = freq * (1.0 + vibrato * np.sin(TWO_PI * 5.4 * t) * np.clip(t / 0.12, 0.0, 1.0))
    ph = osc_phase(fcurve, n)
    sig = 0.5 * np.sin(ph) + 0.36 * tri(ph, 4) + 0.12 * np.sin(2 * ph)
    env = np.minimum(1.0, t / 0.012) * np.exp(-t / decay) * np.clip((dur - t) / 0.04, 0.0, 1.0)
    return normalize(sig * env, 0.72)


def synth_pluck(freq: float, dur: float, decay: float = 0.12, harmonics: int = 5) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    ph = osc_phase(freq, n)
    sig = 0.5 * np.sin(ph) + 0.3 * tri(ph, 4) + 0.18 * saw(ph, harmonics)
    sig = filt(sig, hi=min(6500.0, freq * 8.0 + 900.0), slope=1.8)
    env = np.minimum(1.0, t / 0.003) * np.exp(-t / decay) * np.clip((dur - t) / 0.012, 0.0, 1.0)
    return normalize(sig * env, 0.7)


def synth_bell(freq: float, dur: float = 0.7, decay: float = 0.26) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    sig = np.zeros(n)
    for ratio, amp, dec in [(1.0, 1.0, 1.0), (2.01, 0.35, 0.62), (2.99, 0.2, 0.42), (4.65, 0.1, 0.28)]:
        sig += amp * np.sin(TWO_PI * freq * ratio * t) * np.exp(-t / (decay * dec))
    env = np.minimum(1.0, t / 0.004) * np.clip((dur - t) / 0.04, 0.0, 1.0)
    return normalize(sig * env, 0.55)


def synth_organ_chord(freqs: list[float], dur: float, decay: float = 0.12, brightness: float = 0.5) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    sig = np.zeros(n)
    for f in freqs:
        for detune in (-0.003, 0.003):
            ff = f * (1.0 + detune)
            ph = osc_phase(ff, n)
            sig += 0.42 * tri(ph, 4) + brightness * 0.22 * square(ph, 3) + 0.2 * np.sin(ph)
    env = np.minimum(1.0, t / 0.005) * np.exp(-t / decay) * np.clip((dur - t) / 0.025, 0.0, 1.0)
    return normalize(sig * env, 0.6)


def synth_pad(freqs: list[float], dur: float) -> np.ndarray:
    n = int(dur * SR)
    t = tvec(n)
    sig = np.zeros(n)
    for idx, f in enumerate(freqs):
        for detune in (-0.0035, 0.0, 0.0035):
            ff = f * (1.0 + detune)
            ph = osc_phase(ff, n)
            sig += (0.36 * tri(ph, 4) + 0.2 * saw(ph, 4) + 0.25 * np.sin(ph)) / 3.0
        sig += 0.06 * np.sin(TWO_PI * f * 2.0 * t + idx)
    sig = filt(sig, lo=120, hi=1900, slope=1.8)
    env = pulse_env(n, 0.22, 0.28)
    return normalize(sig * env, 0.55)


# --- Composition -----------------------------------------------------------

MELODY_PHRASE = [
    # (bar in 8-bar phrase, beat, midi, duration in beats)
    (0, 0.0, 76, 0.5), (0, 0.75, 79, 0.5), (0, 1.5, 81, 0.75), (0, 2.5, 76, 0.5), (0, 3.25, 72, 0.5),
    (1, 0.0, 72, 0.5), (1, 0.75, 76, 0.5), (1, 1.5, 77, 0.75), (1, 2.5, 72, 0.75), (1, 3.5, 69, 0.4),
    (2, 0.0, 76, 0.5), (2, 0.75, 79, 0.5), (2, 1.5, 84, 0.75), (2, 2.5, 79, 0.5), (2, 3.25, 76, 0.5),
    (3, 0.0, 74, 0.75), (3, 0.75, 71, 0.5), (3, 1.5, 74, 0.5), (3, 2.25, 79, 0.75), (3, 3.25, 77, 0.5),
    (4, 0.0, 81, 0.5), (4, 0.75, 79, 0.5), (4, 1.5, 76, 0.75), (4, 2.5, 74, 0.5), (4, 3.25, 76, 0.5),
    (5, 0.0, 77, 0.5), (5, 0.75, 81, 0.5), (5, 1.5, 79, 0.75), (5, 2.5, 76, 0.5), (5, 3.25, 72, 0.5),
    (6, 0.0, 76, 0.5), (6, 0.75, 79, 0.5), (6, 1.5, 84, 0.75), (6, 2.5, 79, 0.5), (6, 3.25, 76, 0.5),
    (7, 0.0, 74, 0.75), (7, 0.75, 76, 0.5), (7, 1.5, 74, 0.75), (7, 2.25, 71, 0.5), (7, 2.75, 67, 1.0),
]


def build_base_loop() -> np.ndarray:
    left = np.zeros(LOOP_N)
    right = np.zeros(LOOP_N)

    kick_soft = drum_kick(0.8)
    kick_pick = drum_kick(0.55)
    rim = drum_rim(0.78)
    shaker = drum_hat(False, 0.6)
    shaker_accent = drum_hat(False, 0.9)

    for bar in range(BARS):
        chord = BAR_CHORDS[bar % 4]
        bs = bar_start(bar)

        # Kick on 1 and 3, pickup before the next cycle
        add_stereo(left, right, bar_start(bar, 0.0), kick_soft, 0.5, 0.0)
        add_stereo(left, right, bar_start(bar, 2.0), kick_soft, 0.46, 0.0)
        if bar % 4 == 3:
            add_stereo(left, right, bar_start(bar, 3.5), kick_pick, 0.42, 0.0)

        # Rim/clap on 2 and 4
        add_stereo(left, right, bar_start(bar, 1.0), rim, 0.36, -0.08)
        add_stereo(left, right, bar_start(bar, 3.0), rim, 0.33, 0.08)

        # 8th-note shaker with offbeat accents
        for step in range(8):
            beat = step * 0.5
            accent = step % 2 == 1
            add_stereo(left, right, bar_start(bar, beat), shaker_accent if accent else shaker, 0.2 if accent else 0.13, 0.35 if step % 2 else -0.2)

        # Warm pad under the bar
        pad = synth_pad(chord["pad"], BAR * 0.98)
        add_stereo(left, right, bs, pad, 0.2, 0.0)

        # Offbeat organ stabs
        for beat in (0.5, 1.5, 2.5, 3.5):
            stab = synth_organ_chord(chord["pad"], 0.19, decay=0.075, brightness=0.35)
            add_stereo(left, right, bar_start(bar, beat), stab, 0.19, -0.2 if beat in (0.5, 2.5) else 0.2)

        # Bouncy bass
        bass_root = chord["bass"]
        pattern = [(0.0, 1.0, 0.7, 0.24), (1.5, 1.5, 0.42, 0.2), (2.0, 1.0, 0.55, 0.22), (3.0, 2.0, 0.5, 0.2), (3.5, 1.5, 0.34, 0.16)]
        for beat, mult, dur_beats, dec in pattern:
            note = synth_bass(bass_root * mult, dur_beats * BEAT, decay=dec, drive=0.3)
            add_stereo(left, right, bar_start(bar, beat), note, 0.42, 0.0)

        # Glockenspiel sparkle on chord tones
        sparkle_notes = [chord["arp"][2] * 2.0, chord["arp"][3] * 1.0, chord["arp"][1] * 2.0]
        for idx, beat in enumerate((2.75, 3.75)):
            bell = synth_bell(sparkle_notes[(bar + idx) % 3], 0.55, decay=0.2)
            add_stereo(left, right, bar_start(bar, beat), bell, 0.11, 0.55 if idx == 0 else -0.55)

    # Lead melody: 4 full 8-bar phrases + first 4 bars of the phrase for bars 32..35.
    for phrase in range(4):
        base_bar = phrase * 8
        for rel_bar, beat, note, dur_beats in MELODY_PHRASE:
            bar = base_bar + rel_bar
            if bar >= BARS:
                continue
            lead = synth_lead(midi(note), dur_beats * BEAT * 0.96, vibrato=0.009, decay=0.34)
            add_stereo(left, right, bar_start(bar, beat), lead, 0.34, -0.12)
            if dur_beats >= 0.7:
                # light octave echo for sparkle
                echo = synth_lead(midi(note + 12), dur_beats * BEAT * 0.6, vibrato=0.006, decay=0.2)
                add_stereo(left, right, bar_start(bar, beat + 0.25), echo, 0.1, 0.4)
    for rel_bar, beat, note, dur_beats in MELODY_PHRASE:
        bar = 32 + rel_bar
        if bar >= BARS or rel_bar > 3:
            continue
        lead = synth_lead(midi(note), dur_beats * BEAT * 0.96, vibrato=0.009, decay=0.34)
        add_stereo(left, right, bar_start(bar, beat), lead, 0.34, -0.12)

    stereo = np.stack([left, right], axis=1)
    stereo = normalize(stereo, 0.82)
    return stereo


def build_chase_loop() -> np.ndarray:
    left = np.zeros(LOOP_N)
    right = np.zeros(LOOP_N)

    kick = drum_kick(0.95)
    kick_pick = drum_kick(0.65)
    snare = drum_rim(0.95)
    hat_closed = drum_hat(False, 0.7)
    hat_accent = drum_hat(False, 1.0)
    hat_open = drum_hat(True, 0.8)
    tom_hi = drum_tom(190.0, 0.8)
    tom_mid = drum_tom(155.0, 0.85)
    tom_lo = drum_tom(120.0, 0.9)
    crash = drum_crash(0.8)

    for bar in range(BARS):
        chord = BAR_CHORDS[bar % 4]

        # Four-on-the-floor kick plus a 16th pickup on odd bars
        for beat in (0.0, 1.0, 2.0, 3.0):
            add_stereo(left, right, bar_start(bar, beat), kick, 0.44, 0.0)
        if bar % 2 == 1:
            add_stereo(left, right, bar_start(bar, 3.75), kick_pick, 0.38, 0.0)

        # Backbeat snare/clap with ghost note
        add_stereo(left, right, bar_start(bar, 1.0), snare, 0.34, -0.06)
        add_stereo(left, right, bar_start(bar, 3.0), snare, 0.34, 0.06)
        if bar % 2 == 0:
            add_stereo(left, right, bar_start(bar, 2.75), snare, 0.13, 0.15)

        # 16th hats, open hats on offbeat 8ths
        for step in range(16):
            beat = step * 0.25
            on_eighth = step % 2 == 0
            on_quarter = step % 4 == 0
            if step == 6 or step == 14:
                add_stereo(left, right, bar_start(bar, beat), hat_open, 0.2, 0.3)
                continue
            sig = hat_accent if on_quarter else (hat_closed if on_eighth else drum_hat(False, 0.42))
            add_stereo(left, right, bar_start(bar, beat), sig, 0.19 if on_quarter else (0.15 if on_eighth else 0.11), 0.32 if step % 4 == 2 else -0.3)

        # Fill at the end of every 8th bar and a crash on the next downbeat
        if bar % 8 == 7:
            for i, tom in enumerate((tom_hi, tom_mid, tom_lo)):
                add_stereo(left, right, bar_start(bar, 3.0 + i * 0.25), tom, 0.3, -0.3 + i * 0.3)
        if bar % 8 == 0:
            add_stereo(left, right, bar_start(bar, 0.0), crash, 0.16, 0.0)

        # Driving 8th-note saw bass
        bass_root = chord["bass"]
        ostinato = [0, 0, 12, 0, 7, 0, 12, 7]
        for step, semis in enumerate(ostinato):
            f = bass_root * (2.0 ** (semis / 12.0))
            nn = int(0.21 * SR)
            tt = tvec(nn)
            ph = osc_phase(f, nn)
            sig = 0.6 * saw(ph, 7) + 0.35 * square(ph, 4) + 0.25 * np.sin(ph)
            sig = filt(sig, lo=70, hi=900, slope=1.8)
            env = np.minimum(1.0, tt / 0.004) * np.exp(-tt * 9.5) * np.clip((0.21 - tt) / 0.02, 0.0, 1.0)
            note = normalize(sig * env, 0.65)
            add_stereo(left, right, bar_start(bar, step * 0.5), note, 0.24, 0.0)

        # 16th-note arpeggio
        tones = chord["arp"]
        order = [0, 1, 2, 3, 2, 1, 0, 2, 1, 2, 3, 2, 1, 0, 2, 3]
        for step in range(16):
            f = tones[order[(step + bar) % len(order)]]
            note = synth_pluck(f, 0.14, decay=0.065, harmonics=5)
            pan = 0.42 if step % 2 == 0 else -0.42
            add_stereo(left, right, bar_start(bar, step * 0.25), note, 0.2, pan)

        # Chase chord stabs with slight width
        for beat in (0.0, 2.5):
            stab_l = synth_organ_chord(chord["pad"], 0.34, decay=0.12, brightness=0.95)
            stab_r = synth_organ_chord([f * 1.004 for f in chord["pad"]], 0.34, decay=0.12, brightness=0.95)
            add_stereo(left, right, bar_start(bar, beat), stab_l, 0.2, -0.35)
            add_stereo(left, right, bar_start(bar, beat), stab_r, 0.2, 0.35)

        # Riser into the next 4-bar cycle
        if bar % 4 == 3:
            riser_n = int(1.0 * SR)
            tt = tvec(riser_n)
            rr = rng(1200 + bar)
            nz = filt(rr.standard_normal(riser_n), lo=900, hi=7500, slope=1.8)
            env = (tt / 1.0) ** 1.8 * np.clip((1.0 - tt) / 0.04, 0.0, 1.0)
            sweep_f = 210.0 + 720.0 * (tt / 1.0) ** 1.6
            sweep = np.sin(osc_phase(sweep_f, riser_n)) * 0.35 + 0.2 * tri(osc_phase(sweep_f, riser_n), 4)
            riser = normalize((nz * 0.55 + sweep) * env, 0.6)
            add_stereo(left, right, bar_start(bar, 3.0), riser, 0.2, 0.0)

    stereo = np.stack([left, right], axis=1)
    stereo = normalize(stereo, 0.82)
    return stereo


def build_game_over_sting() -> np.ndarray:
    dur = 5.0
    n = int(dur * SR)
    left = np.zeros(n)
    right = np.zeros(n)

    # Descending sad trombone-ish phrase in A minor
    phrase = [(0.0, 69, 0.62), (0.62, 67, 0.62), (1.24, 65, 0.62), (1.86, 64, 0.85)]
    for idx, (start, note, length) in enumerate(phrase):
        nn = int(length * SR)
        tt = tvec(nn)
        f = midi(note)
        bend = 1.0 - 0.045 * np.clip((tt - length * 0.55) / (length * 0.45), 0.0, 1.0)
        freq = f * bend * (1.0 + 0.012 * np.sin(TWO_PI * 5.6 * tt))
        ph = osc_phase(freq, nn)
        sig = 0.5 * saw(ph, 7) + 0.35 * tri(ph, 4) + 0.2 * square(ph, 3)
        sig = filt(sig, lo=100, hi=1800, slope=1.6)
        env = np.minimum(1.0, tt / 0.04) * np.exp(-tt * 1.6) * np.clip((length - tt) / 0.08, 0.0, 1.0)
        add_stereo(left, right, int((start + 0.02) * SR), normalize(sig * env, 0.6), 0.34 if idx < 3 else 0.26, -0.15)

    # Low sustained minor chord + falling whoop that fades out
    chord = [110.0, 164.81, 220.0, 261.63]
    nn = int(3.0 * SR)
    tt = tvec(nn)
    for f in chord:
        ph = osc_phase(f, nn)
        sig = (0.55 * tri(ph, 5) + 0.35 * np.sin(ph) + 0.15 * saw(ph, 4)) * filt(np.ones(nn), hi=1800)
        env = np.minimum(1.0, tt / 0.08) * np.exp(-tt * 0.85) * np.clip((3.0 - tt) / 0.5, 0.0, 1.0)
        add_stereo(left, right, int(2.0 * SR), normalize(sig * env, 0.5), 0.22, 0.0)

    # Eerie theremin slide down
    wn = int(2.4 * SR)
    wt = tvec(wn)
    wf = 700.0 * np.exp(-wt * 0.75) + 180.0
    wf *= 1.0 + 0.02 * np.sin(TWO_PI * 6.2 * wt)
    wph = osc_phase(wf, wn)
    wsig = 0.6 * np.sin(wph) + 0.25 * tri(wph, 3)
    wenv = np.minimum(1.0, wt / 0.08) * np.exp(-wt * 0.7) * np.clip((2.4 - wt) / 0.35, 0.0, 1.0)
    add_stereo(left, right, int(2.1 * SR), normalize(wsig * wenv, 0.5), 0.22, 0.3)

    # Final little bells and low thump
    add_stereo(left, right, int(0.0 * SR), drum_kick(0.8), 0.4, 0.0)
    for idx, (start, note) in enumerate([(3.9, 69), (4.12, 64), (4.34, 57)]):
        bell = synth_bell(midi(note + 12), 0.55, decay=0.2)
        add_stereo(left, right, int(start * SR), bell, 0.2, 0.5 if idx % 2 == 0 else -0.5)

    stereo = np.stack([left, right], axis=1)
    stereo = normalize(stereo, 0.78)
    # global fade to zero at the end
    fade_n = int(0.6 * SR)
    stereo[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)[:, None] ** 1.6
    stereo[: int(0.005 * SR)] *= np.linspace(0.0, 1.0, int(0.005 * SR))[:, None]
    return stereo


def periodic_noise(n: int, seed: int, lo: float, hi: float) -> np.ndarray:
    """Band-limited noise that is periodic over n samples (loops seamlessly)."""
    r = rng(seed)
    spec = r.standard_normal(n // 2 + 1) + 1j * r.standard_normal(n // 2 + 1)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    mask = np.zeros_like(freqs)
    within = (freqs >= lo) & (freqs <= hi)
    # soft edges
    w = np.zeros_like(freqs)
    w += within.astype(float)
    mask = w
    spec *= mask
    spec[0] = 0
    sig = np.fft.irfft(spec, n=n)
    m = np.max(np.abs(sig))
    return sig / m if m > 0 else sig


def build_ambience_loop() -> np.ndarray:
    dur = 24.0
    n = int(dur * SR)
    t = tvec(n)
    left = np.zeros(n)
    right = np.zeros(n)

    # Fridge compressor hum: harmonics of 60 Hz (periodic over 24 s)
    hum = (
        0.55 * np.sin(TWO_PI * 60.0 * t)
        + 0.28 * np.sin(TWO_PI * 120.0 * t + 0.4)
        + 0.12 * np.sin(TWO_PI * 180.0 * t + 1.1)
        + 0.06 * np.sin(TWO_PI * 240.0 * t + 2.0)
    )
    hum *= 0.78 + 0.22 * np.sin(TWO_PI * (1.0 / 12.0) * t)
    left += hum * 0.045
    right += hum * 0.043

    # Room tone: filtered periodic noise with slow breathing
    tone_l = periodic_noise(n, 1301, 90, 600)
    tone_r = periodic_noise(n, 1302, 90, 600)
    slow = 0.72 + 0.28 * np.sin(TWO_PI * (1.0 / 8.0) * t + 0.6)
    left += tone_l * slow * 0.035
    right += tone_r * slow * 0.035

    # Ceiling fan whoosh, once per 4 s, stereo swept
    fan = periodic_noise(n, 1303, 150, 950)
    fan_env = (0.5 + 0.5 * np.sin(TWO_PI * (1.0 / 4.0) * t - 1.2)) ** 3
    left += fan * fan_env * 0.03
    right += np.roll(fan, int(0.02 * SR)) * fan_env * 0.028

    # Neon sign buzz with periodic flicker (120 Hz)
    buzz = np.zeros(n)
    for start in np.arange(0.0, dur, 6.0):
        length = 5.2
        nn = int(length * SR)
        tt = tvec(nn)
        flicker = 0.65 + 0.35 * np.sign(np.sin(TWO_PI * 0.85 * tt))
        bz = (0.6 * np.sin(TWO_PI * 120.0 * tt) + 0.3 * np.sin(TWO_PI * 240.0 * tt) + 0.15 * np.sin(TWO_PI * 360.0 * tt))
        bz *= flicker * np.minimum(1.0, tt / 0.05) * np.clip((length - tt) / 0.12, 0.0, 1.0)
        add_mono(buzz, int(start * SR), bz)
    left += buzz * 0.008
    right += np.roll(buzz, int(0.004 * SR)) * 0.007

    # Wall clock tick every second and a gentle drip every 6 s
    for beat in range(int(dur)):
        nn = int(0.04 * SR)
        tt = tvec(nn)
        tick = filt(rng(1400 + beat).standard_normal(nn), lo=1800, hi=4200, slope=2.0) * np.exp(-tt * 120.0)
        add_stereo(left, right, int((beat + 0.25) * SR), tick, 0.025, 0.45)
    for idx, start in enumerate([2.0, 8.0, 14.0, 20.0]):
        nn = int(0.18 * SR)
        tt = tvec(nn)
        f = 720.0 + 90.0 * (tt / 0.18)
        ph = osc_phase(f, nn)
        drip = np.sin(ph) * np.exp(-tt * 32.0) * np.minimum(1.0, tt / 0.006)
        add_stereo(left, right, int(start * SR), normalize(drip, 0.3), 0.08, -0.4 + 0.25 * idx)

    stereo = np.stack([left, right], axis=1)
    # periodic signals already loop; events are wrapped inside [0, n)
    return normalize(stereo, 0.24)


# ---------------------------------------------------------------------------
# Build everything
# ---------------------------------------------------------------------------

def main() -> None:
    RUNTIME.mkdir(parents=True, exist_ok=True)
    report: dict[str, dict] = {"sfx": {}, "loops": {}, "music": {}, "ambience": {}}

    sfx_generators: list[tuple[str, str, callable]] = [
        ("player_step_1", "playerStep", lambda: sfx_player_step(0)),
        ("player_step_2", "playerStep", lambda: sfx_player_step(1)),
        ("player_step_3", "playerStep", lambda: sfx_player_step(2)),
        ("player_hurt", "oneShot", sfx_player_hurt),
        ("player_death", "oneShot", sfx_player_death),
        ("blaster_fire_1", "blaster", lambda: sfx_blaster(0)),
        ("blaster_fire_2", "blaster", lambda: sfx_blaster(1)),
        ("bullet_impact_1", "bulletImpact", lambda: sfx_bullet_impact(0)),
        ("bullet_impact_2", "bulletImpact", lambda: sfx_bullet_impact(1)),
        ("zombie_groan_1", "zombieGroan", lambda: sfx_zombie_groan(0)),
        ("zombie_groan_2", "zombieGroan", lambda: sfx_zombie_groan(1)),
        ("zombie_groan_3", "zombieGroan", lambda: sfx_zombie_groan(2)),
        ("runner_squeal_1", "runnerSqueal", lambda: sfx_runner_squeal(0)),
        ("runner_squeal_2", "runnerSqueal", lambda: sfx_runner_squeal(1)),
        ("zombie_hit_1", "zombieHit", lambda: sfx_zombie_hit(0)),
        ("zombie_hit_2", "zombieHit", lambda: sfx_zombie_hit(1)),
        ("zombie_die_1", "zombieDie", lambda: sfx_zombie_die(0)),
        ("zombie_die_2", "zombieDie", lambda: sfx_zombie_die(1)),
        ("zombie_die_3", "zombieDie", lambda: sfx_zombie_die(2)),
        ("zombie_spawn", "oneShot", sfx_zombie_spawn),
        ("board_build", "oneShot", sfx_board_build),
        ("board_hit_1", "boardHit", lambda: sfx_board_hit(0)),
        ("board_hit_2", "boardHit", lambda: sfx_board_hit(1)),
        ("board_break", "oneShot", sfx_board_break),
        ("credit_tick", "oneShot", sfx_credit_tick),
        ("wave_start", "oneShot", sfx_wave_start),
        ("wave_clear", "oneShot", sfx_wave_clear),
        ("ui_tap", "oneShot", sfx_ui_tap),
        ("ui_denied", "oneShot", sfx_ui_denied),
    ]
    assert len(sfx_generators) == 29

    groups: dict[str, list[str]] = {}
    sfx_index: dict[str, dict] = {}
    for name, group, generator in sfx_generators:
        sig = generator()
        path = RUNTIME / "sfx" / f"{name}.wav"
        write_wav(path, sig)
        st = stats(sig)
        duration = round(len(sig) / SR, 3)
        sfx_index[name] = {
            "file": f"sfx/{name}.wav",
            "group": group,
            "durationSeconds": duration,
            **st,
            "bytes": path.stat().st_size,
        }
        report["sfx"][name] = {"duration": duration, **st, "bytes": path.stat().st_size}
        groups.setdefault(group, []).append(name)
    groups.pop("oneShot", None)

    # Low health loop
    low = make_low_health_loop()
    low_path = RUNTIME / "sfx" / "sfx_low_health_loop.ogg"
    write_ogg(low_path, low, quality=4.0)
    report["loops"]["lowHealth"] = {"duration": 4.0, **stats(low), "bytes": low_path.stat().st_size}

    # Music
    base = build_base_loop()
    chase = build_chase_loop()
    if base.shape != chase.shape or base.shape[0] != LOOP_N:
        raise RuntimeError(f"music loops misaligned: base={base.shape} chase={chase.shape}")
    base_path = RUNTIME / "music" / "gameplay_base_loop.ogg"
    chase_path = RUNTIME / "music" / "gameplay_chase_layer.ogg"
    write_ogg(base_path, base, quality=4.2)
    write_ogg(chase_path, chase, quality=4.2)
    report["music"]["base"] = {"duration": LOOP_SECONDS, **stats(base), "bytes": base_path.stat().st_size}
    report["music"]["chase"] = {"duration": LOOP_SECONDS, **stats(chase), "bytes": chase_path.stat().st_size}

    sting = build_game_over_sting()
    sting_path = RUNTIME / "music" / "game_over_sting.ogg"
    write_ogg(sting_path, sting, quality=4.5)
    report["music"]["gameOver"] = {"duration": round(len(sting) / SR, 3), **stats(sting), "bytes": sting_path.stat().st_size}

    amb = build_ambience_loop()
    amb_path = RUNTIME / "ambience" / "diner_loop.ogg"
    write_ogg(amb_path, amb, quality=3.5)
    report["ambience"]["diner"] = {"duration": 24.0, **stats(amb), "bytes": amb_path.stat().st_size}

    # Loop boundary check for music and ambience
    for label, arr in (("base", base), ("chase", chase), ("ambience", amb)):
        jump = float(np.max(np.abs(arr[0] - arr[-1])))
        report.setdefault("loopBoundaryDelta", {})[label] = round(jump, 5)

    audio_index = {
        "version": "1.0.0",
        "generator": "art-source/kit/audio/generate_audio.py",
        "format": {"wav": "PCM 16-bit mono 44.1 kHz", "ogg": "Vorbis 44.1 kHz"},
        "unlock": "unlock on first user gesture, then arm music and ambience",
        "sfxCount": len(sfx_index),
        "sfx": sfx_index,
        "groups": groups,
        "loops": {
            "lowHealth": {
                "file": "sfx/sfx_low_health_loop.ogg",
                "loop": True,
                "durationSeconds": 4.0,
                "gain": 0.55,
                "threshold": 0.3,
                **stats(low),
            }
        },
        "music": {
            "base": {
                "file": "music/gameplay_base_loop.ogg",
                "loop": True,
                "durationSeconds": LOOP_SECONDS,
                "bpm": 120,
                "bars": BARS,
                "gain": 0.55,
                **stats(base),
            },
            "chase": {
                "file": "music/gameplay_chase_layer.ogg",
                "loop": True,
                "durationSeconds": LOOP_SECONDS,
                "bpm": 120,
                "bars": BARS,
                "gain": 0.45,
                **stats(chase),
            },
            "gameOver": {
                "file": "music/game_over_sting.ogg",
                "loop": False,
                "durationSeconds": round(len(sting) / SR, 3),
                "gain": 0.7,
                **stats(sting),
            },
        },
        "ambience": {
            "diner": {
                "file": "ambience/diner_loop.ogg",
                "loop": True,
                "durationSeconds": 24.0,
                "gain": 0.35,
                **stats(amb),
            }
        },
    }
    (RUNTIME / "audio.json").write_text(json.dumps(audio_index, indent=1), encoding="utf-8")
    REPORT_PATH.write_text(json.dumps(report, indent=1), encoding="utf-8")

    total = sum(p.stat().st_size for p in RUNTIME.rglob("*") if p.is_file())
    print(f"SFX WAVs: {len(sfx_index)}")
    for section in ("loops", "music", "ambience"):
        for key, value in report[section].items():
            print(f"{section:9s} {key:9s} {value['duration']:6.2f}s  peak {value['peak']:.2f}  rms {value['rms']:.3f}  {value['bytes']/1024:7.1f} KiB")
    print(f"music loop samples: base={base.shape[0]} chase={chase.shape[0]} ({LOOP_SECONDS}s)")
    print(f"loop boundary deltas: {report.get('loopBoundaryDelta')}")
    print(f"audio total: {total/1024:.1f} KiB ({total/1024/1024:.2f} MiB)")
    if total > 10 * 1024 * 1024:
        raise RuntimeError("audio budget exceeded (10 MB)")


if __name__ == "__main__":
    main()
