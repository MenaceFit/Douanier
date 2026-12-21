// Sons du Slime Pixel : bruitages synthétisés (Web Audio, rien d'extérieur) + musique de fond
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
  // « squish » : bruit filtré passe-bande dont la fréquence glisse (son mouillé), éventuellement deux fois
  squish(t, f = 900, dur = 0.12, pic = 0.4, f2 = null) { this.bruit(t, dur, { f, f2: f2 || f * 2.2, q: 3.2, pic, a: 0.008 }); this.bruit(t, dur * 0.7, { type: 'lowpass', f: 500, pic: pic * 0.5, a: 0.01 }); }
  // « bloop » : petite bulle (sinus dont la hauteur remonte vite)
  bloop(t, f = 500, pic = 0.25, dur = 0.07) { this.osc('sine', f, t, dur, pic, f * 2.4, 0.003); }

  // ---------- bruitages (accordés sur la musique : gamme pentatonique de fa, comme la mélodie)
  note(i, base = 349.23) { const g = [0, 2, 4, 7, 9]; i = Math.max(0, Math.round(i)); return base * 2 ** (Math.floor(i / 5) + g[i % 5] / 12); }
  goutte(t, f, pic = 0.2, dur = 0.09) { this.osc('sine', f * 0.55, t, dur, pic, f, 0.003); this.osc('sine', f * 2, t + dur * 0.5, dur * 0.6, pic * 0.15); }   // « plip » : la hauteur monte jusqu'à la note
  pose() {   // le gros slime tombe : « glop » grave et mouillé, puis le rebond
    const t = this.t; this.osc('sine', 140, t, 0.3, 0.85, 42); this.squish(t, 340, 0.24, 0.6, 1200); this.bruit(t + 0.03, 0.12, { type: 'lowpass', f: 1100, pic: 0.32 });
    this.osc('sine', 87.3, t + 0.17, 0.2, 0.34, 131); this.squish(t + 0.19, 520, 0.12, 0.2, 900);
  }
  etire(p = 0, s = 0) {   // une division commence : la gelée s'étire, une note plus haut à chaque fois
    const t = this.t, f = this.note(s + 1, 174.6); this.squish(t, 460 + p * 600, 0.17, 0.36, 2000 + p * 1600); this.osc('triangle', f, t, 0.2, 0.13, f * 1.5, 0.02); this.osc('sine', f / 2, t, 0.16, 0.16);
  }
  tic(p = 0) { const t = this.t; this.goutte(t, this.note(3 + p * 11 + Math.random() * 3), 0.12, 0.05); }   // des séparations : petites gouttes de plus en plus aiguës
  boing(p = 0, s = 0) {   // fin d'une division : « pop » mouillé sur le temps, accordé
    const t = this.t, f = this.note(s + 3); this.goutte(t, f, 0.34, 0.1); this.osc('sine', 150 - p * 30, t, 0.14, 0.34, 70); this.squish(t, 700, 0.07, 0.3);
  }
  revele() {   // la photo apparaît : les slimes se ressoudent (souffle) et un accord scintille
    const t = this.t; this.squish(t, 300, 0.32, 0.36, 1800); this.osc('sine', 87.3, t, 0.5, 0.42, 82);
    [5, 7, 8, 10, 12].forEach((n, i) => { const f = this.note(n); this.osc('triangle', f, t + i * 0.045, 0.5, 0.16); this.osc('sine', f * 2, t + i * 0.045, 0.3, 0.05); });
    this.metal(2793.8, t + 0.24, 0.07, 1.1);
  }
  appui(i = 0) {   // la patte s'enfonce : « pouic » qui descend puis remonte
    const t = this.t; this.squish(t, 900, 0.13, 0.42, 420); this.osc('sine', 330 - i * 30, t, 0.12, 0.34, 150); this.osc('sine', 150, t + 0.15, 0.16, 0.24, 360 - i * 30); this.squish(t + 0.16, 420, 0.1, 0.2, 1500);
  }
  doigt() { const t = this.t; this.squish(t, 1000 + Math.random() * 500, 0.06, 0.16, 500); this.goutte(t + 0.03, this.note(4 + Math.floor(Math.random() * 6)), 0.09, 0.06); }   // un spectateur touche le slime
  feu() {   // méga slime, grande fusion : souffle qui monte + gong + fanfare courte
    const t = this.t; this.bruit(t, 0.6, { type: 'bandpass', f: 400, f2: 3200, q: 0.8, pic: 0.45, a: 0.25 });
    this.osc('sine', 98, t + 0.5, 0.9, 0.7, 60); this.metal(523.25, t + 0.5, 0.18, 1.4);
    [523.25, 698.46, 880, 1046.5].forEach((f, i) => this.osc('triangle', f, t + 0.55 + i * 0.09, 0.4, 0.2));
  }
  vote() { const t = this.t; this.osc('triangle', 698.5, t, 0.08, 0.14); this.osc('triangle', 1046.5, t + 0.07, 0.12, 0.14); }
  charge(quoi = 'eclat', B = 0.469) {   // début de la finale
    const t = this.t;
    if (quoi === 'tourbillon') { for (let i = 0; i < 9; i++) { const k = i / 9; this.bruit(t + B * 2 * (1 - (1 - k) ** 1.6), 0.13, { f: 400 + k * 900, f2: 900 + k * 2600, q: 3, pic: 0.14 + 0.16 * k, a: 0.05 }); } this.osc('triangle', 130.8, t, B * 1.9, 0.12, 523, B); }
    else if (quoi === 'coulee') { this.bruit(t, B * 1.7, { type: 'lowpass', f: 1400, f2: 260, pic: 0.3, a: 0.2 }); this.osc('sine', 349, t, B * 1.7, 0.2, 87, 0.05); for (let i = 0; i < 7; i++) this.goutte(t + B * 0.25 * i + Math.random() * 0.05, this.note(7 - i), 0.16, 0.12); }
    else if (quoi === 'bulles') { this.squish(t, 400, B * 0.45, 0.35, 1800); }
    else { this.bruit(t, B * 0.9, { f: 400, f2: 3600, q: 4, pic: 0.3, a: B * 0.8 }); this.osc('triangle', 174.6, t, B * 0.95, 0.15, 698, B * 0.7); }
  }
  bulle(k = 0) { const t = this.t; this.goutte(t, this.note(k * 14), 0.36, 0.07); this.bruit(t, 0.03, { type: 'highpass', f: 2500, pic: 0.16, a: 0.001 }); this.osc('sine', 120, t, 0.06, 0.2, 70); }   // une bulle éclate (pop-it), gamme montante
  boom(quoi = 'eclat') {
    const t = this.t;
    if (quoi === 'tourbillon') { this.osc('sine', 200, t, 0.34, 0.5, 900, 0.01); this.squish(t, 500, 0.2, 0.5, 2600); this.osc('sine', 90, t, 0.25, 0.6, 45); return; }   // la boule saute hors de l'écran
    if (quoi === 'bulles') { [10, 12, 15].forEach((n, i) => this.goutte(t + i * 0.05, this.note(n), 0.2, 0.12)); return; }
    if (quoi === 'coulee') { this.goutte(t, this.note(1), 0.3, 0.2); this.squish(t, 300, 0.2, 0.3, 700); return; }
    // éclaboussure : « splash » grave + gerbe de petites bulles
    this.osc('sine', 110, t, 0.45, 0.9, 40, 0.003); this.squish(t, 300, 0.45, 0.7, 2600); this.bruit(t, 0.6, { type: 'lowpass', f: 4000, f2: 300, pic: 0.45, a: 0.002 });
    for (let i = 0; i < 18; i++) this.goutte(t + 0.04 + Math.random() * 0.5, this.note(2 + Math.random() * 10), 0.09, 0.05 + Math.random() * 0.04);
  }
  notif() { const t = this.t; this.osc('sine', 1046.5, t, 0.12, 0.14); this.osc('sine', 1568, t + 0.08, 0.2, 0.14); }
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
const BRUITAGES = ['pose', 'etire', 'tic', 'boing', 'revele', 'appui', 'doigt', 'charge', 'bulle', 'boom', 'notif', 'feu', 'vote'];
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
