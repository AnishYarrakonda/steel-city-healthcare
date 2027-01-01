"""The hearing loss simulation from src/sound.ts, in Python. Same steps, same numbers."""
import numpy as np
from scipy.signal import istft, stft

QUIET_HZ = np.array([125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000])
QUIET_DB = np.array([22.1, 11.4, 4.4, 2.4, 2.4, 2.4, -1.3, -5.8, -5.4, 4.3, 12.6])
N, HOP, RATE = 512, 128, 16000
FREQ = np.fft.rfftfreq(N, 1 / RATE)
BANDS = np.array([c for c in 100 * 2 ** (np.arange(20) / 3) if c < RATE / 2 * .95])
W = np.maximum(0, 1 - np.abs(np.log2(np.maximum(FREQ, 20))[:, None] - np.log2(BANDS)[None]) * 3)
W[FREQ < BANDS[0], 0] = 1
W[FREQ > BANDS[-1], -1] = 1
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)


def active_rms(x):
    p = (x[: len(x) // 400 * 400].reshape(-1, 400) ** 2).mean(1)
    return float(np.sqrt(p[p > p.max() * 1e-3].mean())) if p.max() > 0 else 0.0


def through_ears(x, hz, loss, speech_db):
    unit = 10 ** ((speech_db - 94) / 20) / (active_rms(x) or 1)
    X = stft(x * unit, RATE, nperseg=N, noverlap=N - HOP)[2]
    power = (np.abs(X) ** 2 * 2 / 1.5).T @ (W > .5).astype(float)
    above = 10 * np.log10(power + 1e-20) + 94 - np.interp(np.log2(BANDS), np.log2(QUIET_HZ), QUIET_DB)
    lost = np.interp(np.log2(BANDS), np.log2(hz), loss)
    heard = np.where(above >= 100, above, (above - lost) * 100 / np.maximum(100 - lost, 5))
    gain = np.where(heard > 0, np.minimum(1, 10 ** ((heard - above) / 20)), 1e-4)
    return istft(X * (gain @ W.T).T, RATE, nperseg=N, noverlap=N - HOP)[1][: len(x)] / unit


def level(x, target=.05):
    return np.clip(x * target / (active_rms(x) + 1e-9), -1, 1)
