# Musique originale du Slime Pixel (composée par programme pour ce live, libre de droits).
# 128 battements par minute, énergique : grosse caisse à chaque temps, claquements sur 2 et 4, charleston à contretemps,
# basse en croches, marimba « bulle » sur une gamme pentatonique majeure (fa, sol, la, do, ré) façon pop bonbon, nappe douce.
# Esprit voulu (mesuré sur le live de référence : tempo ≈ 129 BPM, beaucoup d'attaques), sans en reprendre une note.
# Boucle raccordée sans couture : la traîne de la fin retombe sur le début.
# Usage : python scripts/composer_musique.py  ->  public/assets/audio/musique.ogg (+ .mp3) et musique.json
import json, os, subprocess, wave
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(os.path.dirname(ICI), 'public', 'assets', 'audio')
os.makedirs(SORTIE, exist_ok=True)
SR = 44100
BPM = 128
TEMPS = 60 / BPM
DOUBLE = TEMPS / 4
MESURE = TEMPS * 4
rng = np.random.default_rng(1912)
NOTES = {'C': 0, 'C#': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
def hz(n):
    nom, o = n[:-1], int(n[-1]); return 440.0 * 2 ** ((NOTES[nom] + 12 * (o + 1) - 69) / 12)

# grille de 16 mesures (fondamentale de la basse)
GRILLE = ['F', 'C', 'D', 'Bb', 'F', 'C', 'Bb', 'C'] * 2
GAMME = ['F4', 'G4', 'A4', 'C5', 'D5', 'F5', 'G5', 'A5', 'C6']
# motif (doubles croches, indice dans la gamme ou None) ; 4 variantes de deux mesures
MOTIFS = [
    [5, None, 3, None, 4, 3, None, 2, 3, None, 0, None, 2, None, 3, None, 5, None, 7, None, 6, 5, None, 3, 4, None, 3, None, 2, None, None, None],
    [7, None, 5, None, 6, 5, None, 3, 5, None, 4, None, 3, None, 2, None, 3, None, 5, None, 4, 3, None, 2, 0, None, None, None, 2, None, 3, None],
    [5, 5, None, 7, None, 5, 3, None, 4, None, 3, None, 2, None, 0, None, 2, 2, None, 3, None, 5, 4, None, 3, None, 2, None, 0, None, None, None],
    [8, None, 7, None, 5, None, 6, 5, 3, None, 4, None, 5, None, 7, None, 8, None, 7, None, 5, None, 3, None, 4, 3, 2, None, 0, None, None, None],
]
ORDRE = [0, 1, 0, 2, 0, 1, 2, 3]

DUREE = len(GRILLE) * MESURE
QUEUE = 3.0
N = int((DUREE + QUEUE) * SR)
G = np.zeros(N); D = np.zeros(N)

def poser(sig, t, gain=1.0, pan=0.0):
    i = int(round(t * SR)); j = min(N, i + len(sig)); s = sig[:j - i] * gain
    G[i:j] += s * np.sqrt((1 - pan) / 2) * 1.41; D[i:j] += s * np.sqrt((1 + pan) / 2) * 1.41

def kick():
    t = np.arange(int(0.32 * SR)) / SR; f = 48 + 110 * np.exp(-t * 32)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) + 0.25 * np.exp(-t * 300) * rng.normal(0, 1, len(t))
def clap():
    t = np.arange(int(0.22 * SR)) / SR; b = rng.normal(0, 1, len(t)); env = np.exp(-t * 22)
    for k in (0.0, 0.009, 0.018): env += np.exp(-np.maximum(0, t - k) * 180) * (t >= k)
    b = np.convolve(b, [1, -0.9], 'same'); return b * env * 0.35
def hat(ouvert=False):
    t = np.arange(int((0.18 if ouvert else 0.05) * SR)) / SR; b = rng.normal(0, 1, len(t))
    b = b - np.convolve(b, np.ones(4) / 4, 'same'); return b * np.exp(-t * (18 if ouvert else 70)) * 0.5
def basse(f, d):
    t = np.arange(int(d * SR)) / SR; ph = 2 * np.pi * f * t
    s = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sign(np.sin(ph)); env = np.minimum(1, t / 0.004) * np.exp(-t * 6)
    return s * env * (1 - np.exp(-(d - t) * 200))
def bulle(f, d=0.5):   # marimba « bulle » : sinus + partiel ×4, petite remontée de hauteur à l'attaque (son mouillé)
    t = np.arange(int(d * SR)) / SR; g = f * (1 + 0.06 * np.exp(-t * 60))
    ph = 2 * np.pi * np.cumsum(g) / SR
    s = np.sin(ph) * np.exp(-t * 7) + 0.35 * np.sin(4 * ph) * np.exp(-t * 26) + 0.12 * np.sin(10 * ph) * np.exp(-t * 60)
    return s * np.minimum(1, t / 0.0015)
def nappe(fs, d):
    t = np.arange(int(d * SR)) / SR; s = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) + 0.3 * np.sin(4 * np.pi * f * t) for f in fs)
    env = np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.4); return s * env / len(fs)

K, C, H, HO = kick(), clap(), hat(), hat(True)
cache_bulle = {}
for m, racine in enumerate(GRILLE):
    t0 = m * MESURE
    for b in range(4):
        poser(K, t0 + b * TEMPS, 0.95)
        if b in (1, 3): poser(C, t0 + b * TEMPS, 0.55, 0.05)
        poser(HO if b == 3 else H, t0 + b * TEMPS + TEMPS / 2, 0.30, 0.35)
        poser(H, t0 + b * TEMPS + TEMPS * 0.75, 0.12, -0.3)
    f = hz(racine + '2')
    for k in range(8):
        poser(basse(f * (2 if k in (3, 7) else 1), TEMPS / 2 * 0.9), t0 + k * TEMPS / 2, 0.42)
    accord = {'F': ['F4', 'A4', 'C5'], 'C': ['C4', 'E4', 'G4'], 'D': ['D4', 'F4', 'A4'], 'Bb': ['Bb3', 'D4', 'F4']}[racine]
    poser(nappe([hz(n) for n in accord], MESURE), t0, 0.08)
for p in range(8):
    motif = MOTIFS[ORDRE[p]]
    for i, k in enumerate(motif):
        if k is None: continue
        n = GAMME[k]
        if n not in cache_bulle: cache_bulle[n] = bulle(hz(n))
        poser(cache_bulle[n], p * 2 * MESURE + i * DOUBLE, 0.30 if p >= 1 else 0.22, 0.25 * np.sin(i))

def reverb(x, duree=1.2, mouille=0.14, graine=3):
    r = np.random.default_rng(graine); n = int(duree * SR); t = np.arange(n) / SR
    ir = r.normal(0, 1, n) * np.exp(-t / (duree / 6.0)); ir[:int(0.01 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum())
    m = 1 << int(np.ceil(np.log2(len(x) + n)))
    return x * (1 - mouille) + np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:len(x)] * mouille
G = reverb(G, graine=3); D = reverb(D, graine=4)
L = int(round(DUREE * SR))
s = np.stack([G, D], 1); boucle = s[:L].copy(); boucle[:N - L] += s[L:]
boucle = np.tanh(boucle / np.abs(boucle).max() * 1.6) / np.tanh(1.6)
boucle *= 10 ** (-1.5 / 20) / np.abs(boucle).max()
wav = os.path.join(SORTIE, 'musique.wav')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((boucle * 32767).astype('<i2').tobytes())
for ext, args in (('ogg', ['-c:a', 'libvorbis', '-q:a', '5']), ('mp3', ['-c:a', 'libmp3lame', '-b:a', '192k'])):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, *args, os.path.join(SORTIE, f'musique.{ext}')], check=True)
os.remove(wav)
rms = 20 * np.log10(np.sqrt((boucle ** 2).mean()))
with open(os.path.join(SORTIE, 'musique.json'), 'w', encoding='utf-8') as f:
    json.dump({'titre': 'Slime Pixel (musique originale du live)', 'bpm': BPM, 'boucle_s': round(DUREE, 6), 'echantillons': L, 'frequence': SR,
               'rms_dbfs': round(float(rms), 1), 'licence': "créée pour ce live, libre d'utilisation"}, f, ensure_ascii=False, indent=1)
print(f'musique.ogg / .mp3 : {DUREE:.2f} s en boucle, {BPM} BPM, RMS {rms:.1f} dBFS')
