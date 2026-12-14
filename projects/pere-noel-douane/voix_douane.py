# Voix du Poste-Frontière : synthèse vocale locale (Piper, modèle français fr_FR-upmc-medium, corpus UPMC, CC-BY-SA 4.0).
# Deux locuteurs du même modèle : « jessica » = le lutin secrétaire (lit la raison), « pierre » = le Père Noël.
# Programme lancé une seule fois par server.js : il charge la voix puis lit des lignes JSON sur l'entrée standard
#   {"id": "v12", "texte": "Ho ho ho ! Entre !", "locuteur": "pierre"}
# et écrit le fichier voix_live/v12.wav, puis répond sur la sortie standard {"id": "v12", "ok": true, "duree": 2.31}.
# Test seul :  python voix_douane.py --test "Ho ho ho, bonsoir !"
import array, json, os, sys, time, wave, re

ICI = os.path.dirname(os.path.abspath(__file__))
MODELE = os.path.join(ICI, 'voix', 'fr_FR-upmc-medium.onnx')
SORTIE = os.path.join(ICI, 'voix_live')
# (speaker_id, length_scale : > 1 = plus lent et posé, aigu : le fichier est relu plus vite que synthétisé, voix plus haute et plus rapide)
# lutin : × 1,17 = environ 2,7 demi-tons plus haut et 17 % plus rapide (voix de lutin, bien distincte du Père Noël)
LOCUTEURS = {'jessica': (0, 1.0, 1.17), 'pierre': (1, 0.97, 1.0)}


def charger():
    try:
        from piper_tts import PiperVoice, SynthesisConfig
    except ImportError:
        from piper import PiperVoice, SynthesisConfig
    voix = PiperVoice.load(MODELE)
    confs = {nom: SynthesisConfig(speaker_id=sid, length_scale=ls, noise_scale=0.55, noise_w_scale=0.7) for nom, (sid, ls, _) in LOCUTEURS.items()}
    for nom, (_, _, aigu) in LOCUTEURS.items():
        confs[nom].aigu = aigu
    return voix, confs


def prononcable(t):
    t = re.sub(r'[\U0001F000-\U0001FFFF☀-➿️‍]', ' ', t)      # emojis : pas lus à voix haute
    t = t.replace('@', '').replace('#', '').replace('…', '...').replace('«', '').replace('»', '')
    t = re.sub(r'(.)\1{3,}', r'\1\1', t)                                           # « siiiiii » -> « sii »
    return re.sub(r'\s+', ' ', t).strip()


def rogner(fichier, marge=0.04, seuil=330, aigu=1.0):
    # coupe le silence du début et de la fin (garde 40 ms) : le cycle du visiteur suit la durée de la voix.
    # aigu > 1 : fréquence d'échantillonnage annoncée plus haute (mêmes échantillons) : relu plus vite et plus haut
    with wave.open(fichier, 'rb') as w:
        p, sr, n = w.getparams(), w.getframerate(), w.getnframes()
        if p.sampwidth != 2 or p.nchannels != 1 or n == 0:
            return n / sr if sr else 0
        brut = w.readframes(n)
    x = array.array('h', brut)
    if sys.byteorder == 'big':
        x.byteswap()
    bloc = max(1, sr // 100)
    fort = [i for i in range(0, len(x), bloc) if max(abs(v) for v in x[i:i + bloc]) > seuil]
    if not fort:
        a, b = 0, len(x)
    else:
        a = max(0, fort[0] - int(marge * sr)); b = min(len(x), fort[-1] + bloc + int(marge * sr))
    sr2 = int(round(sr * aigu))
    with wave.open(fichier, 'wb') as w:
        w.setparams(p)
        w.setframerate(sr2)
        w.writeframes(brut[2 * a:2 * b])
    return (b - a) / sr2


def dire(voix, conf, texte, fichier):
    with wave.open(fichier, 'wb') as w:
        voix.synthesize_wav(prononcable(texte) or 'Hmm.', w, syn_config=conf)
    try:
        return rogner(fichier, aigu=getattr(conf, 'aigu', 1.0))
    except Exception:
        with wave.open(fichier, 'rb') as w:
            return w.getnframes() / w.getframerate()


def main():
    if not os.path.exists(MODELE):
        print(json.dumps({'pret': False, 'erreur': 'modele absent : ' + MODELE}), flush=True)
        return 2
    os.makedirs(SORTIE, exist_ok=True)
    t0 = time.time()
    voix, confs = charger()
    if '--test' in sys.argv:
        texte = sys.argv[sys.argv.index('--test') + 1] if len(sys.argv) > sys.argv.index('--test') + 1 else 'Ho ho ho ! Bonsoir.'
        f = os.path.join(SORTIE, 'test.wav')
        d = dire(voix, confs['pierre'], texte, f)
        print(f'voix OK : {f} ({d:.2f} s, chargement {time.time() - t0:.1f} s)')
        return 0
    print(json.dumps({'pret': True, 'chargement': round(time.time() - t0, 2)}), flush=True)
    for ligne in sys.stdin:
        try:
            m = json.loads(ligne)
            ident = re.sub(r'[^a-zA-Z0-9_-]', '', str(m.get('id', '')))[:40]
            if not ident:
                continue
            t = time.time()
            conf = confs.get(str(m.get('locuteur', 'pierre')), confs['pierre'])
            d = dire(voix, conf, str(m.get('texte', ''))[:400], os.path.join(SORTIE, ident + '.wav'))
            print(json.dumps({'id': ident, 'ok': True, 'duree': round(d, 2), 'calcul': round(time.time() - t, 2)}), flush=True)
        except Exception as e:  # une phrase ratée ne doit jamais arrêter la voix
            print(json.dumps({'id': m.get('id') if isinstance(m, dict) else None, 'ok': False, 'erreur': str(e)[:200]}), flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
