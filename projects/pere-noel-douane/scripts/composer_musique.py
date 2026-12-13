# Musique originale du Poste-Frontière (composée par programme pour ce live, libre de droits) :
# marimba et cordes pincées en croches, 94 battements par minute, registre médium (ré 4 à la 5), pas de basse ni de batterie,
# une nappe très douce, un peu de réverbération. Boucle raccordée sans couture (la fin rejoint le début).
# Esprit voulu (mesuré sur le live de référence, sans en reprendre une note) : fond tonal léger, croches régulières,
# timbre « pincé / maillet », discret sous les voix.
# Usage : python scripts/composer_musique.py   ->  public/assets/audio/musique_village.ogg (+ .mp3) et musique_village.json
import json, os, subprocess, sys, wave
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(os.path.dirname(ICI), 'public', 'assets', 'audio')
os.makedirs(SORTIE, exist_ok=True)
SR = 44100
BPM = 94
CROCHE = 60 / BPM / 2
MESURE = CROCHE * 8
rng = np.random.default_rng(1224)

NOTES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
def hz(n):
    nom, octave = n[:-1], int(n[-1])
    return 440.0 * 2 ** ((NOTES[nom] + 12 * (octave + 1) - 69) / 12)

ACCORDS = {
    'F#m': ['F#4', 'A4', 'C#5', 'F#5'], 'D': ['D4', 'F#4', 'A4', 'D5'], 'A': ['E4', 'A4', 'C#5', 'E5'], 'E': ['E4', 'G#4', 'B4', 'E5'],
    'Bm': ['D4', 'F#4', 'B4', 'D5'], 'C#m': ['E4', 'G#4', 'C#5', 'E5'],
}
GRILLE = ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'Bm', 'E', 'D', 'A', 'E', 'F#m', 'D', 'A', 'Bm', 'E']
MOTIFS = [[0, 1, 2, 1, 3, 2, 1, 2], [0, 2, 1, 2, 3, 2, 1, 2], [1, 2, 3, 2, 1, 2, 0, 2], [0, 1, 2, 3, 2, 1, 2, 1]]
# mélodie (noire = 2 croches) : (mesure, croche de départ, note, durée en croches)
MELODIE = [(1, 0, 'F#5', 3), (1, 4, 'E5', 2), (3, 0, 'C#5', 3), (3, 4, 'B4', 2), (5, 0, 'A5', 3), (5, 4, 'F#5', 2), (7, 0, 'G#5', 4),
           (8, 0, 'F#5', 2), (8, 2, 'A5', 2), (8, 4, 'F#5', 4), (9, 0, 'E5', 2), (9, 2, 'C#5', 2), (9, 4, 'E5', 4),
           (10, 0, 'B4', 2), (10, 2, 'E5', 2), (10, 4, 'G#5', 4), (11, 0, 'A5', 6),
           (12, 0, 'F#5', 2), (12, 2, 'E5', 2), (12, 4, 'D5', 4), (13, 0, 'C#5', 2), (13, 2, 'E5', 2), (13, 4, 'A5', 4),
           (14, 0, 'F#5', 2), (14, 2, 'D5', 2), (14, 4, 'B4', 4), (15, 0, 'G#4', 2), (15, 2, 'B4', 2), (15, 4, 'E5', 4)]

DUREE = len(GRILLE) * MESURE
QUEUE = 4.0
N = int((DUREE + QUEUE) * SR)
gauche = np.zeros(N); droite = np.zeros(N)


def poser(signal, t, gain, pan):
    i = int(round(t * SR)); j = min(N, i + len(signal)); s = signal[:j - i] * gain
    gauche[i:j] += s * np.sqrt(0.5 * (1 - pan)); droite[i:j] += s * np.sqrt(0.5 * (1 + pan))


def marimba(f, vel=1.0):
    d = 1.6 * (440 / f) ** 0.35; n = int(min(d * 4, 3.0) * SR); t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t / d) + 0.22 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / (d * 0.22))
         + 0.05 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / (d * 0.07)))
    clic = rng.normal(0, 1, n) * np.exp(-t / 0.004) * 0.08
    clic = np.convolve(clic, np.ones(6) / 6, 'same')
    a = np.minimum(1, t / 0.003)
    return (s + clic) * a * vel


def pince(f, duree, vel=1.0):
    n = int((duree + 1.2) * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for k in range(1, 9):
        if f * k > 9000: break
        s += np.sin(2 * np.pi * f * k * t + rng.uniform(0, 0.3)) / k ** 1.25 * np.exp(-t * (1.6 + 1.9 * k))
    a = np.minimum(1, t / 0.006)
    fin = np.clip(1 - (t - duree) / 1.0, 0, 1) ** 2
    return s * a * fin * vel


def nappe(notes, duree):
    n = int((duree + 1.5) * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for nt in notes:
        f = hz(nt)
        for k, amp in ((1, 1), (2, 0.25), (3, 0.08)):
            s += amp * (np.sin(2 * np.pi * f * k * t) + np.sin(2 * np.pi * f * k * 1.003 * t + 1.1)) * 0.5
    env = np.minimum(1, t / 0.6) * np.clip(1 - (t - duree) / 1.5, 0, 1)
    return s * env / len(notes)


for m, nom in enumerate(GRILLE):
    tons = ACCORDS[nom]; motif = MOTIFS[(m // 2) % len(MOTIFS)]
    for c, k in enumerate(motif):
        t = m * MESURE + c * CROCHE + rng.normal(0, 0.004)
        vel = (1.0 if c % 2 == 0 else 0.78) * (1.08 if c == 0 else 1) * rng.uniform(0.92, 1.05)
        poser(marimba(hz(tons[k]), vel), max(0, t), 0.32, -0.25 if c % 2 else 0.2)
    poser(nappe(tons[:3], MESURE), m * MESURE, 0.05, 0)
for (m, c, nt, d) in MELODIE:
    t = m * MESURE + c * CROCHE + rng.normal(0, 0.006)
    poser(pince(hz(nt), d * CROCHE, rng.uniform(0.9, 1.0)), max(0, t), 0.2, 0.05)
    poser(pince(hz(nt) * 2, d * CROCHE, 0.25), max(0, t + 0.012), 0.05, 0.3)   # doublure légère à l'octave


# réverbération : réponse impulsionnelle (bruit décroissant, filtré), convolution par FFT
def reverb(x, duree=1.6, mouille=0.2, graine=3):
    r = np.random.default_rng(graine); n = int(duree * SR); t = np.arange(n) / SR
    ir = r.normal(0, 1, n) * np.exp(-t / (duree / 6.0))
    ir = np.convolve(ir, np.ones(8) / 8, 'same'); ir[:int(0.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum())
    m = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:len(x)]
    return x * (1 - mouille) + y * mouille * 0.9


gauche = reverb(gauche, graine=3); droite = reverb(droite, graine=4)
L = int(round(DUREE * SR))
sortie = np.stack([gauche, droite], 1)
boucle = sortie[:L].copy(); boucle[:N - L] += sortie[L:]          # la traîne de la fin retombe sur le début : boucle sans couture
boucle = np.tanh(boucle * 1.0) if np.abs(boucle).max() > 1 else boucle
boucle *= 10 ** (-1.5 / 20) / np.abs(boucle).max()                 # crête à -1,5 dBFS (le volume se règle dans la page)

wav = os.path.join(SORTIE, 'musique_village.wav')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((boucle * 32767).astype('<i2').tobytes())
for ext, args in (('ogg', ['-c:a', 'libvorbis', '-q:a', '5']), ('mp3', ['-c:a', 'libmp3lame', '-b:a', '192k'])):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, *args, os.path.join(SORTIE, f'musique_village.{ext}')], check=True)
os.remove(wav)
rms = 20 * np.log10(np.sqrt((boucle ** 2).mean()))
with open(os.path.join(SORTIE, 'musique_village.json'), 'w', encoding='utf-8') as f:
    json.dump({'titre': 'Le Poste du Pôle Nord (musique originale du live)', 'bpm': BPM, 'boucle_s': round(DUREE, 6), 'echantillons': L, 'frequence': SR,
               'rms_dbfs': round(float(rms), 1), 'licence': 'créée pour ce live, libre d\'utilisation'}, f, ensure_ascii=False, indent=1)
print(f'musique_village.ogg / .mp3 : {DUREE:.2f} s en boucle, {BPM} BPM, RMS {rms:.1f} dBFS')
