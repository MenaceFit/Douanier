// Sons du Sabre Pixel : bruitages synthétisés (Web Audio, rien d'extérieur) + musique de fond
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
    this.busMus = c.createGain(); this.busMus.gain.value = 0; this.busDuck = c.createGain(); this.busMus.connect(this.busDuck); this.busDuck.connect(this.entree);
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.bruitBuf = b;
    this.musique = { actif: false, mode: null, source: null, audio: null };
    this.debloquer = () => { if (c.state !== 'running' && !this.horsLigne) c.resume().catch(() => {}); };
    if (!this.horsLigne) ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, this.debloquer));
  }
  get pret() { return this.horsLigne || this.ctx.state === 'running'; }
  get t() { return this.tForce ?? this.ctx.currentTime; }

  env(g, t, a, d, pic = 1) { g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pic, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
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
  // ---------- bruitages accordés sur la musique (gamme japonaise : ré, mi bémol, sol, la, si bémol)
  note(i, base = 293.66) { const g = [0, 1, 5, 7, 8]; i = Math.max(0, Math.round(i)); return base * 2 ** (Math.floor(i / 5) + g[i % 5] / 12); }
  bois(t, f = 900, pic = 0.3, dur = 0.05) { this.osc('sine', f, t, dur, pic, f * 0.72, 0.001); this.osc('triangle', f * 2.7, t, dur * 0.5, pic * 0.35, null, 0.001); this.bruit(t, 0.012, { type: 'highpass', f: 3000, pic: pic * 0.5, a: 0.001 }); }   // cube de bois
  taiko(t, f = 95, pic = 0.8, dur = 0.38) { this.osc('sine', f * 1.7, t, dur, pic, f * 0.62, 0.002); this.bruit(t, 0.05, { type: 'lowpass', f: 900, pic: pic * 0.5, a: 0.001 }); }   // tambour
  souffle(t, dur = 0.16, pic = 0.35, f = 700, f2 = 4200) { this.bruit(t, dur, { f, f2, q: 1.6, pic, a: dur * 0.45 }); }   // la lame fend l'air
  tinte(t, f = 2600, pic = 0.12, dur = 0.7) { [[1, 1], [1.483, 0.7], [2.17, 0.45], [2.93, 0.25]].forEach(([k, a]) => { if (f * k < this.ctx.sampleRate * 0.45) this.osc('sine', f * k, t, dur / k ** 0.5, pic * a, f * k * 0.997, 0.001); }); }   // acier qui chante
  pose() { const t = this.t; this.taiko(t, 78, 0.95, 0.45); this.bruit(t, 0.09, { type: 'lowpass', f: 1600, pic: 0.45, a: 0.001 }); this.bois(t + 0.004, 240, 0.4, 0.12); this.bois(t + 0.19, 300, 0.16, 0.07); }   // le bloc tombe sur le billot
  degaine() { const t = this.t; this.bruit(t + 0.12, 0.24, { type: 'highpass', f: 2400, f2: 7500, pic: 0.2, a: 0.16 }); this.tinte(t + 0.36, 2350, 0.13, 0.9); this.souffle(t + 0.3, 0.14, 0.2); }
  coupe(p = 0, s = 0, axe = 0, lignes = 1) {   // la lame passe : souffle, morsure nette, puis les morceaux se séparent
    const t = this.t, fin = Math.min(1, lignes / 12), f = this.note(s * 1.5 + axe * 2 + 3); this.souffle(t, 0.13 - 0.05 * p, 0.6, 900 + p * 500, 5200);
    this.bruit(t + 0.02, 0.05 + 0.05 * (1 - p), { f: 2300 + p * 2200, q: 0.8, pic: 0.8, a: 0.002 }); this.osc('sine', 190, t + 0.028, 0.11, 0.42 * (1 - 0.5 * p), 85, 0.002); this.bruit(t + 0.03, 0.06, { type: 'lowpass', f: 700, pic: 0.6 * (1 - 0.5 * p), a: 0.002 });
    this.osc('triangle', f, t + 0.03, 0.16, 0.24, null, 0.002); this.tinte(t + 0.02, 2900 + 260 * s + axe * 200, 0.05, 0.3); if (fin > 0.2) for (let i = 0; i < 3 + Math.round(fin * 4); i++) this.bois(t + 0.04 + i * 0.013, 900 + p * 1300 + Math.random() * 300, 0.09, 0.025);
  }
  tic(p = 0) { const t = this.t; this.bois(t, this.note(4 + p * 9) * 2, 0.13, 0.03); }   // des cubes se détachent, de plus en plus aigus
  passe(p = 0, s = 0) { const t = this.t; this.taiko(t, 92 - p * 14, 0.5, 0.26); this.bois(t, this.note(s + 4), 0.26, 0.07); }   // fin d'une étape, sur le temps
  revele() {   // la photo apparaît : gong doux + accord de cordes pincées
    const t = this.t; this.taiko(t, 70, 0.7, 0.6); this.souffle(t, 0.35, 0.2, 500, 3500);
    [0, 3, 5, 7, 8, 10].forEach((n, i) => { const f = this.note(n); this.osc('triangle', f, t + i * 0.045, 0.7, 0.16, null, 0.002); this.osc('sine', f * 2, t + i * 0.045, 0.35, 0.06, null, 0.002); }); this.tinte(t + 0.27, 2349, 0.07, 1.3);
  }
  or(B = 0.469) { const t = this.t; for (let i = 0; i < 22; i++) { const k = i / 21; this.bois(t + k * B * 0.92, this.note(3 + k * 12) * 1.0, 0.13, 0.03); } this.souffle(t, B, 0.14, 900, 6000); }   // les cubes se retournent en cascade
  doigt() { const t = this.t; this.souffle(t, 0.06, 0.045, 2500, 7000); this.bois(t + 0.02, this.note(6 + Math.floor(Math.random() * 6)), 0.1, 0.04); }   // un spectateur entaille le bloc
  feu() {   // méga bloc, grande fusion, sabre qui évolue : souffle qui monte + gong + fanfare courte
    const t = this.t; this.bruit(t, 0.6, { type: 'bandpass', f: 400, f2: 3200, q: 0.8, pic: 0.45, a: 0.25 });
    this.osc('sine', 98, t + 0.5, 0.9, 0.7, 60); this.metal(587.33, t + 0.5, 0.18, 1.4);
    [587.33, 783.99, 880, 1174.66].forEach((f, i) => this.osc('triangle', f, t + 0.55 + i * 0.09, 0.4, 0.2));
  }
  vote() { const t = this.t; this.osc('triangle', 587.3, t, 0.08, 0.14); this.osc('triangle', 880, t + 0.07, 0.12, 0.14); }
  charge(quoi = 'iai', B = 0.469) {   // début de la finale
    const t = this.t;
    if (quoi === 'tempete') { for (let i = 0; i < 16; i++) { const k = i / 16, q = B * 3.4 * (1 - (1 - k) ** 1.7); this.souffle(t + q, 0.13, 0.12 + 0.16 * Math.sin(k * 3.14), 500 + k * 900, 2600 + k * 2600); } this.osc('sawtooth', 73.4, t, B * 3, 0.05, 293.7, B); }
    else if (quoi === 'impact') { this.bruit(t, B * 0.7, { f: 500, f2: 4500, q: 3, pic: 0.24, a: B * 0.6 }); this.tinte(t + B * 0.1, 1960, 0.08, 0.6); }
    else if (quoi === 'forme') { for (let i = 0; i < 40; i++) { const k = i / 40; this.bois(t + k * B * 2.5, this.note(2 + k * 13 + (i % 3)), 0.05 + 0.07 * k, 0.03); } this.souffle(t, B * 2.4, 0.2, 300, 3800); }
    else if (quoi === 'iai') this.osc('sine', 55, t, B * 2.4, 0.2, 52, 0.3);
  }
  bascule() { const t = this.t; this.souffle(t, 0.2, 0.42, 600, 6500); this.tinte(t + 0.05, 2700, 0.08, 0.7); this.bruit(t + 0.06, 0.32, { type: 'lowpass', f: 1500, f2: 180, pic: 0.28, a: 0.02 }); }   // l'écran est tranché, le tour suivant arrive
  forme() { const t = this.t; this.taiko(t, 64, 0.85, 0.6); [0, 3, 5, 8, 10, 13].forEach((n, i) => { const f = this.note(n + 2); this.osc('triangle', f, t + i * 0.05, 0.9, 0.17, null, 0.002); this.osc('sine', f * 2, t + i * 0.05, 0.5, 0.07, null, 0.002); }); this.tinte(t + 0.3, 3136, 0.08, 1.4); }   // la forme est complète
  baisse(d = 1) { const g = this.busDuck.gain, t = this.t; g.setTargetAtTime(0.32, t, 0.04); g.setTargetAtTime(1, t + d, 0.25); }   // la musique s'efface un instant pour laisser parler l'impact
  trait(i = 0) { const t = this.t; this.souffle(t, 0.09, 0.38, 1200, 7000); this.tinte(t + 0.03, 2500 + i * 330, 0.09, 0.5); this.bruit(t + 0.02, 0.03, { type: 'highpass', f: 4200, pic: 0.25, a: 0.001 }); }   // coup d'éclair
  clic() { const t = this.t; this.bois(t, 1500, 0.5, 0.05); this.bois(t + 0.012, 420, 0.5, 0.09); this.tinte(t, 3300, 0.1, 0.9); this.bruit(t + 0.03, 0.4, { type: 'lowpass', f: 700, f2: 160, pic: 0.35, a: 0.02 }); }   // la garde touche le fourreau, le bloc s'ouvre
  tranche(i = 0, n = 8) { const t = this.t; this.souffle(t, 0.1, 0.34, 900, 5600); this.taiko(t + 0.02, 100 + i * 6, 0.42, 0.18); this.osc('triangle', this.note(i + 3), t + 0.03, 0.16, 0.17, null, 0.002); for (let k = 0; k < 6; k++) this.bois(t + 0.08 + k * 0.018, 800 + Math.random() * 900, 0.09, 0.03); }
  boom(quoi = 'iai') {
    const t = this.t; if (quoi === 'tranches') { this.taiko(t, 72, 0.6, 0.5); this.tinte(t, 2349, 0.08, 1); return; }
    if (quoi === 'tempete') { this.taiko(t, 66, 0.7, 0.6); for (let i = 0; i < 26; i++) this.bois(t + i * 0.045, this.note(Math.random() * 12), 0.07, 0.03); return; }
    this.baisse(0.8); this.osc('sine', 74, t + 0.02, 1.1, 0.42, 33, 0.01);   // grave du ralenti
    this.taiko(t, quoi === 'impact' ? 58 : 66, 1, 0.75); this.bruit(t, 0.7, { type: 'lowpass', f: 5200, f2: 260, pic: 0.5, a: 0.002 }); if (quoi === 'impact') this.tinte(t, 1470, 0.14, 1.4);
    for (let i = 0; i < 34; i++) this.bois(t + 0.05 + Math.random() ** 1.4 * 0.95, 700 + Math.random() * 1900, 0.10 * (1 - i / 60), 0.03);   // pluie de cubes
  }
  notif() { const t = this.t; this.osc('sine', 1174.7, t, 0.12, 0.14); this.osc('sine', 1760, t + 0.08, 0.2, 0.14); }
  // millisecondes jusqu'au prochain temps de la musique du jeu (0 si elle ne joue pas : rien à attendre)
  avantTemps() { const m = this.musique, B = 60 / 128; if (m.mode !== 'originale' || !m.debut || !this.pret) return 0; const d = (this.ctx.currentTime - m.debut) % B; return d < 0.03 ? 0 : (B - d) * 1000; }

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
      s.connect(f); f.connect(this.busMus); s.start(t1, debut); this.musique.source = s; this.musique.debut = t1;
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
const BRUITAGES = ['pose', 'degaine', 'coupe', 'tic', 'passe', 'revele', 'or', 'doigt', 'charge', 'trait', 'clic', 'tranche', 'boom', 'notif', 'feu', 'vote', 'bascule', 'forme'];
export class JournalSons {
  constructor() { this.journal = []; this.pret = true; this.debloquer = () => {}; }
  noter(nom, ...args) { this.journal.push({ t: now() / 1000, nom, args }); }
  regler(o) { if (o.actif && !this.debut) this.debut = now(); this.noter('regler', o); return Promise.resolve(); }
  avantTemps() { const B = 60000 / 128, d = (now() - (this.debut || 0)) % B; return d < 5 ? 0 : B - d; }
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
