// Page du live Slime Pixel : reçoit les tours du serveur (WebSocket), joue la division 3D, met à jour l'interface.
import { now, attendre, anime, avancer, tic, VIDEO } from './horloge.js';
import { Scene } from './scene.js';
import { Sons, JournalSons, rendreJournal } from './sons.js';
import * as P from './portrait.js';

const $ = (s) => document.querySelector(s);
const etat = window.__etat = { pret: false, tours: 0, erreurs: [], gpu: '', phase: 'chargement', courant: null };
etat.photos = P.stats;
const KF = window.SlimeFile;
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
let dernierTic = 0, mochi = null;
// réactions de la mascotte (si elle est affichée)
const M = (f) => { if (mochi && mochi.visible) f(mochi); };
scene.on('surPose', () => sons.pose());
scene.on('surCompte', (n, _p, total) => {
  $('#compte').textContent = fmt(n); $('#unite').textContent = n > 1 ? 'SLIMES' : 'SLIME';
  $('#barre-plein').style.width = (total > 1 ? Math.min(100, (Math.log(n) / Math.log(total)) * 100) : 100) + '%';
});
scene.on('surDivision', (s, nEt) => { sons.etire(s / nEt); pulse($('#compteur'), 1.06); });
scene.on('surTic', (e, p) => { const t = now(); if (t - dernierTic > 28) { dernierTic = t; sons.tic(p); } });
const divsTxt = (n) => { $('#n-divs').textContent = fmt(n); $('#u-divs').textContent = n > 1 ? 'DIVISIONS' : 'DIVISION'; };
scene.on('surDivisions', divsTxt);
scene.on('surFinPasse', (s, nEt) => { sons.boing(s / nEt); pulse($('#compteur'), 1.12); pulse($('#divs'), 1.15); });
scene.on('surRevele', () => {
  const m = enCours; if (!m) return;
  sons.revele(); M((d) => d.joie()); envoyer({ type: 'revele', id: m.id });   // fin des devinettes pour ce tour
  const t = $('#titre'); t.className = 'revele'; titre(m.name); lettres();
  anime(t, [{ transform: 'scale(.5) rotate(-4deg)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], 420, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  $('#compteur').classList.add('fini'); pulse($('#compteur'), 1.2);
});
scene.on('surCharge', () => { sons.charge(); M((d) => d.surprise()); });
scene.on('surPaillettes', () => sons.paillettes());
scene.on('surExplosion', () => { sons.boom(); M((d) => d.surprise()); anime($('#flash'), [{ opacity: 0.55 }, { opacity: 0 }], 320, { easing: 'ease-out' }); });

function pulse(el, k) { anime(el, [{ transform: `scale(${k})` }, { transform: 'scale(1)' }], 160, { easing: 'ease-out' }); }
const INCONNU = 'DEVINE QUI ?';   // invite à deviner dans les commentaires
function lettres() {   // révélation : les lettres du pseudo sautent l'une après l'autre
  const el = $('#titre-texte'), txt = el.textContent, ch = [...txt]; if (ch.length > 28) return;
  el.textContent = ''; ch.forEach((c, i) => { const s = document.createElement('span'); s.className = 'l'; s.textContent = c; el.appendChild(s);
    anime(s, [{ transform: 'translateY(40px) scale(.3)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 380, { easing: 'ease-out', delay: i * 34, fill: 'backwards' }); });
}
function titre(txt) {
  const el = $('#titre-texte'); el.textContent = txt;
  const n = [...txt].length; $('#titre').style.fontSize = (txt === INCONNU ? 112 : Math.min(116, Math.floor(1850 / Math.max(1, n)))) + 'px';
}

// ---------- paliers : une case par façon de passer (commentaire, abonnement, chaque palier de cadeau)
let cases = [];
function majPaliers(p) {
  const c = p.cadeaux || [];
  cases = [{ cle: 'commentaire', ico: '💬', txt: '', taille: p.commentaire }];
  if (p.abonnement > p.commentaire) cases.push({ cle: 'abonnement', ico: '➕', txt: '', taille: p.abonnement });
  // paliers de cadeaux à l'écran seulement si afficher_cadeaux=oui (par défaut non : l'écran ne montre aucun prix)
  if (reglages.afficherCadeaux) c.forEach((x, i) => cases.push({ cle: 'c' + i, ico: '🪙', txt: String(x.pieces), taille: x.taille }));
  const box = $('#paliers'); box.innerHTML = '';
  const w = Math.min(136, Math.floor((1040 - (cases.length - 1) * 10) / cases.length));
  for (const k of cases) {
    const d = document.createElement('div'); d.className = 'pal'; d.dataset.cle = k.cle; d.style.width = w + 'px';
    d.innerHTML = '<div class="tl"></div><div class="px"><span></span><small></small></div>';
    d.querySelector('.tl').textContent = `${k.taille}×${k.taille}`; d.querySelector('.px span').textContent = k.ico; d.querySelector('.px small').textContent = k.txt;
    box.appendChild(d);
  }
  $('#ban-1 b').textContent = `${p.commentaire}×${p.commentaire}`;
  const avAbo = p.abonnement > p.commentaire;
  $('#ban-2').innerHTML = avAbo ? 'ABONNEMENT <em>=</em> <b></b>' : 'TU PEUX REPASSER&nbsp;!'; if (avAbo) $('#ban-2 b').textContent = `${p.abonnement}×${p.abonnement}`;
  $('#paliers').hidden = cases.length < 2;
  // emplacement webcam : à gauche en bas, à la place des cases ; le bandeau se range à droite
  // mascotte=oui : Mochi (chien 3D animé) occupe ce cadre ; une source Caméra posée par-dessus la recouvre
  const cadre = !!(reglages.webcam || reglages.mascotte);
  $('#scene').classList.toggle('webcam', cadre); $('#webcam').hidden = !cadre; $('#webcam').classList.toggle('mascotte', !!reglages.mascotte);
  mochi = window.__mochi = scene.activerMascotte(!!reglages.mascotte);
  if (cadre) $('#paliers').hidden = true;
  const larg = $('#banniere').clientWidth - 50;
  for (const l of document.querySelectorAll('#banniere .ligne')) { l.style.fontSize = ''; let f = cadre ? 78 : 92; l.style.fontSize = f + 'px'; while (l.scrollWidth > larg && f > 40) { f -= 4; l.style.fontSize = f + 'px'; } }
}
function caseDe(N, pourquoi) {
  const p = reglages.paliers || KF.PALIERS_DEFAUT;
  if (pourquoi === 'abonnement' && N === p.abonnement) return cases.find((c) => c.cle === 'abonnement');
  if (pourquoi === 'commentaire' && N === p.commentaire) return cases[0];
  return cases.find((c) => c.cle.startsWith('c') && c.cle !== 'commentaire' && c.taille === N) || cases.find((c) => c.taille === N) || cases[0];
}
const vignettes = new Map();
async function avatarDe(u) {
  const cle = u.id || u.name; if (vignettes.has(cle)) return vignettes.get(cle);
  const v = P.source(u).then((s) => P.vignette(s, 200)); vignettes.set(cle, v); if (vignettes.size > 400) vignettes.delete(vignettes.keys().next().value); return v;
}
let totalAvant = 0;
async function majFile({ prochains = [], total = 0 } = {}) {
  const liste = $('#file-liste'), noms = $('#file-noms'), cles = prochains.map((u) => u.id + u.taille).join('|');
  $('#file-total b').textContent = total > 5 ? '×' + fmt(total) : '';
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
    d.innerHTML = '<div class="ph"></div><span class="t"></span>'; d.querySelector('.t').textContent = `${u.taille}×${u.taille}`; n.textContent = u.name;
    liste.appendChild(d); noms.appendChild(n);
    avatarDe(u).then((url) => { d.querySelector('.ph').style.backgroundImage = `url(${url})`; });
  }
  if (avant !== cles.split('|')[0]) [...liste.children].forEach((d, i) => anime(d, [{ transform: 'translateX(206px)', opacity: i === 4 ? 0 : 1 }, { transform: 'none', opacity: 1 }], 260, { easing: 'cubic-bezier(.2,.8,.2,1)' }));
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
// confettis du bandeau (CSS ; suivent l'horloge en mode vidéo)
{
  const box = $('#confettis'), coul = ['#ff5fa2', '#ffd84a', '#5ff2ff', '#8b7bff', '#5dff9b', '#ff8a3d'];
  for (let i = 0; i < 28; i++) { const c = document.createElement('i'); c.style.left = (i * 37 + (i * 53) % 29) % 1060 + 'px'; c.style.background = coul[i % coul.length];
    const d = 3 + (i * 7) % 5; c.style.animationDuration = d + 's'; c.style.animationDelay = -((i * 0.61) % d) + 's'; const z = 10 + (i * 5) % 10; c.style.width = c.style.height = z + 'px'; box.appendChild(c); }
}

// ---------- panneau du jeu : pages qui tournent (menu ↔ top détectives), le vote passe devant tout
let topListe = [], voteEnCours = false, pageArd = 'menu';
function montrerPage(nom) {
  if (pageArd === nom) return; pageArd = nom;
  for (const id of ['menu', 'top', 'vote']) $('#ard-' + id).hidden = id !== nom;
  anime($('#ard-' + nom), [{ transform: 'scaleY(.6)', opacity: 0.25 }, { transform: 'none', opacity: 1 }], 240, { easing: 'cubic-bezier(.2,.8,.2,1)' });
}
(async () => { for (;;) { await attendre(9000); if (!voteEnCours && topListe.length) { montrerPage('top'); await attendre(6000); } if (!voteEnCours) montrerPage('menu'); } })();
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
const ATELIERS = ['BONBON', 'MENTHE', 'NUIT FLUO'];
let finVote = 0;
function majVote(m, fin) {
  const box = $('#vote-choix');
  if (!box.children.length) for (let i = 0; i < 3; i++) {
    const c = document.createElement('div'); c.className = 'ch';
    c.innerHTML = `<div class="im" style="background-image:url(/assets/fonds/atelier_${i}.jpg)"><b>${i + 1}</b></div><div class="nm">${ATELIERS[i]}</div><div class="nb">0</div><div class="bar"><i></i></div>`;
    box.appendChild(c);
  }
  const tot = m.compte.reduce((a, b) => a + b, 0), max = Math.max(...m.compte);
  [...box.children].forEach((c, i) => {
    const n = m.compte[i], el = c.querySelector('.nb');
    if (el.textContent !== String(n)) { el.textContent = n; pulse(el, 1.3); }
    c.querySelector('.bar i').style.width = (tot ? (n / tot) * 100 : 0) + '%';
    c.classList.toggle('tete', max > 0 && n === max);
  });
  if (fin) { voteEnCours = false; const g = m.gagnant; $('#vote-aide').textContent = g === null || g === undefined ? 'personne n\'a voté' : `prochain atelier : ${ATELIERS[g]} !`;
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
  $('#jauge-txt').textContent = j.feu ? `💥 PLEIN ! LE PROCHAIN EN ${j.taille}×${j.taille}` : `💖 TAPE L'ÉCRAN · ${fmt(j.likes)} / ${fmt(j.seuil)}`;
  if (j.taps > 0) bulles(j.taps);
}
const BONBONS = ['🍬', '💖', '🍭', '⭐', '💜', '💧', '✨'];
function bulles(n) {   // chaque paquet de taps fait monter quelques bonbons à droite du panneau (pas plus de 24 à l'écran)
  const box = $('#bulles'), k = Math.min(5, Math.ceil(n / 6));
  for (let i = 0; i < k && box.children.length < 24; i++) {
    const b = document.createElement('i'); b.textContent = BONBONS[Math.floor(Math.random() * BONBONS.length)];
    const x = 880 + Math.random() * 150, dx = (Math.random() - 0.5) * 140, h = 380 + Math.random() * 260, r = (Math.random() - 0.5) * 60;
    b.style.left = x + 'px'; b.style.top = '1500px'; box.appendChild(b);
    anime(b, [{ transform: 'translate(0,0) scale(.3)', opacity: 0 }, { transform: `translate(${dx * 0.3}px,-60px) scale(1.15)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${dx}px,-${h}px) rotate(${r}deg) scale(.9)`, opacity: 0 }], 1500 + Math.random() * 700, { easing: 'cubic-bezier(.2,.6,.4,1)', delay: i * 90 }).finished.then(() => b.remove());
  }
  if (now() - (bulles.t || 0) > 220) { bulles.t = now(); sons.pop(); }
}
async function coupDeFeu(m) {
  const f = $('#feu'); if (!f.hidden) return;   // déjà affiché : pas de doublon
  f.querySelector('.petit b').textContent = `${m.taille}×${m.taille}`; f.hidden = false;
  sons.feu(); scene.secousse = 0.5; M((d) => d.joie()); anime($('#flash'), [{ opacity: 0.6 }, { opacity: 0 }], 500, { easing: 'ease-out' });
  bulles(30);
  await anime(f, [{ transform: 'scale(.3) rotate(-6deg)', opacity: 0 }, { transform: 'scale(1.12) rotate(2deg)', opacity: 1, offset: 0.55 }, { transform: 'scale(1)', opacity: 1 }], 520, { easing: 'ease-out' }).finished;
  await attendre(1700);
  await anime(f, [{ opacity: 1 }, { opacity: 0, transform: 'scale(1.3)' }], 320).finished; f.hidden = true;
}

// ---------- un tour
const fileTours = [];
async function jouer(m) {
  if (enCours) { if (enCours.id !== m.id && !fileTours.some((x) => x.id === m.id)) fileTours.push(m); return; }
  enCours = m; etat.courant = m; etat.phase = 'tour'; enAttente = false; $('#attente').hidden = true; M((d) => { d.dormir(false); d.regarder(1); });
  try {
    const src = await P.source(m), N = m.taille;
    scene.preparer(P.pixels(src, N), N);
    const k = caseDe(N, m.pourquoi);
    document.querySelectorAll('.pal').forEach((e) => e.classList.toggle('actif', k && e.dataset.cle === k.cle));
    const t = $('#titre'); t.className = 'inconnu'; titre(INCONNU);
    $('#taille').hidden = false; $('#taille-ico').textContent = m.pourquoi === 'cadeau' && !reglages.afficherCadeaux ? '✨' : k ? k.ico : '💬'; $('#taille-txt').textContent = `${N} × ${N}`; $('#turbo').hidden = !(m.turbo > 1); $('#rediff').hidden = m.pourquoi !== 'rediff'; $('#passage').hidden = !(m.passage > 1 && m.pourquoi !== 'rediff'); $('#passage').textContent = `🔁 ${m.passage}e PASSAGE`; $('#feu-badge').hidden = !m.feu;
    $('#compteur').classList.remove('fini'); $('#compte').textContent = '1'; $('#unite').textContent = 'SLIME'; $('#barre-plein').style.width = '0%'; divsTxt(0);
    anime(t, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
    await scene.tour({ taille: N, etapes: KF.etapes(N), vitesse: (reglages.vitesse || 1) * (m.turbo || 1), theme: m.theme || 0 });
    etat.tours++;
  } catch (e) { etat.erreurs.push(String(e && e.stack || e)); envoyer({ type: 'erreur', texte: 'tour : ' + e }); }
  envoyer({ type: 'fini', id: m.id, photos: P.stats }); M((d) => d.regarder(0));
  enCours = null; etat.courant = null; etat.phase = 'entre-deux';
  const suite = fileTours.shift(); if (suite) jouer(suite);
}
function attente() {
  if (enCours) return; enAttente = true; etat.phase = 'attente'; $('#attente').hidden = false; M((d) => { d.regarder(0); d.dormir(true); });
  titre(''); $('#taille').hidden = true; $('#compte').textContent = '0'; $('#unite').textContent = 'SLIME'; $('#barre-plein').style.width = '0%'; divsTxt(0);
  document.querySelectorAll('.pal').forEach((e) => e.classList.remove('actif'));
}

// ---------- messages du serveur
function traiter(m) {
  if (m.type === 'etat') {
    reglages = { ...reglages, vitesse: m.vitesse || 1, paliers: m.paliers || KF.PALIERS_DEFAUT, afficherCadeaux: !!m.afficherCadeaux, webcam: !!m.webcam, mascotte: !!m.mascotte }; majPaliers(reglages.paliers);
    // qualité choisie dans la régie / reglages.txt : auto (descend toute seule si ça rame), haute, moyenne, basse
    if (m.qualite && m.qualite !== reglages.qualiteVue && !VIDEO) { reglages.qualiteVue = m.qualite; const nv = { haute: 2, moyenne: 1, basse: 0 }[m.qualite];
      window.__qualiteAuto = m.qualite === 'auto' && !/qualite=haute/.test(location.search); scene.qualite(nv ?? 2); }
    if (window.__reglerIps) window.__reglerIps(m.ips || 0);
    if (m.musique) sons.regler(m.musique);
    pause = !!m.pause; $('#pause').hidden = !pause;
    if (m.file) majFile(m.file);
    if (m.jauge) majJauge(m.jauge); if (m.top) majTop(m.top);
    if (m.courant) jouer(m.courant);
  } else if (m.type === 'file') majFile(m);
  else if (m.type === 'tour') jouer(m);
  else if (m.type === 'attente') attente();
  else if (m.type === 'notif') notif(m);
  else if (m.type === 'jauge') majJauge(m);
  else if (m.type === 'feu') { coupDeFeu(m); if (jaugeVue) majJauge({ ...jaugeVue, feu: true, likes: 0, taps: 0 }); }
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
  // Cadence : 60 images/s (LIVE Studio peut diffuser en 60 i/s), 30 si le PC ne suit pas (il doit aussi encoder le live).
  // Qualité automatique, par paliers : si l’image tombe sous 80 % de la cadence pendant 10 s, la scène s'allège
  // d'un cran (2 → ombres plus légères, 1 → sans ombres) ; ?qualite=haute pour l'empêcher.
  // 60 images/s par défaut (« auto ») : si le PC ne tient pas 48 i/s pendant 10 s, on passe à 30 avant de toucher à la qualité.
  // images_par_seconde=30 ou 60 dans reglages.txt pour fixer ; ?ips=… dans l'adresse a le dernier mot.
  const q = new URLSearchParams(location.search), ipsUrl = +q.get('ips') || 0;
  let IPS = ipsUrl ? Math.max(15, Math.min(120, ipsUrl)) : 60, pasMs = 1000 / IPS, ipsAuto = !ipsUrl;
  const fixerIps = (n) => { IPS = n; pasMs = 1000 / n; };
  window.__reglerIps = (n) => { if (ipsUrl) return; if (n === 30 || n === 60) { ipsAuto = false; fixerIps(n); } else if (!ipsAuto) { ipsAuto = true; fixerIps(60); } };
  window.__qualiteAuto = !/qualite=haute/.test(location.search);
  let tPrec = performance.now(), tImg = 0, cumul = 0, nImg = 0, ralenti = 0, dernier = performance.now();
  const dessiner = (t) => { tic(); image(now()); dernier = t; };
  const boucle = (t) => {
    requestAnimationFrame(boucle);
    if (t - tImg < pasMs - 1.5) return;               // pas encore l'heure de la prochaine image
    tImg = t;
    const dt = t - tPrec; tPrec = t; dessiner(t);
    etat.fps = dt > 0 ? Math.round(1000 / dt) : 0;
    if (document.hidden || dt > 500) return;
    cumul += dt; nImg++;
    if (cumul > 5000) {
      const ips = nImg / (cumul / 1000); etat.ipsMoy = Math.round(ips); cumul = 0; nImg = 0;
      if (ipsAuto && IPS > 30 && ips < IPS * 0.8) {
        if (++ralenti >= 2) { ralenti = 0; fixerIps(30); envoyer({ type: 'erreur', texte: `ordinateur un peu juste pour 60 images/s (${Math.round(ips)}) : passage à 30 images/s` }); }
      } else if (window.__qualiteAuto && ips < IPS * 0.8 && scene.niveau > 0) {
        if (++ralenti >= 2) { ralenti = 0; scene.qualite(scene.niveau - 1); envoyer({ type: 'erreur', texte: `ordinateur lent (${Math.round(ips)} images/s) : qualité ${scene.niveau === 1 ? 'moyenne (ombres allégées)' : 'basse (sans ombres)'}` }); }
      } else ralenti = 0;
      envoyer({ type: 'perf', ips: Math.round(ips), cible: IPS, niveau: scene.niveau, gpu: etat.gpu });
    }
  };
  requestAnimationFrame(boucle);
  // page cachée (rAF arrêté) : le tour continue quand même, sinon la file se bloque
  setInterval(() => { const t = performance.now(); if (t - dernier > 700) dessiner(t); }, 250);
}
document.fonts.ready.then(() => { connecter(); });
