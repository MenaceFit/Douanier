// Sons du poste : bruitages synthétisés (Web Audio), sauf HUSS et ALLÔ DOUDOU (extraits fournis par l'utilisateur,
// public/assets/sons/ ; bruitage synthétisé si le fichier manque), voix Piper (WAV du serveur), musique.
// Mixage : voix d'abord ; bruitages 6 dB dessous ; musique en fond (≈ −24 dB), baissée de 10 dB sous les voix ;
// compresseur puis limiteur en sortie.
import { now, attendre } from './horloge.js';

const dB = (x) => 10 ** (x / 20);
export const EXTRAITS = { huss: '/assets/sons/huss.mp3', allo: '/assets/sons/allo_doudou.mp3' };

export class Sons {
  constructor({ signaler = () => {}, ctx = null } = {}) {
    this.signaler = signaler; this.horsLigne = !!ctx; this.tForce = null;
    const C = window.AudioContext || window.webkitAudioContext;
    this.ctx = ctx || new C({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.entree = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.sortie = c.createGain(); this.sortie.gain.value = 0.92;
    this.entree.connect(comp); comp.connect(lim); lim.connect(this.sortie); this.sortie.connect(c.destination);
    this.busVoix = c.createGain(); this.busVoix.gain.value = 1; this.busVoix.connect(this.entree);
    this.busSfx = c.createGain(); this.busSfx.gain.value = dB(-6); this.busSfx.connect(this.entree);
    this.duck = c.createGain(); this.duck.connect(this.entree);
    this.busMus = c.createGain(); this.busMus.gain.value = 0; this.busMus.connect(this.duck);
    this.voixActives = 0; this.cache = new Map();
    this.extraits = {}; this.extraitsPrets = this.prechargerExtraits();
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.bruitBuf = b;
    this.musique = { mode: null, source: null, audio: null, radio: null, coupee: false };
    this.debloquer = () => { if (c.state !== 'running' && !this.horsLigne) c.resume().catch(() => {}); };
    if (!this.horsLigne) ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, this.debloquer));
  }
  // extraits sonores fournis par l'utilisateur (mots-clés) : chargés une fois, joués tels quels sur le bus des bruitages
  prechargerExtraits() {
    return Promise.all(Object.entries(EXTRAITS).map(([nom, url]) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((b) => this.ctx.decodeAudioData(b)).then((b) => { this.extraits[nom] = b; }).catch(() => {})));
  }
  jouerExtrait(nom, gain = 1) {
    const b = this.extraits[nom]; if (!b) return false;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = gain;
    s.connect(g); g.connect(this.busSfx); s.start(this.t); return true;
  }
  get pret() { return this.horsLigne || this.ctx.state === 'running'; }
  get t() { return this.tForce ?? this.ctx.currentTime; }

  // ---------- briques
  env(g, t, a, d, pic = 1, fin = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pic, t + a); g.gain.exponentialRampToValueAtTime(fin, t + a + d); }
  osc(type, f, t, dur, pic, dest = this.busSfx, f2 = null, a = 0.005) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, a, dur, pic); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }
  bruit(t, dur, { type = 'bandpass', f = 2000, q = 1, pic = 0.5, a = 0.004, f2 = null, dest = this.busSfx } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bruitBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, a, dur, pic); s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
  }
  cloche(f, t, pic = 0.3, dur = 1.2) {   // cloche douce : fondamentale + partiels inharmoniques
    [[1, 1], [2.76, 0.32], [5.4, 0.12], [8.93, 0.05]].forEach(([k, a]) => { if (f * k < this.ctx.sampleRate * 0.45) this.osc('sine', f * k, t, dur / (k ** 0.5), pic * a, this.busSfx, null, 0.003); });   // pas de partiel au-dessus de ce que la carte son sait jouer
  }

  // ---------- bruitages du live
  pop() { const t = this.t; this.osc('sine', 520, t, 0.09, 0.5, this.busSfx, 1250); this.osc('triangle', 1040, t + 0.01, 0.05, 0.15); }
  papier() { const t = this.t + 0.03; for (let i = 0; i < 3; i++) this.bruit(t + i * 0.045, 0.06, { f: 3800 + i * 500, q: 0.8, pic: 0.18 }); }
  tic() { this.osc('sine', 2100, this.t, 0.02, 0.12); }
  moteur(dur = 1) {
    const c = this.ctx, t = this.t, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(62, t); o.frequency.linearRampToValueAtTime(96, t + dur * 0.6); o.frequency.linearRampToValueAtTime(58, t + dur);
    lfo.frequency.value = 22; lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency);
    fl.type = 'lowpass'; fl.frequency.value = 420; fl.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.12); g.gain.setValueAtTime(0.32, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
    o.connect(fl); fl.connect(g); g.connect(this.busSfx); o.start(t); lfo.start(t); o.stop(t + dur + 0.3); lfo.stop(t + dur + 0.3);
    for (let i = 0; i < dur / 0.09; i++) this.bruit(t + i * 0.09 + Math.random() * 0.02, 0.05, { type: 'lowpass', f: 1500, q: 0.7, pic: 0.12 * (1 - i * 0.09 / dur) + 0.03 });   // neige qui crisse
  }
  tchac() {
    const t = this.t;
    this.osc('sine', 92, t, 0.14, 0.95, this.busSfx, 58, 0.002);
    this.bruit(t, 0.12, { type: 'lowpass', f: 2200, q: 0.6, pic: 0.7, a: 0.001, f2: 400 });
    this.bruit(t, 0.03, { type: 'highpass', f: 4000, q: 0.5, pic: 0.25, a: 0.0005 });
  }
  clochesAdmis() { const t = this.t; [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.cloche(f, t + i * 0.075, 0.26, 1.0)); }
  grincement() {
    const c = this.ctx, t = this.t, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(170, t); o.frequency.linearRampToValueAtTime(260, t + 0.42);
    lfo.type = 'square'; lfo.frequency.value = 38; lg.gain.value = 30; lfo.connect(lg); lg.connect(o.frequency);
    fl.type = 'bandpass'; fl.frequency.value = 1300; fl.Q.value = 4;
    this.env(g, t, 0.03, 0.42, 0.16); o.connect(fl); fl.connect(g); g.connect(this.busSfx); o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5);
  }
  vroum() {
    const t = this.t; this.osc('sawtooth', 70, t, 0.75, 0.22, this.busSfx, 170, 0.04);
    this.bruit(t, 0.7, { type: 'lowpass', f: 300, f2: 1600, q: 1, pic: 0.16, a: 0.05 });
    for (let i = 0; i < 26; i++) this.bruit(t + 0.05 + Math.random() * 0.9, 0.012, { type: 'highpass', f: 3000 + Math.random() * 4000, q: 0.5, pic: 0.08 + Math.random() * 0.1, a: 0.001 });   // confettis
  }
  buzzer() {
    const t = this.t; [659.3, 523.3, 440].forEach((f, i) => this.cloche(f, t + i * 0.12, 0.24, 0.7));   // cloches mineures qui descendent
    const o = this.osc('square', 110, t + 0.36, 0.3, 0.1, this.busSfx, 98, 0.01); void o;
  }
  clonk() { const t = this.t + 0.02; this.osc('sine', 230, t, 0.11, 0.6, this.busSfx, 120, 0.002); this.bruit(t, 0.06, { f: 850, q: 3, pic: 0.35, a: 0.001 }); }
  etincelle() { const t = this.t; for (let i = 0; i < 8; i++) this.osc('sine', 2200 + Math.random() * 3000, t + i * 0.035, 0.18, 0.08); }
  dingDore() { const t = this.t; this.cloche(1760, t, 0.32, 1.8); this.cloche(2637, t + 0.06, 0.18, 1.6); }
  fanfare() {
    const t = this.t, notes = [[523.3, 0, 0.12], [659.3, 0.13, 0.12], [784, 0.26, 0.12], [1046.5, 0.4, 0.55]];
    for (const [f, d, l] of notes) for (const k of [1, 1.5]) {
      const c = this.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = f * (k === 1 ? 1 : 0.5) * (k === 1.5 ? 1.5 : 1); fl.type = 'lowpass'; fl.frequency.value = 2200;
      this.env(g, t + d, 0.02, l, 0.11); o.connect(fl); fl.connect(g); g.connect(this.busSfx); o.start(t + d); o.stop(t + d + l + 0.1);
    }
  }
  avalanche() {
    const t = this.t; this.bruit(t, 3.2, { type: 'lowpass', f: 110, q: 0.8, pic: 0.9, a: 0.5 });
    this.bruit(t + 0.2, 1.6, { type: 'bandpass', f: 300, f2: 3200, q: 1.2, pic: 0.3, a: 0.3 });
    this.osc('sine', 45, t, 2.6, 0.5, this.busSfx, 32, 0.4);
  }
  sifflet() { const t = this.t; this.osc('sine', 1900, t, 0.25, 0.12, this.busSfx, 2400); }
  // HUSS HUSS HUSS ! : souffle qui monte, puis trois frappes (grosse caisse + « sss » soufflé) toutes les 0,28 s, la dernière plus forte
  huss() {
    if (this.jouerExtrait('huss', dB(4))) return;   // le bus des bruitages est à −6 dB : l'extrait ressort à −2 dB sous la voix
    const t = this.t; this.bruit(t, 0.26, { type: 'highpass', f: 900, f2: 5200, q: 0.7, pic: 0.18, a: 0.2 });
    [0.28, 0.56, 0.84].forEach((d, i) => {
      const k = i === 2 ? 1.25 : 1;
      this.osc('sine', 150, t + d, 0.22, 0.75 * k, this.busSfx, 42, 0.002);                       // frappe grave
      this.bruit(t + d, 0.05, { type: 'bandpass', f: 700, q: 1.4, pic: 0.35 * k, a: 0.002 });         // « h »
      this.bruit(t + d + 0.03, 0.24, { type: 'bandpass', f: 6200, q: 1.1, pic: 0.32 * k, a: 0.02 });   // « sss »
    });
    this.cloche(880, t + 0.86, 0.12, 0.6);
  }
  // ALLÔ DOUDOU ? : deux sonneries de téléphone (trille), puis un « boing » et des étincelles douces
  gel() {   // craquement de glace (bruit filtré en petites salves) puis scintillement qui descend
    const t = this.t;
    for (let i = 0; i < 9; i++) this.bruit(t + i * 0.035 + (i * 7 % 5) * 0.004, 0.03, { type: 'highpass', f: 3000 + (i * 1373 % 3000), pic: 0.22 - i * 0.015 });
    for (let i = 0; i < 7; i++) this.osc('sine', 2600 - i * 210, t + 0.3 + i * 0.06, 0.25, 0.05);
    this.osc('triangle', 180, t + 0.05, 0.25, 0.25, this.busSfx, 90, 0.004);
  }
  allo() {
    if (this.jouerExtrait('allo', dB(4))) return;
    const t = this.t;
    for (const d of [0, 0.55]) for (let i = 0; i < 8; i++) this.osc('square', i % 2 ? 1320 : 1660, t + d + i * 0.045, 0.04, 0.045, this.busSfx, null, 0.003);
    this.osc('sine', 330, t + 1.15, 0.35, 0.35, this.busSfx, 660, 0.005);
    for (let i = 0; i < 6; i++) this.osc('sine', 2000 + i * 330, t + 1.3 + i * 0.05, 0.2, 0.06);
  }

  // ---------- voix (WAV de Piper servis par le serveur)
  charger(url) {
    if (!url) return Promise.resolve(null);
    if (!this.cache.has(url)) {
      const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((b) => this.ctx.decodeAudioData(b)).catch(() => null);
      this.cache.set(url, p); if (this.cache.size > 30) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(url);
  }
  // joue une voix déjà chargée ; la musique baisse de 10 dB pendant la voix ; renvoie la promesse de fin
  jouerVoix(buf) {
    if (!buf || !this.pret) return Promise.resolve();
    const c = this.ctx, s = c.createBufferSource(), t = this.t, g = this.duck.gain; s.buffer = buf; s.connect(this.busVoix); s.start(t);
    this.duckFin = Math.max(t, this.duckFin || 0) > t + buf.duration ? this.duckFin : t + buf.duration;
    g.cancelScheduledValues(t); g.setTargetAtTime(dB(-10), t, 0.05); g.setTargetAtTime(1, this.duckFin + 0.15, 0.25);
    return new Promise((ok) => { s.onended = ok; });
  }

  // ---------- musique : morceau original du poste, ou fichiers du dossier « musique » de l'utilisateur
  regler(radio) {
    const m = this.musique, ancien = m.radio; m.radio = radio;
    const vol = radio && radio.actif && !m.coupee ? 0.3 * Math.max(0, Math.min(100, radio.volume ?? 35)) / 35 : 0;
    this.busMus.gain.setTargetAtTime(vol, this.t, 0.3);
    const mode = radio && radio.pistes && radio.pistes.length ? 'dossier' : 'originale';
    const listeChangee = !ancien || JSON.stringify(ancien.pistes || []) !== JSON.stringify(radio.pistes || []);
    if (mode !== m.mode || listeChangee) { this.arreterMusique(); m.mode = mode; if (mode === 'originale') return this.jouerOriginale(); if (!this.horsLigne) this.jouerDossier(true); }
    return Promise.resolve();
  }
  basculerMusique() { this.musique.coupee = !this.musique.coupee; return this.regler(this.musique.radio || { actif: true, volume: 35, pistes: [] }); }
  arreterMusique() {
    const m = this.musique;
    try { m.source && m.source.stop(); } catch {}
    if (m.audio) { m.audio.pause(); m.audio.src = ''; }
    m.source = null; m.audio = null; clearTimeout(m.minuterie);
  }
  async jouerOriginale() {
    const c = this.ctx, ogg = !!new Audio().canPlayType('audio/ogg; codecs=vorbis'), t0 = this.t;
    try {
      const info = await fetch('/assets/audio/musique_village.json').then((r) => r.json()).catch(() => ({}));
      const buf = await fetch(`/assets/audio/musique_village.${ogg ? 'ogg' : 'mp3'}`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
      if (this.musique.mode !== 'originale') return;
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      // Chrome/Edge retirent déjà le délai de l'encodeur mp3 (mesuré : décalage 0) ; un décodeur qui le garde
      // rend un fichier plus long que la boucle : on saute alors ce délai (1105 échantillons au plus).
      const duree = info.boucle_s || buf.duration, surplus = Math.max(0, buf.duration - duree);
      const debut = ogg ? 0 : Math.min(1105 / buf.sampleRate, surplus);
      s.loopStart = debut; s.loopEnd = Math.min(buf.duration, debut + duree);
      const t1 = this.horsLigne ? t0 : c.currentTime, fondu = c.createGain();   // entrée en douceur (2,5 s), pas d'attaque sèche
      fondu.gain.setValueAtTime(0, t1); fondu.gain.linearRampToValueAtTime(1, t1 + 2.5);
      s.connect(fondu); fondu.connect(this.busMus); s.start(t1, debut); this.musique.source = s;
    } catch (e) { this.signaler({ etat: 'erreur', f: 'musique_village' }); }
  }
  jouerDossier(premier = false) {
    const m = this.musique, p = (m.radio && m.radio.pistes) || []; if (!p.length) return;
    m.ordre = m.ordre && m.ordre.length ? m.ordre : p.map((_, i) => i).sort(() => Math.random() - 0.5);
    const piste = p[m.ordre.shift() % p.length], a = new Audio(); a.crossOrigin = 'anonymous'; a.preload = 'auto';
    a.src = '/musique/' + encodeURIComponent(piste.f);
    const src = this.ctx.createMediaElementSource(a); src.connect(this.busMus);
    m.audio = a; m.echecs = m.echecs || 0;
    a.onended = () => { if (m.audio === a) this.jouerDossier(); };
    a.onerror = () => {
      if (m.audio !== a) return; this.signaler({ etat: 'erreur', f: piste.f }); m.echecs++;
      if (m.echecs >= p.length) { m.echecs = 0; this.signaler({ etat: 'panne' }); m.minuterie = setTimeout(() => this.jouerDossier(), 60000); } else this.jouerDossier();
    };
    a.onplaying = () => { m.echecs = 0; if (m.radio && m.radio.titres) { this.signaler({ etat: 'titre', titre: piste.t }); this.surTitre && this.surTitre(piste.t); } };
    a.play().catch(() => { if (premier) this.signaler({ etat: 'bloque' }); });
  }
}

// ---------- mode vidéo : les sons sont notés (avec l'heure du live) puis rejoués hors ligne, calés à l'image près
const BRUITAGES = ['pop', 'papier', 'tic', 'moteur', 'tchac', 'clochesAdmis', 'grincement', 'vroum', 'buzzer', 'clonk', 'etincelle', 'dingDore', 'fanfare', 'avalanche', 'sifflet', 'huss', 'allo', 'gel'];
export class JournalSons {
  constructor() { this.journal = []; this.pret = true; this.musique = {}; this.cache = new Map(); this.dec = new OfflineAudioContext(1, 1, 22050); this.debloquer = () => {}; }
  noter(nom, ...args) { this.journal.push({ t: now() / 1000, nom, args }); }
  charger(url) {
    if (!url) return Promise.resolve(null);
    if (!this.cache.has(url)) this.cache.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => this.dec.decodeAudioData(b)).then((b) => { b.__url = url; return b; }).catch(() => null));
    return this.cache.get(url);
  }
  jouerVoix(buf) { if (!buf) return Promise.resolve(); this.noter('voix', buf.__url); return attendre(buf.duration * 1000); }
  regler(radio) { this.noter('regler', radio); return Promise.resolve(); }
  basculerMusique() { this.noter('basculer'); return Promise.resolve(); }
}
for (const n of BRUITAGES) JournalSons.prototype[n] = function (...a) { this.noter(n, ...a); };

export async function rendreJournal(journal, duree, sr = 48000) {
  const off = new OfflineAudioContext(2, Math.ceil(duree * sr), sr), s = new Sons({ ctx: off });
  await s.extraitsPrets;
  for (const ev of journal) {
    if (ev.t > duree) continue;
    if (ev.nom === 'voix') { const b = await s.charger(ev.args[0]); s.tForce = ev.t; s.jouerVoix(b); continue; }
    s.tForce = ev.t;
    if (ev.nom === 'regler') await s.regler(ev.args[0]);
    else if (ev.nom === 'basculer') await s.basculerMusique();
    else if (typeof s[ev.nom] === 'function') s[ev.nom](...ev.args);
  }
  return off.startRendering();
}
