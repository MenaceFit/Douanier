// Page du live Sabre Pixel : reçoit les tours du serveur (WebSocket), joue la découpe 3D, met à jour l'interface.
import { now, attendre, anime, avancer, tic, VIDEO } from './horloge.js';
import { Scene, THEMES, TEMPS, ACIERS } from './scene.js';
import { Sons, JournalSons, rendreJournal } from './sons.js';
import * as P from './portrait.js';
import { FORMES } from './formes.js';
import { PROFILS, ECHELLE, depart, logiciel, numero } from './profils.js';

const $ = (s) => document.querySelector(s);
const etat = window.__etat = { pret: false, tours: 0, erreurs: [], gpu: '', phase: 'chargement', courant: null };
etat.photos = P.stats;
const KF = window.SabreFile;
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
const scene = window.__scene = new Scene($('#c3d'));
etat.gpu = scene.gpu;
let dernierTic = 0, mochi = null, sonB = 0.469;
// réactions de la mascotte (si elle est affichée)
const M = (f) => { if (mochi && mochi.visible) f(mochi); };
scene.on('surPose', () => sons.pose());
scene.on('surDegaine', () => { sons.degaine(); M((d) => d.regarder(1)); });
scene.on('surCompte', (n, total) => {
  $('#compte').textContent = fmt(n); $('#unite').textContent = n > 1 ? 'CUBES' : 'CUBE';
  $('#barre-plein').style.width = (total > 1 ? Math.min(100, (Math.log(n) / Math.log(total)) * 100) : 100) + '%';
});
scene.on('surCoupe', (s, nEt, axe, lignes) => { sons.coupe(s / nEt, s, axe, lignes); if (axe) pulse($('#compteur'), 1.08); });
scene.on('surTic', (p) => { const t = now(); if (t - dernierTic > 34) { dernierTic = t; sons.tic(p); } });
scene.on('surFinPasse', (s, nEt) => { sons.passe(s / nEt, s); pulse($('#compteur'), 1.14); });
scene.on('surRevele', () => {
  const m = enCours; if (!m) return;
  sons.revele(); M((d) => d.joie()); envoyer({ type: 'revele', id: m.id });   // fin des devinettes pour ce tour
  const t = $('#titre'); t.className = 'revele'; titre(m.name); lettres(); anime($('#trait'), [{ clipPath: 'polygon(0 58%, 0 58%, 0 60%, 0 62%, 0 100%)' }, { clipPath: 'polygon(0 58%, 100% 0, 96% 46%, 100% 60%, 3% 100%)' }], 180, { easing: 'ease-out' });
  anime(t, [{ transform: 'scale(.5) rotate(-4deg)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], 420, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  $('#compteur').classList.add('fini'); pulse($('#compteur'), 1.2);
});
scene.on('surBascule', () => { if (etat.tours) sons.bascule(); });
scene.on('surForme', () => { sons.forme(); M((d) => d.joie()); });
scene.on('surOr', () => sons.or(sonB));
scene.on('surCharge', (quoi) => { sons.charge(quoi, sonB); M((d) => d.surprise()); });
scene.on('surTrait', (i) => sons.trait(i));
scene.on('surTranche', (i, n) => sons.tranche(i, n));
scene.on('surClic', () => sons.clic());
scene.on('surExplosion', (quoi) => { sons.boom(quoi); if (quoi !== 'tranches' && quoi !== 'tempete') anime($('#flash'), [{ opacity: 0.22 }, { opacity: 0 }], 300, { easing: 'ease-out' }); });

function pulse(el, k) { anime(el, [{ transform: `scale(${k})` }, { transform: 'scale(1)' }], 160, { easing: 'ease-out' }); }
const INCONNU = 'DEVINE QUI ?';   // invite à deviner dans les commentaires
function lettres() {   // révélation : les lettres du pseudo sautent l'une après l'autre
  const el = $('#titre-texte'), txt = el.textContent, ch = [...txt]; if (ch.length > 28) return;
  el.textContent = ''; ch.forEach((c, i) => { const s = document.createElement('span'); s.className = 'l'; s.textContent = c; el.appendChild(s);
    anime(s, [{ transform: 'translateY(40px) scale(.3)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 380, { easing: 'ease-out', delay: i * 34, fill: 'backwards' }); });
}
const nomSabre = (n) => 'SABRE ' + ({ JADE: 'DE JADE', RUBIS: 'DE RUBIS', GLACE: 'DE GLACE', OR: 'D\'OR', 'AMÉTHYSTE': 'D\'AMÉTHYSTE' }[n] || n);
// un texte ne dépasse jamais de l'écran : la taille baisse jusqu'à ce qu'il tienne (large = place disponible)
function tenir(e, dedans, taille, large) { e.style.fontSize = taille + 'px'; const l = dedans.offsetWidth; if (l > large) e.style.fontSize = Math.floor(taille * large / l) + 'px'; }
function titre(txt) {
  const el = $('#titre-texte'); el.textContent = txt;
  tenir($('#titre'), el, txt === INCONNU ? 88 : 100, 940);
}

// ---------- panneau : la règle du jeu
function majPaliers(p) {
  const avAbo = p.abonnement > p.commentaire;
  $('#ban-2').innerHTML = avAbo ? 'ABONNEMENT <em>=</em> <b></b>' : 'TU PEUX REPASSER&nbsp;!'; if (avAbo) $('#ban-2 b').textContent = `${p.abonnement}×${p.abonnement}`;
  // prix des cadeaux à l'écran seulement si afficher_cadeaux=oui (par défaut non)
  $('#ban-cad').hidden = !reglages.afficherCadeaux; if (reglages.afficherCadeaux) $('#ban-cad').textContent = (p.cadeaux || []).map((x) => `🪙${x.pieces} = ${x.taille}×${x.taille}`).join('  ');
  // cadre en bas à gauche : webcam du créateur, ou Mochi (chien 3D animé) ; une source Caméra posée par-dessus le recouvre
  const cadre = !!(reglages.webcam || reglages.mascotte);
  $('#scene').classList.toggle('webcam', cadre); $('#webcam').hidden = !cadre; $('#webcam').classList.toggle('mascotte', !!reglages.mascotte);
  mochi = window.__mochi = scene.activerMascotte(!!reglages.mascotte); scene.cadreMochi = [38, 1518, 304, 338];
}
// deux comptes à rebours qui alternent (des raisons de rester, sans rien demander) : GRANDE FUSION et évolution du sabre
let fusionN = null, sabre = null, ligneVue = 0;
let objectif = null; function majObjectif(x) { objectif = x || null; ligneBas(); }
function majFusion(n, sb) { if (n !== undefined) fusionN = n; if (sb) sabre = sb; ligneBas(); }
function ligneBas() {
  const e = $('#fusion'), l = []; if (fusionN !== null && fusionN !== undefined) l.push(['✨ GRANDE FUSION', fusionN]); if (sabre && sabre.prochain) l.push(['⚔️ ' + nomSabre(sabre.prochain), sabre.dans]);
  if (objectif) l.push(['🎯 OBJECTIF ' + fmt(objectif.but), fmt(objectif.abonnes), true]);
  e.hidden = !l.length; if (!l.length) return; const proche = l.findIndex((x) => !x[2] && x[1] <= 1), [t, n, ob] = l[proche >= 0 && ligneVue % 2 === 0 ? proche : ligneVue % l.length], cle = t + n; if (e.dataset.cle === cle) return; e.dataset.cle = cle;
  if (ob) { e.textContent = t + ' · '; const b = document.createElement('b'); b.textContent = n; e.appendChild(b); return; }
  e.textContent = n <= 1 ? t + ' : ' : t + ' DANS '; const b = document.createElement('b'); b.textContent = n <= 1 ? 'JUSTE APRÈS' : n; e.appendChild(b); if (n <= 3) pulse(e, 1.1);
}
(async () => { for (;;) { await attendre(5000); ligneVue++; ligneBas(); } })();
const vignettes = new Map();
async function avatarDe(u) {
  const cle = u.id || u.name; if (vignettes.has(cle)) return vignettes.get(cle);
  const v = P.source(u).then((s) => P.vignette(s, 200)); vignettes.set(cle, v); if (vignettes.size > 400) vignettes.delete(vignettes.keys().next().value); return v;
}
let totalAvant = 0;
async function majFile({ prochains = [], total = 0 } = {}) {
  const liste = $('#file-liste'), noms = $('#file-noms'), cles = prochains.map((u) => u.id + u.taille).join('|');
  $('#file-total').textContent = total > 5 ? `${fmt(total)} EN ATTENTE` : 'PROCHAINS';
  // quelqu'un rejoint la file : « +1 » qui s'envole au-dessus du compteur (un seul à la fois, pas de rafale)
  if (total > totalAvant && totalAvant > 0 && !document.querySelector('.plus-un')) {
    const p = document.createElement('div'); p.className = 'plus-un'; p.textContent = '+' + (total - totalAvant); $('#file').appendChild(p);
    anime(p, [{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(-26px) scale(1.1)', opacity: 1, offset: 0.3 }, { transform: 'translateY(-70px) scale(1)', opacity: 0 }], 900, { easing: 'ease-out' }).finished.then(() => p.remove());
    pulse($('#file-total'), 1.25); M((d) => d.coucou());
  }
  totalAvant = total;
  if (liste.dataset.cles === cles) return;
  const avant = (liste.dataset.cles || '').split('|')[0]; liste.dataset.cles = cles;
  liste.innerHTML = ''; noms.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const u = prochains[i], d = document.createElement('div'), n = document.createElement('span');
    if (!u) { d.className = 'qp vide'; d.innerHTML = '<div class="ph"></div>'; liste.appendChild(d); noms.appendChild(n); continue; }
    d.className = 'qp' + (u.taille > ((reglages.paliers && reglages.paliers.commentaire) || 64) ? ' gros' : '');
    d.innerHTML = '<div class="ph"></div>'; if (d.classList.contains('gros')) { const s = document.createElement('span'); s.className = 't'; s.textContent = 'GÉANT'; d.appendChild(s); } n.textContent = u.name;
    liste.appendChild(d); noms.appendChild(n);
    avatarDe(u).then((url) => { d.querySelector('.ph').style.backgroundImage = `url(${url})`; });
  }
  if (avant !== cles.split('|')[0]) [...liste.children].forEach((d, i) => anime(d, [{ transform: 'translateX(200px)', opacity: i === 4 ? 0 : 1 }, { transform: 'none', opacity: 1 }], 260, { easing: 'cubic-bezier(.2,.8,.2,1)' }));
}
let dernierNotif = -1e9;
function notif(m) {   // au plus une toutes les 1,8 s : pas de rafale à l'écran (sauf « a deviné ! », prioritaire)
  const t = now(); if (!m.prio && t - dernierNotif < 1800) return; dernierNotif = t;
  const n = document.createElement('div'); n.className = 'notif';
  n.innerHTML = '<div class="av"></div><span></span>'; n.querySelector('span').textContent = m.texte;
  avatarDe({ id: m.name, name: m.name, avatar: m.avatar }).then((u) => { n.querySelector('.av').style.backgroundImage = `url(${u})`; });
  const box = $('#notifs'); box.appendChild(n); while (box.children.length > 1) box.firstChild.remove();
  sons.notif();
  anime(n, [{ transform: 'translateY(-30px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  attendre(2600).then(() => anime(n, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-16px)' }], 300).finished.then(() => n.remove()));
}
// ---------- panneau du jeu : pages qui tournent (menu ↔ top détectives), le vote passe devant tout
let topListe = [], voteEnCours = false, pageArd = 'menu';
function montrerPage(nom) {
  if (pageArd === nom) return; pageArd = nom;
  for (const id of ['menu', 'top', 'mat', 'vote']) $('#ard-' + id).hidden = id !== nom;
  anime($('#ard-' + nom), [{ transform: 'scaleY(.6)', opacity: 0.25 }, { transform: 'none', opacity: 1 }], 240, { easing: 'cubic-bezier(.2,.8,.2,1)' });
}
(async () => { for (;;) { await attendre(9000); if (!voteEnCours) { montrerPage('mat'); await attendre(7000); } if (!voteEnCours && topListe.length) { montrerPage('top'); await attendre(6000); } if (!voteEnCours) montrerPage('menu'); } })();
function majTop(liste) {
  topListe = liste || []; const box = $('#top-liste'); box.innerHTML = '';
  topListe.forEach((u, i) => {
    const r = document.createElement('div'); r.className = 'r';
    r.innerHTML = '<span class="m"></span><div class="av"></div><span class="nm"></span><span class="sc"></span>';
    r.querySelector('.m').textContent = ['🥇', '🥈', '🥉'][i]; r.querySelector('.nm').textContent = u.name; r.querySelector('.sc').textContent = '🎯 ' + u.n;
    avatarDe({ id: u.name, name: u.name, avatar: u.avatar }).then((url) => { r.querySelector('.av').style.backgroundImage = `url(${url})`; });
    box.appendChild(r);
  });
}
const DECORS = THEMES.map((x) => x.nom);
let finVote = 0;
function majVote(m, fin) {
  const box = $('#vote-choix');
  const ch = m.choix || [0, 1, 2]; if (box.dataset.choix !== ch.join()) { box.dataset.choix = ch.join(); box.innerHTML = ''; ch.forEach((a, i) => {
    const c = document.createElement('div'); c.className = 'ch';
    c.innerHTML = `<div class="im" style="background-image:url(/assets/fonds/decor_${a}.jpg)"><b>${i + 1}</b></div><div class="nm">${DECORS[a]}</div><div class="nb">0</div><div class="bar"><i></i></div>`;
    box.appendChild(c);
  }); }
  const tot = m.compte.reduce((a, b) => a + b, 0), max = Math.max(...m.compte);
  [...box.children].forEach((c, i) => {
    const n = m.compte[i], el = c.querySelector('.nb');
    if (el.textContent !== String(n)) { el.textContent = n; pulse(el, 1.3); }
    c.querySelector('.bar i').style.width = (tot ? (n / tot) * 100 : 0) + '%';
    c.classList.toggle('tete', max > 0 && n === max);
  });
  if (fin) { voteEnCours = false; const g = m.gagnant; $('#vote-aide').textContent = g === null || g === undefined ? 'personne n\'a voté' : `prochain décor : ${DECORS[ch[g]]} !`;
    attendre(3500).then(() => { if (!voteEnCours) montrerPage('menu'); }); return; }
  voteEnCours = true; finVote = now() + (m.resteMs || 0); montrerPage('vote');
}
(async () => { for (;;) { await attendre(500); if (voteEnCours) { const r = Math.max(0, Math.ceil((finVote - now()) / 1000)); $('#vote-aide').textContent = `écris 1, 2 ou 3 dans le chat · ${r} s`; } } })();
// jauge des taps
let jaugeVue = null;
function majJauge(j) {
  if (!j) return; jaugeVue = j;
  const plein = j.feu || j.likes >= j.seuil;
  $('#jauge-plein').style.width = (plein ? 100 : Math.min(100, (j.likes / Math.max(1, j.seuil)) * 100)) + '%';
  $('#jauge').classList.toggle('plein', !!j.feu);
  $('#jauge-txt').textContent = j.feu ? `💥 MÉGA BLOC AU PROCHAIN !` : `❤️ MÉGA BLOC · ${fmt(j.likes)} / ${fmt(j.seuil)}`;
  if (j.taps > 0) { bulles(j.taps); scene.tapoter(Math.ceil(j.taps / 8)); sonDoigt(); }
}
let tDoigtSon = 0; const sonDoigt = () => { if (now() - tDoigtSon > 240) { tDoigtSon = now(); sons.doigt(); } };
const EMOJIS = ['❤️', '🌸', '⭐', '✨', '🔥', '💛'];
function bulles(n) {   // chaque paquet de taps fait monter quelques cœurs à droite du panneau (pas plus de 24 à l'écran)
  const box = $('#bulles'), k = Math.min(5, Math.ceil(n / 6));
  for (let i = 0; i < k && box.children.length < 24; i++) {
    const b = document.createElement('i'); b.textContent = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    const x = 880 + Math.random() * 150, dx = (Math.random() - 0.5) * 140, h = 380 + Math.random() * 260, r = (Math.random() - 0.5) * 60;
    b.style.left = x + 'px'; b.style.top = '1500px'; box.appendChild(b);
    anime(b, [{ transform: 'translate(0,0) scale(.3)', opacity: 0 }, { transform: `translate(${dx * 0.3}px,-60px) scale(1.15)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${dx}px,-${h}px) rotate(${r}deg) scale(.9)`, opacity: 0 }], 1500 + Math.random() * 700, { easing: 'cubic-bezier(.2,.6,.4,1)', delay: i * 90 }).finished.then(() => b.remove());
  }
}
async function coupDeFeu(m) {
  const f = $('#feu'); if (!f.hidden) return;   // déjà affiché : pas de doublon
  f.querySelector('.gros').textContent = m.gros || '💥 MÉGA BLOC ! 💥'; f.querySelector('.petit').textContent = m.petit || 'grâce à vous tous : le prochain est géant'; f.hidden = false; $('#scene').classList.add('annonce'); tenir(f.querySelector('.gros'), f.querySelector('.gros'), 82, 960);
  sons.feu(); scene.secousse = 0.5; M((d) => d.joie()); anime($('#flash'), [{ opacity: 0.22 }, { opacity: 0 }], 500, { easing: 'ease-out' });
  bulles(30);
  await anime(f, [{ transform: 'scale(.3) rotate(-6deg)', opacity: 0 }, { transform: 'scale(1.12) rotate(2deg)', opacity: 1, offset: 0.55 }, { transform: 'scale(1)', opacity: 1 }], 520, { easing: 'ease-out' }).finished;
  await attendre(m.gros ? 1300 : 1500);
  await anime(f, [{ opacity: 1 }, { opacity: 0, transform: 'scale(1.3)' }], 320).finished; f.hidden = true; $('#scene').classList.remove('annonce');
}

// ---------- un tour
const ICO = { laque: '🏮', savon: '🧼', jade: '💚', metal: '🪙', glace: '🧊', neon: '💡', lave: '🌋', chocolat: '🍫' };
const fileTours = [];
// forme sculptée par la finale « métamorphose » : l'initiale du pseudo une fois sur deux, sinon un symbole
function formeDe(m, fusion) { const l = ([...String(m.name || '')].find((c) => /[\p{L}\p{N}]/u.test(c)) || '').toLocaleUpperCase('fr'), k = Math.floor((m.n || 0) / 5); return { lettre: l, forme: fusion ? 'coeur' : k % 2 === 0 && l ? 'initiale' : FORMES[1 + (k >> 1) % (FORMES.length - 1)] }; }
async function jouer(m) {
  if (enCours) { if (enCours.id !== m.id && !fileTours.some((x) => x.id === m.id)) fileTours.push(m); return; }
  enCours = m; etat.courant = m; etat.phase = 'tour'; enAttente = false; $('#attente').hidden = true; M((d) => { d.dormir(false); d.regarder(1); });
  try {
    const N = Math.min(m.taille, scene.maxCubes), fusion = m.pourquoi === 'fusion';
    const src = fusion ? P.mosaique(await Promise.all(m.gens.map((g) => P.source(g))), m.cases) : P.carre(await P.source(m), 512);
    scene.preparer(src, P.pixels(src, N), N, KF.grilles(N));
    const t = $('#titre'); t.className = 'inconnu'; titre(fusion ? 'GRANDE FUSION' : INCONNU);
    const b = []; if (m.matiere && !fusion) b.push(['mat', `${ICO[m.matiere] || ''} ${m.matiere === 'metal' ? 'MÉTAL' : m.matiere === 'neon' ? 'NÉON' : m.matiere.toUpperCase()}`]);
    if (m.feu) b.push(['mega', '💥 MÉGA BLOC']); const ct = m.ceinture; if (ct && ct.i > 0 && m.pourquoi !== 'rediff') b.push(['ceint c' + ct.i, `🥋 ${ct.neuf ? 'NOUVELLE ' : ''}CEINTURE ${ct.nom}`]); else if (m.passage > 1 && m.pourquoi !== 'rediff') b.push(['pas', `🔁 ${m.passage}e PASSAGE`]); if (m.pourquoi === 'rediff') b.push(['pas', '🔁 ENCORE !']); if (fusion) b.push(['mega', `${m.gens.length} PHOTOS, UN SEUL BLOC`]);
    const bx = $('#badges'); bx.innerHTML = ''; for (const [c, x] of b.slice(0, 3)) { const e = document.createElement('span'); e.className = c; e.textContent = x; bx.appendChild(e); }
    $('#compteur').classList.remove('fini'); $('#compteur').hidden = false; $('#compte').textContent = '1'; $('#unite').textContent = 'CUBE'; $('#barre-plein').style.width = '0%';
    anime(t, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
    if (fusion) coupDeFeu({ gros: '✨ GRANDE FUSION ✨', petit: 'cherche ta photo dans le bloc' });
    const v = (reglages.vitesse || 1) * (m.turbo || 1); sonB = TEMPS / v / 1000;
    await scene.tour({ vitesse: v, theme: m.theme || 0, matiere: m.matiere || 'laque', finale: m.finale || 'iai', ...formeDe(m, fusion), gens: fusion, graine: m.n || 0, acier: m.acier || 0, retard: sons.avantTemps() });
    etat.tours++;
  } catch (e) { etat.erreurs.push(String(e && e.stack || e)); envoyer({ type: 'erreur', texte: 'tour : ' + e }); }
  envoyer({ type: 'fini', id: m.id, photos: P.stats }); M((d) => d.regarder(0));
  enCours = null; etat.courant = null; etat.phase = 'entre-deux';
  const suite = fileTours.shift(); if (suite) jouer(suite);
}
function attente() {
  if (enCours) return; enAttente = true; etat.phase = 'attente'; $('#attente').hidden = false; M((d) => { d.regarder(0); d.dormir(true); });
  scene.theme(scene.iTheme); $('#titre').className = 'invite'; titre('COMMENTE !'); $('#badges').innerHTML = ''; $('#compteur').hidden = true; $('#barre-plein').style.width = '0%';
}

// photo cachée depuis la régie : remplacée tout de suite partout à l'écran
async function cacherPhoto(id) {
  P.oublier(id); vignettes.delete(id); $('#file-liste').dataset.cles = ''; const m = enCours; if (!m) return; const g = m.gens && m.gens.find((x) => x.id === id);
  if (g) { g.avatar = null; g.name = 'anonyme'; } else if (m.id === id) { m.avatar = null; m.name = 'anonyme'; if ($('#titre').className === 'revele') titre('anonyme'); } else return;
  const src = m.gens ? P.mosaique(await Promise.all(m.gens.map((x) => P.source(x))), m.cases) : P.carre(P.portraitDessine('anonyme'), 512);
  if (enCours === m) scene.remplacer(src, P.pixels(src, scene.photo.N));
}

// ---------- messages du serveur
function traiter(m) {
  if (m.type === 'etat') {
    reglages = { ...reglages, vitesse: m.vitesse || 1, paliers: m.paliers || KF.PALIERS_DEFAUT, afficherCadeaux: !!m.afficherCadeaux, webcam: !!m.webcam, mascotte: !!m.mascotte }; majPaliers(reglages.paliers);
    if (m.qualite && m.qualite !== reglages.qualiteVue && window.__reglerQualite) { reglages.qualiteVue = m.qualite; window.__reglerQualite(m.qualite); }   // régie / reglages.txt : auto, haute, moyenne, basse, eco
    if (window.__reglerIps) window.__reglerIps(m.ips || 0);
    if (m.musique) sons.regler(m.musique);
    pause = !!m.pause; $('#pause').hidden = !pause;
    if (m.file) majFile(m.file);
    majFusion(m.fusionDans, m.sabre); if (m.jauge) majJauge(m.jauge); if (m.top) majTop(m.top);
    if (m.courant) jouer(m.courant);
  } else if (m.type === 'file') majFile(m);
  else if (m.type === 'tour') jouer(m);
  else if (m.type === 'attente') attente();
  else if (m.type === 'doigt') { scene.tapoter(1); sonDoigt(); }
  else if (m.type === 'objectif') majObjectif(m.objectif);
  else if (m.type === 'fusion_dans') majFusion(m.n, m.sabre);
  else if (m.type === 'masquer') cacherPhoto(m.id);
  else if (m.type === 'notif') notif(m);
  else if (m.type === 'jauge') majJauge(m);
  else if (m.type === 'feu') { coupDeFeu(m); if (jaugeVue) majJauge({ ...jaugeVue, feu: true, likes: 0, taps: 0 }); }
  else if (m.type === 'acier') { scene.acier(m.i); coupDeFeu({ gros: '⚔️ ' + nomSabre(m.nom), petit: 'le sabre évolue grâce à vous tous', court: true }); }
  else if (m.type === 'top') majTop(m.liste);
  else if (m.type === 'vote') { if (!voteEnCours) sons.vote(); majVote(m, false); }
  else if (m.type === 'vote_fin') majVote(m, true);
  else if (m.type === 'pause') { pause = m.pause; $('#pause').hidden = !pause; }
  else if (m.type === 'musique_bascule') sons.basculerMusique();
  else if (m.type === 'musique') { sons.regler(m); }
  else if (m.type === 'piste_suivante') sons.suivante();
}
function connecter() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/' + location.search);
  ws.onopen = () => { envoyer({ type: 'ecran', l: Math.round(innerWidth * devicePixelRatio), h: Math.round(innerHeight * devicePixelRatio) }); scene.chargement.then(() => { envoyer({ type: 'pret' }); etat.pret = true; }); };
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
  // Cadence et qualité automatiques (profils.js). Au chargement, on chronomètre une image difficile et on part tout de suite sur le bon
  // échelon : le live ne commence plus par ramer. Ensuite, 4 s sous 85 % de la cadence → un échelon plus léger ; on ne remonte jamais tout seul
  // (un va-et-vient se verrait). ?qualite=… et ?ips=… dans l'adresse gagnent sur reglages.txt et sur la régie.
  const q = new URLSearchParams(location.search), ipsUrl = +q.get('ips') || 0, qUrl = PROFILS[numero(q.get('qualite'))] ? q.get('qualite') : '';
  let IPS = 60, pasMs = 1000 / 60, ipsFixe = ipsUrl ? Math.max(15, Math.min(120, ipsUrl)) : 0, choix = qUrl || 'auto', echelon = 1, plafond = 0;
  const mol = logiciel(etat.gpu);
  const appliquer = () => { const [p, i] = ECHELLE[echelon]; scene.qualite(choix === 'auto' ? p : numero(choix)); IPS = ipsFixe || Math.min(i, plafond || i); pasMs = 1000 / IPS; attendreMesure = performance.now() + 2500; cumul = nImg = ralenti = 0; };
  window.__reglerIps = (n) => { if (ipsUrl) return; n = n === 30 || n === 60 ? n : 0; if (n !== ipsFixe) { ipsFixe = n; appliquer(); } };
  window.__reglerQualite = (n) => { if (qUrl) return; choix = PROFILS[numero(n)] ? n : 'auto'; echelon = mol ? ECHELLE.length - 1 : depart(etat.msTest || 5); appliquer(); };
  let tPrec = performance.now(), tImg = 0, cumul = 0, nImg = 0, ralenti = 0, dernier = performance.now(), attendreMesure = 0;
  window.__calibrer = () => { try { etat.msTest = Math.round(scene.mesurer() * 10) / 10; } catch (e) { etat.erreurs.push(String(e)); etat.msTest = 5; } echelon = mol ? ECHELLE.length - 1 : depart(etat.msTest); appliquer(); };
  const alleger = (ips) => {
    const dit = (t) => envoyer({ type: 'erreur', texte: `ordinateur un peu juste (${Math.round(ips)} images/s) : ${t}` });
    // la source de LIVE Studio tourne elle-même à 30 images/s et la carte graphique a de la marge : on suit sa cadence, sans toucher à l'image
    if (!ipsFixe && IPS === 60 && etat.msTest < 12 && ips > 27 && ips < 32 && !plafond) { plafond = 30; appliquer(); return; }
    if (choix !== 'auto') { if (!ipsFixe && IPS > 30) { plafond = 30; appliquer(); dit('passage à 30 images/s'); } return; }
    if (echelon >= ECHELLE.length - 1) return;
    const avant = [scene.profil, IPS]; do echelon++; while (echelon < ECHELLE.length - 1 && ECHELLE[echelon][0] === avant[0] && Math.min(ECHELLE[echelon][1], plafond || 60, ipsFixe || 60) === avant[1]);
    appliquer(); dit(`qualité ${PROFILS[scene.profil].nom}, ${IPS} images/s`);
  };
  const dessiner = (t) => { tic(); image(now()); dernier = t; };
  const boucle = (t) => {
    requestAnimationFrame(boucle);
    if (t - tImg < pasMs - 1.5) return;               // pas encore l'heure de la prochaine image
    tImg = t - tImg > 3 * pasMs ? t : tImg + pasMs * Math.max(1, Math.floor((t - tImg + 1.5) / pasMs));   // horloge régulière : images espacées également (écrans 75, 120, 144 Hz)
    const dt = t - tPrec; tPrec = t; dessiner(t);
    etat.fps = dt > 0 ? Math.round(1000 / dt) : 0;
    if (document.hidden || dt > 2000 || t < attendreMesure) return;
    cumul += dt; nImg++;
    if (cumul > 2000) {
      const ips = nImg / (cumul / 1000); etat.ipsMoy = Math.round(ips); cumul = 0; nImg = 0;
      if (ips < IPS * 0.85) { if (++ralenti >= 2) alleger(ips); } else ralenti = 0;
      envoyer({ type: 'perf', ips: Math.round(ips), cible: IPS, profil: PROFILS[scene.profil].nom, gpu: etat.gpu, ms: etat.msTest, logiciel: mol });
    }
  };
  requestAnimationFrame(boucle);
  // page cachée (rAF arrêté) : le tour continue quand même, sinon la file se bloque
  setInterval(() => { const t = performance.now(); if (t - dernier > 700) dessiner(t); }, 250);
}
Promise.all([document.fonts.ready, scene.chargement]).then(() => { if (window.__calibrer) window.__calibrer(); else scene.qualite(window.__profil || 0); connecter(); });
