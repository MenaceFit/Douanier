// Sons du Kunai Pixel : bruitages synthétisés (Web Audio, rien d'extérieur) + musique de fond
// (boucle originale public/assets/audio/musique.*, ou les MP3 du dossier musique/ s'il y en a).
// Mixage : bruitages devant, musique ≈ −20 dB ; compresseur puis limiteur en sortie.
import { now } from './horloge.js';

const dB = (x) => 10 ** (x / 20);

export class Sons {
  constructor({ ctx = null, signaler = () => {} } = {}) {
    this.signaler = signaler; this.horsLigne = !!ctx; this.tForce = null;
    const C = window.AudioContext || window.webkitAudioContext;
    const c = this.ctx = ctx || new C({ latencyHint: 'interactive' });
    this.entree = c.createGain();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.003; comp.release.value = 0.18;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06;
    this.sortie = c.createGain(); this.sortie.gain.value = 0.9;
    this.entree.connect(comp); comp.connect(lim); lim.connect(this.sortie); this.sortie.connect(c.destination);
    this.busSfx = c.createGain(); this.busSfx.gain.value = dB(-3); this.busSfx.connect(this.entree);
    this.busMus = c.createGain(); this.busMus.gain.value = 0; this.busMus.connect(this.entree);
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.bruitBuf = b;
    this.musique = { actif: false, mode: null, source: null, audio: null };
    this.debloquer = () => { if (c.state !== 'running' && !this.horsLigne) c.resume().catch(() => {}); };
    if (!this.horsLigne) ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, this.debloquer));
  }
  get pret() { return this.horsLigne || this.ctx.state === 'running'; }
  get t() { return this.tForce ?? this.ctx.currentTime; }

  env(g, t, a, d, pic = 1) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pic, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  osc(type, f, t, dur, pic, f2 = null, a = 0.004, dest = this.busSfx) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, a, dur, pic); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + dur + 0.05);
  }
  bruit(t, dur, { type = 'bandpass', f = 2000, q = 1, pic = 0.5, a = 0.004, f2 = null } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bruitBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, a, dur, pic); s.connect(fl); fl.connect(g); g.connect(this.busSfx); s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
  }
  metal(f, t, pic = 0.2, dur = 0.5) { [[1, 1], [2.41, 0.5], [3.93, 0.3], [5.62, 0.16]].forEach(([k, a]) => { if (f * k < this.ctx.sampleRate * 0.45) this.osc('sine', f * k, t, dur / k ** 0.4, pic * a, null, 0.002); }); }

  // ---------- bruitages
  pose() { const t = this.t; this.osc('sine', 150, t, 0.16, 0.6, 60); this.bruit(t, 0.05, { type: 'lowpass', f: 900, pic: 0.35 }); }       // la tuile tombe
  shing(p = 0) {   // le kunai part : souffle + lame qui chante, plus aigu au fil des coupes
    const t = this.t; this.bruit(t, 0.18, { f: 2500 + p * 2500, f2: 7000, q: 1.4, pic: 0.42, a: 0.02 });
    this.metal(1700 + p * 900, t + 0.01, 0.12, 0.35);
  }
  tic(p = 0) { const t = this.t; this.osc('square', 900 + p * 1400, t, 0.018, 0.07); this.bruit(t, 0.02, { f: 5200, q: 3, pic: 0.12 }); }   // une colonne tranchée
  tchac(p = 0) {   // fin d'une passe : coup sec dans le bois
    const t = this.t; this.osc('sine', 210 - p * 60, t, 0.09, 0.55, 70); this.bruit(t, 0.06, { type: 'lowpass', f: 2600, pic: 0.5 }); this.bruit(t, 0.03, { f: 6000, q: 2, pic: 0.25 });
  }
  revele() {   // la photo apparaît : arpège brillant
    const t = this.t; [880, 1108.7, 1318.5, 1760].forEach((f, i) => { this.osc('triangle', f, t + i * 0.06, 0.35, 0.18); this.osc('sine', f * 2, t + i * 0.06, 0.2, 0.05); });
    this.metal(2637, t + 0.25, 0.08, 0.9);
  }
  sel() {   // la salière : trois secousses de grains (bruit aigu filtré, très court)
    const t = this.t; for (let i = 0; i < 3; i++) this.bruit(t + i * 0.11, 0.07, { type: 'highpass', f: 6500, q: 0.7, pic: 0.16, a: 0.006 });
  }
  feu() {   // coup de feu : souffle qui monte + gong + fanfare courte
    const t = this.t; this.bruit(t, 0.6, { type: 'bandpass', f: 400, f2: 3200, q: 0.8, pic: 0.45, a: 0.25 });
    this.osc('sine', 98, t + 0.5, 0.9, 0.7, 60); this.metal(523.25, t + 0.5, 0.18, 1.4);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.osc('triangle', f, t + 0.55 + i * 0.09, 0.4, 0.2));
  }
  pop() { const t = this.t; this.osc('sine', 700 + Math.random() * 500, t, 0.07, 0.07, 1400); }   // un tap reçu (bulle)
  vote() { const t = this.t; this.osc('square', 660, t, 0.05, 0.05); this.osc('square', 990, t + 0.05, 0.07, 0.05); }
  plonge() { const t = this.t; this.bruit(t, 0.2, { f: 900, f2: 4500, q: 1.2, pic: 0.35, a: 0.12 }); }
  boom() {   // explosion : grave + souffle + éclats
    const t = this.t; this.osc('sine', 120, t, 0.5, 0.95, 38, 0.003); this.osc('triangle', 70, t, 0.35, 0.4, 40);
    this.bruit(t, 0.7, { type: 'lowpass', f: 5000, f2: 300, pic: 0.7, a: 0.002 });
    for (let i = 0; i < 14; i++) this.bruit(t + 0.02 + Math.random() * 0.35, 0.03, { f: 3000 + Math.random() * 5000, q: 4, pic: 0.12 });
  }
  notif() { const t = this.t; this.osc('sine', 1046.5, t, 0.12, 0.2); this.osc('sine', 1568, t + 0.08, 0.22, 0.2); }

  // ---------- musique
  async regler({ actif = true, volume = 60, pistes = [] } = {}) {
    const m = this.musique; m.actif = actif; m.pistes = pistes; m.volume = volume;
    const v = actif ? dB(-34 + 20 * Math.max(0, Math.min(100, volume)) / 100) : 0;
    this.busMus.gain.setTargetAtTime(v, this.t, 0.2);
    const mode = !actif ? null : pistes.length ? 'dossier' : 'originale';
    if (mode === m.mode) return; this.arreterMusique(); m.mode = mode;
    if (mode === 'originale') await this.jouerOriginale(); else if (mode === 'dossier') this.jouerDossier();
  }
  suivante() { const m = this.musique; if (m.mode !== 'dossier') return; if (m.audio) { m.audio.onended = null; m.audio.pause(); m.audio.src = ''; } this.jouerDossier(); }
  basculerMusique() { const m = this.musique; return this.regler({ actif: !m.actif, volume: m.volume ?? 60, pistes: m.pistes || [] }); }
  arreterMusique() { const m = this.musique; if (m.source) try { m.source.stop(); } catch {} if (m.audio) { m.audio.pause(); m.audio.src = ''; } m.source = null; m.audio = null; m.mode = null; }
  async jouerOriginale() {
    const c = this.ctx, ogg = !!new Audio().canPlayType('audio/ogg; codecs=vorbis'), t0 = this.t;
    try {
      const info = await fetch('/assets/audio/musique.json').then((r) => r.json()).catch(() => ({}));
      const buf = await fetch(`/assets/audio/musique.${ogg ? 'ogg' : 'mp3'}`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
      if (this.musique.mode !== 'originale') return;
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      const duree = info.boucle_s || buf.duration, surplus = Math.max(0, buf.duration - duree), debut = ogg ? 0 : Math.min(1105 / buf.sampleRate, surplus);
      s.loopStart = debut; s.loopEnd = Math.min(buf.duration, debut + duree);
      const t1 = this.horsLigne ? t0 : c.currentTime, f = c.createGain(); f.gain.setValueAtTime(0, t1); f.gain.linearRampToValueAtTime(1, t1 + 1.5);
      s.connect(f); f.connect(this.busMus); s.start(t1, debut); this.musique.source = s;
    } catch { this.signaler('musique originale introuvable'); }
  }
  jouerDossier() {
    const m = this.musique, p = m.pistes || []; if (!p.length) return;
    m.ordre = m.ordre && m.ordre.length ? m.ordre : p.map((_, i) => i).sort(() => Math.random() - 0.5);
    const piste = p[m.ordre.shift() % p.length], a = new Audio(); a.crossOrigin = 'anonymous'; a.src = '/musique/' + encodeURIComponent(piste.f || piste);
    this.ctx.createMediaElementSource(a).connect(this.busMus); m.audio = a;
    a.onended = () => { if (m.audio === a) this.jouerDossier(); };
    a.onerror = () => { if (m.audio === a) { this.signaler('piste illisible : ' + (piste.f || piste)); setTimeout(() => this.jouerDossier(), 3000); } };
    a.play().catch(() => {});
  }
}

// ---------- mode vidéo : les sons sont notés puis rejoués hors ligne, calés à l'image près
const BRUITAGES = ['pose', 'shing', 'tic', 'tchac', 'revele', 'plonge', 'boom', 'notif', 'sel', 'feu', 'pop', 'vote'];
export class JournalSons {
  constructor() { this.journal = []; this.pret = true; this.debloquer = () => {}; }
  noter(nom, ...args) { this.journal.push({ t: now() / 1000, nom, args }); }
  regler(o) { this.noter('regler', o); return Promise.resolve(); }
  suivante() { this.noter('suivante'); }
  basculerMusique() { this.noter('basculer'); return Promise.resolve(); }
}
for (const n of BRUITAGES) JournalSons.prototype[n] = function (...a) { this.noter(n, ...a); };

export async function rendreJournal(journal, duree, sr = 48000) {
  const off = new OfflineAudioContext(2, Math.ceil(duree * sr), sr), s = new Sons({ ctx: off });
  for (const ev of journal) {
    if (ev.t > duree) continue;
    s.tForce = ev.t;
    if (ev.nom === 'regler') await s.regler(ev.args[0]);
    else if (ev.nom === 'basculer') await s.basculerMusique();
    else if (typeof s[ev.nom] === 'function') s[ev.nom](...ev.args);
  }
  return off.startRendering();
}
