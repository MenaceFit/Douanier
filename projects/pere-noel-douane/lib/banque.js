// Voix ElevenLabs du Père Noël : banque de répliques enregistrées (voix_elevenlabs/repliques.json), découpées phrase par
// phrase par scripts/decouper_elevenlabs.js (voix_elevenlabs/index.json + voix_elevenlabs/phrases/<id>.mp3).
// Le VERDICT est tiré avant : la phrase est prise dans le bloc du thème de la raison ET du verdict (manger · REFOULÉ…),
// sinon dans « partout ». Sujet grave : bloc « grave » (toujours ADMIS). Jamais une phrase entendue récemment.
// Sans index (voix pas encore reçues) : dispo = 0, le serveur garde la voix locale (Piper).
const fs = require('fs'), path = require('path');
const { analyser, CHUTES } = require('./verdicts');

class Banque {
  constructor({ dossier, log = () => {}, rnd = Math.random, memoire = 40 }) {
    Object.assign(this, { dossier, log, rnd, memoire });
    this.recents = []; this.blocs = []; this.voix = {}; this.charger();
  }
  charger() {
    this.blocs = []; this.voix = {};
    let j, idx;
    try { j = JSON.parse(fs.readFileSync(path.join(this.dossier, 'repliques.json'), 'utf8')); } catch { return; }
    try { idx = JSON.parse(fs.readFileSync(path.join(this.dossier, 'index.json'), 'utf8')); } catch { return; }
    for (const [id, v] of Object.entries(idx.phrases || {})) {
      const f = path.join(this.dossier, v.fichier || '');
      if (v.fichier && /^phrases\/[\w-]+\.(mp3|wav|ogg)$/.test(v.fichier) && fs.existsSync(f) && +v.duree > 0.2) this.voix[id] = { url: '/voix_elevenlabs/' + v.fichier, duree: +v.duree };
    }
    this.blocs = (j.blocs || []).map((b) => ({ ...b, phrases: (b.phrases || []).filter((p) => this.voix[p.id]) })).filter((b) => b.phrases.length);
    if (this.dispo) this.log(`[VOIX] voix ElevenLabs du Père Noël : ${this.dispo} phrases dans ${this.blocs.length} blocs`);
  }
  get dispo() { return Object.keys(this.voix).length && this.blocs.reduce((n, b) => n + b.phrases.length, 0); }
  phrasesDe(theme, verdict = '-') { return this.blocs.filter((b) => b.theme === theme && b.verdict === verdict).flatMap((b) => b.phrases); }
  piocher(liste) {
    if (!liste.length) return null;
    const frais = liste.filter((p) => !this.recents.includes(p.id));
    const l = frais.length ? frais : [...liste].sort((a, b) => this.recents.indexOf(a.id) - this.recents.indexOf(b.id)).slice(0, 1);   // tout entendu : la plus ancienne
    const p = l[Math.floor(this.rnd() * l.length)];
    this.recents.push(p.id); if (this.recents.length > this.memoire) this.recents.shift();
    return p;
  }
  // réplique d'un visiteur : {replique, chute, sous_titre, id, voix:{url,duree}, theme} ou null (pas de phrase pour ce cas)
  choisir({ raison, verdict, grave = false, chef = false }) {
    if (!this.dispo) return null;
    const theme = grave ? 'grave' : analyser(raison).theme;
    const v = theme === 'grave' ? 'admis' : verdict;
    let liste = [];
    if (theme === 'grave') liste = this.phrasesDe('grave', 'admis');
    else {
      if (chef && this.rnd() < 0.12) liste = this.phrasesDe('cite_chef', v);
      if (!liste.length) liste = this.phrasesDe(theme, v);
      if (!liste.length || this.rnd() < 0.25) liste = [...liste, ...this.phrasesDe('partout', v)];
    }
    liste = liste.filter((p) => p.replique && CHUTES[v].includes(p.chute));
    const p = this.piocher(liste); if (!p) return null;
    return { id: p.id, replique: p.replique, chute: p.chute, sous_titre: p.sous_titre, voix: this.voix[p.id], theme, verdict: v };
  }
  // phrases sans verdict : attente (file vide), nuit_magique, lutin_chef
  annonce(theme) { const p = this.piocher(this.phrasesDe(theme, '-')); return p ? { id: p.id, texte: p.sous_titre, voix: this.voix[p.id] } : null; }
}

module.exports = { Banque };
