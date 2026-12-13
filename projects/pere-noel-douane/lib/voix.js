// Voix du poste-frontière : pilote le programme Python voix_douane.py (Piper, synthèse locale, gratuite, sans Internet).
// Deux locuteurs : « jessica » (le lutin secrétaire, qui lit la raison) et « pierre » (le Père Noël).
// Il est lancé une seule fois ; chaque phrase devient voix_live/<id>.wav, servi à la page (qui le joue par Web Audio,
// donc LIVE Studio capte le son). Si Python ou la voix manquent : le live continue, en texte seul.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');

class Voix {
  constructor({ dossier, log = console.log, garder = 40 }) {
    this.dossier = dossier; this.log = log; this.garder = garder;
    this.script = path.join(dossier, 'voix_douane.py'); this.sortie = path.join(dossier, 'voix_live');
    this.proc = null; this.pret = false; this.attente = new Map(); this.seq = 0; this.essais = 0; this.abandon = false; this.tampon = '';
  }
  candidats() {
    const c = []; if (process.env.PYTHON) c.push([process.env.PYTHON, []]);
    if (process.platform === 'win32') c.push(['py', ['-3']], ['python', []]); else c.push(['python3', []], ['python', []]);
    return c;
  }
  demarrer(i = 0) {
    if (this.abandon) return;
    const c = this.candidats();
    if (i >= c.length) { this.abandon = true; this.log('[VOIX] ⚠ Python introuvable : le poste parlera en texte seulement (voir DEPANNAGE.md).'); return; }
    const [cmd, args] = c[i]; let parti = false;
    const p = spawn(cmd, [...args, '-u', this.script], { cwd: this.dossier, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.proc = p; this.tampon = '';
    p.on('error', () => { if (!parti) { parti = true; this.proc = null; this.demarrer(i + 1); } });
    p.stderr.on('data', d => { const s = String(d); if (/error|exception|traceback/i.test(s)) this.log('[VOIX] ' + s.trim().split('\n').pop().slice(0, 200)); });
    p.stdout.on('data', d => {
      this.tampon += d; let k;
      while ((k = this.tampon.indexOf('\n')) >= 0) { const l = this.tampon.slice(0, k).trim(); this.tampon = this.tampon.slice(k + 1); if (l) this.ligne(l, cmd); }
    });
    p.on('exit', code => {
      if (parti) return; parti = true; const etaitPret = this.pret; this.pret = false; this.proc = null;
      for (const [, a] of this.attente) a.fin({ ok: false }); this.attente.clear();
      if (this.abandon) return;
      if (!etaitPret && code === 9009) return this.demarrer(i + 1);           // Windows : « python » = raccourci vers le Store
      if (!etaitPret && code !== 2 && this.essais === 0 && i + 1 < c.length) return this.demarrer(i + 1);
      if (++this.essais <= 3 && etaitPret) { this.log('[VOIX] relance de la voix…'); return setTimeout(() => this.demarrer(i), 2000); }
      this.abandon = true;
      this.log(code === 2 ? '[VOIX] ⚠ fichier de voix absent (voix/fr_FR-upmc-medium.onnx) : relance « Installer et lancer le live.bat ». Texte seul en attendant.'
        : '[VOIX] ⚠ la voix ne démarre pas (pip install piper-tts ?) : le poste parlera en texte seulement (voir DEPANNAGE.md).');
    });
  }
  ligne(l, cmd) {
    let o; try { o = JSON.parse(l); } catch { return; }
    if (o.pret === true) { this.pret = true; this.log(`[VOIX] voix prête (lutin + Père Noël) (${cmd}, chargement ${o.chargement} s) ✔`); return; }
    if (o.pret === false) { this.abandon = true; return; }
    const a = o.id && this.attente.get(o.id); if (!a) return;
    this.attente.delete(o.id); a.fin(o.ok ? { ok: true, url: `/voix_live/${o.id}.wav`, duree: o.duree, calcul: o.calcul } : { ok: false });
  }
  // au démarrage, la voix met 1 à 3 s à charger : on l'attend (au plus ms) plutôt que d'envoyer le 1er visiteur sans voix
  attendrePret(ms = 8000) {
    if (this.pret || this.abandon || !this.proc) return Promise.resolve(this.pret);
    const fin = Date.now() + ms;
    return new Promise(ok => { const t = setInterval(() => { if (this.pret || this.abandon || !this.proc || Date.now() > fin) { clearInterval(t); ok(this.pret); } }, 100); });
  }
  // texte -> {ok, url, duree} ; ne lève jamais d'erreur (ok:false = afficher le texte sans voix)
  dire(texte, delaiMs = 6000, locuteur = 'pierre') {
    if (!this.proc || !this.pret || !texte) return Promise.resolve({ ok: false });
    const id = 'v' + Date.now().toString(36) + (++this.seq);
    return new Promise(res => {
      const t = setTimeout(() => { this.attente.delete(id); res({ ok: false, lent: true }); }, delaiMs);
      this.attente.set(id, { fin: r => { clearTimeout(t); res(r); } });
      try { this.proc.stdin.write(JSON.stringify({ id, texte: String(texte).slice(0, 400), locuteur }) + '\n'); } catch { clearTimeout(t); this.attente.delete(id); res({ ok: false }); }
      if (this.seq % 10 === 0) this.nettoyer();
    });
  }
  nettoyer() {
    try {
      const f = fs.readdirSync(this.sortie).filter(n => /^v[a-z0-9]+\.wav$/.test(n)).map(n => ({ n, t: fs.statSync(path.join(this.sortie, n)).mtimeMs })).sort((a, b) => b.t - a.t);
      for (const x of f.slice(this.garder)) fs.unlinkSync(path.join(this.sortie, x.n));
    } catch {}
  }
  arreter() { this.abandon = true; try { this.proc && this.proc.kill(); } catch {} }
}
module.exports = { Voix };
