#!/usr/bin/env python3
# Outil de Claude (pas pour le live, pas pour Windows) : place les coupures des fichiers ElevenLabs avec la reconnaissance
# vocale, puis vérifie chaque phrase découpée. Les pauses entre deux phrases d'un bloc ressemblent aux pauses entre deux
# phrases d'une même réplique : le silence seul se trompe parfois (6 phrases sur 275 sur des blocs de test).
#
#   1. python3 scripts/aligner_elevenlabs.py [recus = voix_elevenlabs/recus]          → recus/coupes.json
#   2. node scripts/decouper_elevenlabs.js [recus] --coupes recus/coupes.json        → phrases/*.mp3 + index.json
#   3. python3 scripts/aligner_elevenlabs.py --verifier [voix_elevenlabs]             → verification.json (phrase par phrase)
#
# Étape 1 : Whisper (faster-whisper, modèle « small », local, gratuit) transcrit chaque bloc avec l'heure de chaque mot.
# Le texte entendu est aligné lettre à lettre sur le texte attendu (distance d'édition) ; chaque mot entendu prend le numéro
# de la phrase attendue où tombent ses lettres (étiquettes croissantes, programmation dynamique). La coupure i est entre
# la fin du dernier mot de la phrase i et le début du premier mot de la phrase i + 1. decouper_elevenlabs.js choisit
# ensuite le silence qui tombe dans cet intervalle.
# Étape 3 : chaque phrase découpée est retranscrite seule et comparée à son texte (lettres retrouvées, interjections
# exclues). Contrôle grossier : il attrape une phrase absente, un mauvais fichier, une voix ratée (rappel < 0,5), pas
# une coupure décalée d'une demi-phrase (sur des blocs de test faits avec Piper, le bruit de Whisper est plus grand que
# cet écart). Les coupures douteuses sont celles que decouper_elevenlabs.js liste dans index.json → « corrigees »
# (désaccord entre reconnaissance vocale et silences) et « alertes » : les faire écouter à l'utilisateur.
import json, os, re, sys, unicodedata, argparse

ICI = os.path.dirname(os.path.abspath(__file__))
EL = os.path.join(ICI, '..', 'voix_elevenlabs')


def norm(t):
    t = re.sub(r'\[[^\]]*\]', ' ', t).lower().replace('œ', 'oe').replace('æ', 'ae')
    t = unicodedata.normalize('NFKD', t)
    return ''.join(c for c in t if c.isalnum() and not unicodedata.combining(c))


def aligner_lettres(E, T):
    """distance d'édition E (attendu) / T (entendu) ; renvoie pour chaque lettre de T l'indice de E (ou -1)"""
    m, n = len(E), len(T)
    D = [list(range(n + 1))] + [[i] + [0] * n for i in range(1, m + 1)]
    for i in range(1, m + 1):
        Di, Dp, e = D[i], D[i - 1], E[i - 1]
        for j in range(1, n + 1):
            Di[j] = min(Dp[j - 1] + (e != T[j - 1]), Dp[j] + 1, Di[j - 1] + 1)
    lien, i, j = [-1] * n, m, n
    while i > 0 and j > 0:
        if D[i][j] == D[i - 1][j - 1] + (E[i - 1] != T[j - 1]):
            if E[i - 1] == T[j - 1]: lien[j - 1] = i - 1
            i, j = i - 1, j - 1
        elif D[i][j] == D[i - 1][j] + 1: i -= 1
        else: j -= 1
    return lien


def etiqueter(compte, n):
    """compte[w][p] = lettres du mot w alignées sur la phrase p ; étiquettes croissantes au moindre désaccord"""
    W, INF = len(compte), float('inf')
    C = [[INF] * n for _ in range(W)]; P = [[0] * n for _ in range(W)]
    for p in range(n): C[0][p] = sum(compte[0]) - compte[0][p]
    for w in range(1, W):
        meilleur, arg = INF, 0
        for p in range(n):
            if C[w - 1][p] < meilleur: meilleur, arg = C[w - 1][p], p
            C[w][p] = meilleur + sum(compte[w]) - compte[w][p]; P[w][p] = arg
    p = min(range(n), key=lambda q: C[W - 1][q]); lab = [0] * W
    for w in range(W - 1, -1, -1): lab[w] = p; p = P[w][p]
    return lab


def charger_modele(nom):
    from faster_whisper import WhisperModel
    return WhisperModel(nom, device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)


def ffmpeg():
    f = os.path.join(ICI, '..', 'node_modules', 'ffmpeg-static', 'ffmpeg' + ('.exe' if os.name == 'nt' else ''))
    return f if os.path.exists(f) else 'ffmpeg'


def lire16k(f):   # décodage par ffmpeg (16 kHz mono) : pas de dépendance au décodeur de faster-whisper
    import subprocess, numpy as np
    r = subprocess.run([ffmpeg(), '-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).copy()


def transcrire(modele, f, indice='', marge=0.0):
    x = lire16k(f) if isinstance(f, str) else f
    if marge:   # silence autour d'une phrase courte : moins d'hallucinations (« Sous-titres réalisés par… »)
        import numpy as np; z = np.zeros(int(16000 * marge), np.float32); x = np.concatenate([z, x, z])
    segs, _ = modele.transcribe(x, language='fr', word_timestamps=True, beam_size=5, vad_filter=False,
                                condition_on_previous_text=False, initial_prompt=indice[:800] or None)
    return [(w.word, w.start, w.end) for s in segs for w in (s.words or [])]


def coupes_bloc(modele, f, phrases):
    textes = [p['sous_titre'] for p in phrases]
    mots = transcrire(modele, f, ' '.join(textes))
    if len(norm(''.join(w for w, _, _ in mots))) < 0.6 * len(norm(' '.join(textes))):   # l'indice a pu faire halluciner : sans
        sans = transcrire(modele, f)
        if len(norm(''.join(w for w, _, _ in sans))) > len(norm(''.join(w for w, _, _ in mots))): mots = sans
    E, lab_e = '', []
    for i, t in enumerate(textes): a = norm(t); E += a; lab_e += [i] * len(a)
    T, mot_de = '', []
    for k, (w, _, _) in enumerate(mots): a = norm(w); T += a; mot_de += [k] * len(a)
    if not T: return {'alerte': 'rien entendu'}
    lien = aligner_lettres(E, T)
    n = len(textes); compte = [[0] * n for _ in mots]
    for j, i in enumerate(lien):
        if i >= 0: compte[mot_de[j]][lab_e[i]] += 1
    garde = [k for k in range(len(mots)) if sum(compte[k])]   # mots sans aucune lettre attendue (bruit, balise lue…) : ignorés
    if not garde: return {'alerte': 'texte méconnaissable'}
    lab = etiqueter([compte[k] for k in garde], n)
    retrouve = sum(1 for i in lien if i >= 0) / max(1, len(E))
    coupes, manque = [], []
    for i in range(n - 1):
        avant = [garde[x] for x, l in enumerate(lab) if l <= i]; apres = [garde[x] for x, l in enumerate(lab) if l > i]
        if not avant or not apres: coupes.append(None); continue
        a, b = mots[avant[-1]][2], mots[apres[0]][1]
        sur = i in lab and (i + 1) in lab                       # les deux phrases voisines ont bien été entendues
        coupes.append({'a': round(min(a, b), 3), 'b': round(max(a, b), 3), 'sur': sur})
    for p in range(n):
        if p not in lab: manque.append(phrases[p]['id'])
    r = {'coupes': coupes, 'retrouve': round(retrouve, 3)}
    if manque: r['alerte'] = 'phrase(s) pas entendue(s) : ' + ', '.join(manque)
    return r


# interjections : Whisper les écrit n'importe comment (« Ho ho ho » → « Au re-re ») ; ni comptées ni exigées
INTERJ = re.compile(r"\b(h+m+|hum+|ho+|oh+|ah+|ha+|euh+|pf+|bah|he|hein|ouh|oups|o)\b")
def sans_interj(t):
    t = unicodedata.normalize('NFKD', re.sub(r'\[[^\]]*\]', ' ', t).lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return INTERJ.sub(' ', re.sub(r"[^\w']+|'", ' ', t))


def scores(attendu, entendu):
    """(rappel, précision) en lettres : rappel = lettres attendues retrouvées, précision = lettres entendues attendues"""
    A, B = norm(sans_interj(attendu)), norm(sans_interj(entendu))
    if not A: return 1.0, 1.0
    if not B: return 0.0, 0.0
    n = sum(1 for i in aligner_lettres(A, B) if i >= 0)
    return n / len(A), n / len(B)


def ratio_lettres(attendu, entendu):
    return scores(attendu, entendu)[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dossier', nargs='?')
    ap.add_argument('--sortie'); ap.add_argument('--modele', default='small'); ap.add_argument('--verifier', action='store_true')
    ap.add_argument('--seuil', type=float, default=0.5)
    o = ap.parse_args()
    banque = json.load(open(os.path.join(EL, 'repliques.json'), encoding='utf8'))
    modele = charger_modele(o.modele)
    if o.verifier:   # étape 3 : chaque phrase découpée, transcrite seule
        d = os.path.abspath(o.dossier or EL); idx = json.load(open(os.path.join(d, 'index.json'), encoding='utf8'))
        res, mauvais = {}, []
        for b in banque['blocs']:
            for p in b['phrases']:
                e = idx['phrases'].get(p['id'])
                if not e: continue
                # sans indice de texte (contrôle indépendant ; l'indice fait halluciner sur une phrase courte), puis brut si douteux
                f = os.path.join(d, e['fichier']); x = lire16k(f); r, t = -1, ''
                for marge in (0.5, 0.0):
                    t2 = ' '.join(''.join(w for w, _, _ in transcrire(modele, x, marge=marge)).split()); r2, q2 = scores(p['sous_titre'], t2)
                    if r2 > r: r, q, t = r2, q2, t2
                    if r >= 0.8: break
                res[p['id']] = {'rappel': round(r, 3), 'precision': round(q, 3), 'entendu': t}
                if r < o.seuil: mauvais.append(p['id']); print(f"  ⚠ {p['id']} ({r:.0%}) attendu « {p['sous_titre']} » · entendu « {t.strip()} »", flush=True)
        json.dump({'phrases': res, 'a_revoir': mauvais}, open(os.path.join(d, 'verification.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(f"{len(res)} phrase(s) vérifiée(s), {len(mauvais)} à revoir → {os.path.join(d, 'verification.json')}")
        return
    recus = os.path.abspath(o.dossier or os.path.join(EL, 'recus'))
    fichiers = [f for f in os.listdir(recus) if re.match(r'^\d{1,2}(\D.*)?\.(mp3|wav|m4a|ogg|flac)$', f, re.I)]
    par_bloc = {}
    for f in sorted(fichiers, key=len): par_bloc.setdefault(f'{int(re.match(r"\d+", f).group()):02d}', f)
    sortie = o.sortie or os.path.join(recus, 'coupes.json'); out = {}
    for b in banque['blocs']:
        f = par_bloc.get(b['bloc'])
        if not f: continue
        r = coupes_bloc(modele, os.path.join(recus, f), b['phrases']); out[b['bloc']] = r
        etat = '⚠ ' + r['alerte'] if 'alerte' in r else '✓'
        print(f"  {etat} bloc {b['bloc']} : {sum(1 for c in r.get('coupes', []) if c and c['sur'])}/{len(b['phrases']) - 1} coupures sûres · {r.get('retrouve', 0):.0%} du texte retrouvé", flush=True)
    json.dump(out, open(sortie, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(f"{len(out)} bloc(s) → {sortie}")


if __name__ == '__main__':
    main()
