// Page du live Kunai Pixel : reçoit les tours du serveur (WebSocket), joue la découpe 3D, met à jour l'interface.
import { now, attendre, anime, avancer, VIDEO } from './horloge.js';
import { Scene } from './scene.js';
import { Sons, JournalSons, rendreJournal } from './sons.js';
import * as P from './portrait.js';

const $ = (s) => document.querySelector(s);
const etat = window.__etat = { pret: false, tours: 0, erreurs: [], gpu: '', phase: 'chargement', courant: null };
const KF = window.KunaiFile;
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
let ws = null, reglages = { vitesse: 1, paliers: KF.PALIERS_DEFAUT }, enCours = null, enAttente = false, pause = false;

// ---------- écran : la scène fait 1080 × 1920, mise à l'échelle de la fenêtre (source LIVE Studio)
function ajuster() {
  const s = Math.min(innerWidth / 1080, innerHeight / 1920), sc = $('#scene');
  sc.style.transform = `translate(${(innerWidth - 1080 * s) / 2}px, ${(innerHeight - 1920 * s) / 2}px) scale(${s})`;
}
addEventListener('resize', ajuster); ajuster();
const envoyer = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
addEventListener('error', (e) => { etat.erreurs.push(String(e.message)); envoyer({ type: 'erreur', texte: e.message }); });
addEventListener('unhandledrejection', (e) => { etat.erreurs.push(String(e.reason)); envoyer({ type: 'erreur', texte: String(e.reason) }); });

// ---------- sons
const sons = VIDEO ? new JournalSons() : new Sons({ signaler: (t) => envoyer({ type: 'erreur', texte: t }) });
if (!VIDEO) { setTimeout(() => { if (!sons.pret) $('#info-son').hidden = false; }, 1500); setTimeout(() => { $('#info-son').hidden = true; }, 15000); }
addEventListener('pointerdown', () => { $('#info-son').hidden = true; });

// ---------- scène
const scene = new Scene($('#c3d'));
etat.gpu = scene.gpu;
let dernierTic = 0;
scene.on('surPose', () => sons.pose());
scene.on('surCompte', (n, _p, total) => {
  $('#compte').textContent = fmt(n); $('#unite').textContent = n > 1 ? 'PIXELS' : 'PIXEL';
  $('#barre-plein').style.width = (total > 1 ? Math.min(100, (Math.log(n) / Math.log(total)) * 100) : 100) + '%';
});
scene.on('surCoupe', (s, nEt) => { sons.shing(s / nEt); pulse($('#compteur'), 1.08); });
scene.on('surTic', (e, p) => { const t = now(); if (t - dernierTic > 28) { dernierTic = t; sons.tic(p); } });
scene.on('surFinPasse', (s, nEt) => { sons.tchac(s / nEt); pulse($('#compteur'), 1.14); });
scene.on('surRevele', () => {
  const m = enCours; if (!m) return;
  sons.revele();
  const t = $('#titre'); t.className = 'revele'; titre(m.name);
  anime(t, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], 420, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  $('#compteur').classList.add('fini'); pulse($('#compteur'), 1.2);
});
scene.on('surPlonge', () => sons.plonge());
scene.on('surExplosion', () => { sons.boom(); anime($('#flash'), [{ opacity: 0.85 }, { opacity: 0 }], 360, { easing: 'ease-out' }); });

function pulse(el, k) { anime(el, [{ transform: `scale(${k})` }, { transform: 'scale(1)' }], 160, { easing: 'ease-out' }); }
function titre(txt) {
  const el = $('#titre-texte'); el.textContent = txt;
  const n = [...txt].length; $('#titre').style.fontSize = Math.min(104, Math.floor(1700 / Math.max(1, n))) + 'px';
}

// ---------- interface
function majPaliers(p) {
  const c = p.cadeaux || [];
  const set = (k, t, pieces) => { const el = document.querySelector(`.palier[data-p="${k}"]`); if (!el) return; el.hidden = !t; if (t) el.querySelector('b').textContent = `${t}×${t}`; if (pieces !== undefined) el.querySelector('i').textContent = pieces; };
  set('commentaire', p.commentaire); set('abonnement', p.abonnement > p.commentaire ? p.abonnement : 0);
  set('c0', c[0] && c[0].taille, c[0] && c[0].pieces); set('c1', c[1] && c[1].taille, c[1] && c[1].pieces);
  $('#ban-1 b').textContent = `${p.commentaire}×${p.commentaire}`;
  $('#ban-2').hidden = !(p.abonnement > p.commentaire); $('#ban-2 b').textContent = `${p.abonnement}×${p.abonnement}`;
}
function cleTaille(t) {
  const p = reglages.paliers || KF.PALIERS_DEFAUT, c = p.cadeaux || [];
  if (c[1] && t >= c[1].taille) return 'c1'; if (c[0] && t >= c[0].taille) return 'c0'; if (t >= p.abonnement && p.abonnement > p.commentaire) return 'abonnement'; return 'commentaire';
}
const vignettes = new Map();
async function avatarDe(u) {
  const cle = u.id || u.name; if (vignettes.has(cle)) return vignettes.get(cle);
  const v = P.source(u).then((s) => P.vignette(s, 128)); vignettes.set(cle, v); if (vignettes.size > 400) vignettes.delete(vignettes.keys().next().value); return v;
}
async function majFile({ prochains = [], total = 0 } = {}) {
  const liste = $('#file-liste'), cles = prochains.map((u) => u.id).join('|');
  $('#file-total b').textContent = '×' + fmt(total);
  if (liste.dataset.cles === cles) return; liste.dataset.cles = cles;
  liste.innerHTML = '';
  for (const u of prochains.slice(0, 5)) {
    const d = document.createElement('div'); d.className = 'qp' + (u.taille > (reglages.paliers.commentaire || 64) ? ' gros' : '');
    d.innerHTML = '<div class="av"><span class="t"></span></div><div class="n"></div>';
    d.querySelector('.t').textContent = `${u.taille}×${u.taille}`; d.querySelector('.n').textContent = u.name;
    liste.appendChild(d);
    avatarDe(u).then((url) => { d.querySelector('.av').style.backgroundImage = `url(${url})`; });
  }
  const nouveau = liste.firstChild; if (nouveau) anime(nouveau, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 220, { easing: 'ease-out' });
}
let dernierNotif = -1e9;
function notif(m) {   // au plus une toutes les 1,8 s : pas de rafale à l'écran
  const t = now(); if (t - dernierNotif < 1800) return; dernierNotif = t;
  const n = document.createElement('div'); n.className = 'notif';
  n.innerHTML = '<div class="av"></div><span></span>'; n.querySelector('span').textContent = m.texte;
  avatarDe({ id: m.name, name: m.name, avatar: m.avatar }).then((u) => { n.querySelector('.av').style.backgroundImage = `url(${u})`; });
  const box = $('#notifs'); box.appendChild(n); while (box.children.length > 1) box.firstChild.remove();
  sons.notif();
  anime(n, [{ transform: 'translateY(-30px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  attendre(2600).then(() => anime(n, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-16px)' }], 300).finished.then(() => n.remove()));
}

// ---------- un tour
const fileTours = [];
async function jouer(m) {
  if (enCours) { if (enCours.id !== m.id && !fileTours.some((x) => x.id === m.id)) fileTours.push(m); return; }
  enCours = m; etat.courant = m; etat.phase = 'tour'; enAttente = false; $('#attente').hidden = true;
  try {
    const src = await P.source(m), N = m.taille;
    scene.preparer(P.pixels(src, N), N);
    document.querySelectorAll('.palier').forEach((e) => e.classList.toggle('actif', e.dataset.p === cleTaille(N)));
    const t = $('#titre'); t.className = 'inconnu'; titre('?'); t.style.fontSize = '120px';
    $('#taille').textContent = `${N} × ${N}`; $('#compteur').classList.remove('fini'); $('#compte').textContent = '1'; $('#unite').textContent = 'PIXEL'; $('#barre-plein').style.width = '0%';
    anime(t, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
    await scene.tour({ taille: N, etapes: KF.etapes(N), vitesse: reglages.vitesse || 1, theme: m.theme || 0 });
    etat.tours++;
  } catch (e) { etat.erreurs.push(String(e && e.stack || e)); envoyer({ type: 'erreur', texte: 'tour : ' + e }); }
  envoyer({ type: 'fini', id: m.id });
  enCours = null; etat.courant = null; etat.phase = 'entre-deux';
  const suite = fileTours.shift(); if (suite) jouer(suite);
}
function attente() {
  if (enCours) return; enAttente = true; etat.phase = 'attente'; $('#attente').hidden = false;
  titre(''); $('#taille').textContent = ''; $('#compte').textContent = '0'; $('#unite').textContent = 'PIXEL'; $('#barre-plein').style.width = '0%';
}

// ---------- messages du serveur
function traiter(m) {
  if (m.type === 'etat') {
    reglages = { vitesse: m.vitesse || 1, paliers: m.paliers || KF.PALIERS_DEFAUT }; majPaliers(reglages.paliers);
    if (m.musique) sons.regler(m.musique);
    pause = !!m.pause; $('#pause').hidden = !pause;
    if (m.file) majFile(m.file);
    if (m.courant) jouer(m.courant);
  } else if (m.type === 'file') majFile(m);
  else if (m.type === 'tour') jouer(m);
  else if (m.type === 'attente') attente();
  else if (m.type === 'notif') notif(m);
  else if (m.type === 'pause') { pause = m.pause; $('#pause').hidden = !pause; }
  else if (m.type === 'musique_bascule') sons.basculerMusique();
}
function connecter() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/' + location.search);
  ws.onopen = () => { envoyer({ type: 'ecran', l: Math.round(innerWidth * devicePixelRatio), h: Math.round(innerHeight * devicePixelRatio) }); envoyer({ type: 'pret' }); etat.pret = true; };
  ws.onmessage = (e) => { try { traiter(JSON.parse(e.data)); } catch (er) { etat.erreurs.push(String(er)); } };
  ws.onclose = () => { etat.pret = VIDEO; setTimeout(connecter, 1500); };
}

// régie au clavier (écran de contrôle) : N tour suivant, P pause, M musique
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'n') envoyer({ type: 'regie', action: 'suivant' }); else if (k === 'p') envoyer({ type: 'regie', action: 'pause' }); else if (k === 'm') envoyer({ type: 'regie', action: 'musique' });
});

// ---------- boucle d'images
function image(t) { if (enAttente && !enCours) scene.attente(t); scene.image(t); }
if (VIDEO) {
  window.__pas = async (dt) => { await avancer(dt); image(now()); };
  window.__rendreSon = async (duree) => {
    const b = await rendreJournal(sons.journal, duree), L = b.getChannelData(0), R = b.getChannelData(1), n = L.length;
    const buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
    v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    const u8 = new Uint8Array(buf); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  };
} else {
  const boucle = () => { image(now()); requestAnimationFrame(boucle); }; requestAnimationFrame(boucle);
}
document.fonts.ready.then(() => { connecter(); });
