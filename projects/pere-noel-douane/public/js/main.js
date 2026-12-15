// Le Poste-Frontière du Père Noël : page du live (affichée dans LIVE Studio en 1080 × 1920).
// Reçoit les visiteurs du serveur (WebSocket), joue le cycle complet (arrivée, passeport, raison, réplique, tampon,
// barrière, départ), puis répond « fini ». Sans WebGL : décor fixe + véhicule et barrière en 2D (jamais d'écran noir).
import { now, attendre, anime, E, tween, VITESSE, VIDEO, apres, annulerApres, avancer } from './horloge.js';
import { Sons, JournalSons, rendreJournal } from './sons.js';
import { Effets } from './effets2d.js';
import { dessinerTampon } from './tampon.js';
import * as UI from './ui.js';

const Q = new URLSearchParams(location.search);
const CAPTURE = Q.get('capture'), CLIP = Q.has('clip');   // clip : pas de carte « @toi ? » au début (scripts/clips.js)
const $ = (s) => document.querySelector(s);
const stage = $('#scene-ui'), vue = $('#vue'), fxAvant = $('#fx-avant');
const etat = window.__etat = { phase: 'chargement', jid: null, cycles: { admis: 0, refoule: 0 }, webgl: null, gpu: '', fps: 0, erreurs: [], pret: false, parle: 0 };
let pointe = false, aide3114 = null, ws = null, scene = null, sons = null, boot = null, cycle = null, fileTotal = 0, numero = 0, nuitFin = 0, qualite = Q.get('qualite') === 'basse' ? 0.5 : 1;
const envoyer = (o) => { try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } } catch {} return false; };

addEventListener('error', (e) => { etat.erreurs.push(String(e.message)); envoyer({ type: 'erreur', texte: `${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})` }); });
addEventListener('unhandledrejection', (e) => { etat.erreurs.push(String(e.reason && e.reason.message || e.reason)); envoyer({ type: 'erreur', texte: 'promesse : ' + String(e.reason && e.reason.stack || e.reason).slice(0, 280) }); });

const effets = new Effets($('#fx-fond'), fxAvant);

// ---------- mise à l'échelle : la scène 1080 × 1920 tient dans la fenêtre
function ajusterEcran() {
  const W = innerWidth, H = innerHeight, s = Math.min(W / 1080, H / 1920), w = 1080 * s, h = 1920 * s, l = (W - w) / 2, t = (H - h) / 2;
  stage.style.transform = `translate(${l}px, ${t}px) scale(${s})`;
  for (const el of [vue, fxAvant]) Object.assign(el.style, { left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px' });
  scene && scene.taille(w, h); effets.taille(s, w, h);
  envoyer({ type: 'ecran', w: W, h: H, dpr: devicePixelRatio || 1, webgl: etat.webgl });
}
addEventListener('resize', ajusterEcran);

// ---------- secours sans WebGL : décor fixe (image) + véhicule et barrière en 2D
class Secours2D {
  constructor(sprite) {
    this.sprite = sprite; this.v = $('#secours-vehicule'); this.b = $('#secours-barriere'); this.k = 0; this.dx = 0; this.flip = 1; this.visible = false;
    for (const im of [$('#decor-fixe'), this.v]) im.src = im.dataset.src;
    $('#secours').hidden = false; $('#decor-fixe').hidden = false; $('#c3d').hidden = true;
  }
  poser(k, dx = 0, alpha = 1) {
    this.k = k; this.dx = dx; const S = this.sprite, gx = 400 + 40 * k + dx * k, gy = 880 + 300 * k;
    Object.assign(this.v.style, { left: (gx + (S.x - 440) * k) + 'px', top: (gy + (S.y - 1180) * k) + 'px', width: (S.w * k) + 'px', opacity: alpha, transform: `scaleX(${this.flip})` });
    this.v.hidden = !this.visible;
  }
  // gen : une sortie encore en cours ne touche plus le sprite dès que le visiteur suivant arrive
  async arrivee() { const g = this.gen = (this.gen || 0) + 1; this.visible = true; this.flip = 1; await tween(1000, (p) => g === this.gen && this.poser(16.5 / lerpN(86, 16.5, p)), E.outCubic); }
  async sortieAdmis() { const g = this.gen; await tween(1000, (p) => g === this.gen && this.poser(16.5 / lerpN(16.5, 7.06, p), 0, 1 - Math.max(0, p - 0.8) * 5), E.inCubic); if (g === this.gen) { this.visible = false; this.v.hidden = true; } }
  async demiTour() {
    const g = this.gen;
    await tween(600, (p) => { if (g !== this.gen) return; this.flip = p < 0.5 ? 1 - p * 4 : -1; if (Math.abs(this.flip) < 0.15) this.flip = 0.15 * Math.sign(this.flip || -1); this.poser(1, -260 * p); }, E.inOutSine);
    if (g !== this.gen) return;
    this.surDepart && this.surDepart();
    await tween(700, (p) => g === this.gen && this.poser(16.5 / lerpN(16.5, 56, p), -260, 1 - p * 0.8), E.inCubic); if (g === this.gen) { this.visible = false; this.v.hidden = true; }
  }
  cacherVehicule() { this.visible = false; this.v.hidden = true; }
  barriere(levee, ms) { this.b.classList.toggle('levee', levee); return attendre(ms); }
  ancreVisiteur() { return this.visible ? { x: 400 + 40 * this.k + this.dx * this.k + 9 * this.k, y: 880 + 300 * this.k - 174 * this.k, echelle: this.k } : null; }
  centreVehicule() { return this.visible ? { x: 400 + 40 * this.k + this.dx * this.k, y: 880 + 300 * this.k - 140 * this.k } : null; }
  charbon() { const c = this.centreVehicule(); c && effets.charbon(c.x, c.y); }
  jouerGeste() {} feteVisiteur() {} glacon() {} passerRenne() {} nuit() {} secousse() {} image() {} taille() {} expression() {} parler() {}
}
const lerpN = (a, b, p) => a + (b - a) * p;

// ---------- démarrage
async function demarrer() {
  if (CAPTURE) { stage.hidden = true; fxAvant.hidden = true; $('#fx-fond').hidden = true; if (CAPTURE === 'vehicule') { $('#ciel').hidden = true; $('#ciel-aurore').hidden = true; vue.style.background = 'transparent'; document.body.style.background = document.documentElement.style.background = 'transparent'; } }
  await Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('900 30px Nunito')]).catch(() => {});
  UI.ampoules(); ajusterEcran();
  try {
    if (Q.get('webgl') === 'non') throw new Error('WebGL coupé (?webgl=non)');
    const { Scene3D } = await import('./scene3d.js');
    scene = new Scene3D($('#c3d'), { qualite, capture: CAPTURE });
    await scene.charger(); etat.webgl = true; etat.gpu = scene.info.gpu;
    if (/swiftshader|llvmpipe|software/i.test(etat.gpu)) etat.logiciel = true;
  } catch (e) {
    console.warn('[3D] décor fixe :', e.message); etat.webgl = false; etat.raison3d = e.message;
    const sprite = await fetch('/assets/sprite_vehicule.json').then((r) => r.json()).catch(() => ({ x: 290, y: 1010, w: 300, h: 200 }));
    scene = new Secours2D(sprite);
  }
  ajusterEcran();
  if (CAPTURE) { for (let i = 0; i < 3; i++) { scene.image(); await new Promise(requestAnimationFrame); } window.__captureOk = true; return; }
  sons = VIDEO ? new JournalSons() : new Sons({ signaler: (o) => envoyer({ type: 'radio', ...o }) });
  sons.surTitre = (t) => { const el = $('#titre-musique'); el.textContent = '♪ ' + t; el.hidden = false; annulerApres(el._m); el._m = apres(6000, () => { el.hidden = true; }); };
  scene.surDepart = () => { const c = scene.centreVehicule(); if (c) effets.bouffee(c.x, c.y + 40); };
  if (!VIDEO) setTimeout(() => { if (!sons.pret) { $('#son-bloque').hidden = false; envoyer({ type: 'radio', etat: 'bloque' }); } }, 1500);
  $('#son-bloque').onclick = () => { sons.debloquer(); $('#son-bloque').hidden = true; };
  if (VIDEO) window.__pas = async (dt) => { await avancer(dt); if (ws && ws.tic) ws.tic(); image(now()); };
  else requestAnimationFrame(image);
  etat.pret = true; etat.phase = 'attente';
  connecter();
  if (!CLIP) fantome(true); ruban();
}

// ---------- connexion au serveur
function connecter() {
  if (VIDEO) { ws = new RejeuWS(window.__JOURNAL_WS || []); ws.onmessage = (e) => traiter(JSON.parse(e.data)); return; }
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/' + location.search);
  ws.onopen = () => { ajusterEcran(); envoyer({ type: 'pret' }); };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (ENREG) ENREG.push({ t: performance.now() - (ENREG.t0 ??= performance.now()), m }); try { traiter(m); } catch (err) { console.error(err); envoyer({ type: 'erreur', texte: `${m.type} : ${err.message}` }); } };
  ws.onclose = () => { ws = null; setTimeout(connecter, 1500); };
}

function traiter(m) {
  switch (m.type) {
    case 'etat':
      if (boot && m.boot !== boot) { location.reload(); return; }
      boot = m.boot; numero = m.numero;
      UI.compteur('villageois', m.villageois); UI.compteur('refoules', m.refoules);
      UI.likes(m.likes.total, m.likes.objectif); majFile(m.file); UI.chef(m.chef); UI.meilleur(m.meilleur); UI.top(m.top); UI.abonnement(m.abonnement);
      if (m.nuit > 0) nuitMagique(m.nuit);
      $('#pause').hidden = !m.pause; sons && m.radio && sons.regler(m.radio);
      if (!cycle && !CLIP) fantome(true);
      break;
    case 'visiteur': visiteur(m); break;
    case 'parle': parle(m); break;
    case 'file': majFile(m); break;
    case 'place': UI.place(m); break;
    case 'compteurs': if (!cycle) { UI.compteur('villageois', m.villageois); UI.compteur('refoules', m.refoules); } numero = m.numero; break;
    case 'likes': UI.likes(m.total, m.objectif); break;
    case 'role': UI.chef(m.chef, m.annonce); if (m.annonce) { sons && sons.dingDore(); effets.etincelles(657, 809, 30); } break;   // étincelles depuis l'avatar : le texte reste lisible
    case 'meilleur': UI.meilleur(m.meilleur); break;
    case 'top': UI.top(m.top); break;
    case 'abonnement': UI.abonnement(m.places); break;
    case 'notif': UI.notif(m); break;
    case 'effet': effet(m); break;
    case 'passer': if (cycle && cycle.jid === m.jid) annuler(cycle); break;
    case 'etat_pause': $('#pause').hidden = !m.pause; break;
    case 'radio': sons && sons.regler(m.radio); break;
    case 'musique_bascule': sons && sons.basculerMusique(); break;
  }
}

// heure de pointe (file ≥ heure_de_pointe) : les temps morts du cycle raccourcissent d'un quart, la voix n'est jamais coupée
const R = (ms) => pointe ? Math.round(ms * 0.75) : ms;
function majFile(f) { fileTotal = f.total; pointe = !!f.pointe; UI.file(f.visibles, f.total, pointe); $('#cta').classList.toggle('fort', !f.total && !cycle); }

// ---------- carte fantôme quand personne n'attend
function fantome(on) {
  const c = $('#carte');
  if (on) {
    if (cycle) return;
    c.classList.add('fantome'); c.classList.remove('cachee');
    $('#pseudo').textContent = '@toi ?'; UI.ajuster($('#pseudo'), 50, 30);
    UI.avatar($('#avatar'), '/assets/ui/bonhomme.png', '?'); $('#avatar').style.background = '#e9f1ff';
    $('#raison').textContent = '« … »'; $('#lbl-poste').hidden = true;
    $('#poste').textContent = 'LE POSTE EST OUVERT'; $('#poste').classList.remove('attente'); UI.ajuster($('#poste'), 34, 24);
    UI.rouleau($('#numero'), numero + 1); $('#tampon').hidden = true; $('#visite').hidden = true;
    c.style.opacity = ''; c.getAnimations().forEach((a) => a.cancel());
    anime(c, [{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 0.94, transform: 'none' }], 300);
    $('#cta').classList.toggle('fort', !fileTotal);
  } else { c.classList.remove('fantome'); $('#lbl-poste').hidden = false; }
}

// ---------- le cycle d'un visiteur (≈ 7 à 9 s)
const estimer = (texte) => Math.max(1200, String(texte || '').split(/\s+/).length * 330);
const delai = (p, ms) => Promise.race([p, attendre(ms).then(() => null)]);

async function visiteur(m) {
  if (cycle) annuler(cycle, true);
  const c = cycle = { jid: m.jid, annule: false, m }, ok = () => !c.annule;
  etat.phase = 'arrivee'; etat.jid = m.jid; scene.occupe = true; $('#cta').classList.remove('fort');
  const pV1 = sons.charger(m.voix_raison && m.voix_raison.url), pV2 = sons.charger(m.voix_pn && m.voix_pn.url);
  // t = −1,2 s : le véhicule arrive, la pastille du bas de la file s'envole à sa place
  const bas = document.querySelector('#file .pil[data-rang="0"]');
  UI.envolerPremier(bas && bas.textContent === '@' + m.pseudo ? bas.dataset.id : null, m.pseudo, { x: 449, y: 1006 }).then(() => { if (ok()) montrerPastille(m.pseudo); });
  sons.moteur(1.0);
  if (scene.cacherVehicule) scene.cacherVehicule();
  scene.arrivee(m.vehicule, m.teinte, m.variante, 1000);
  // la carte fantôme s'efface pendant l'arrivée
  const carte = $('#carte');
  if (!carte.classList.contains('cachee')) anime(carte, [{ opacity: getComputedStyle(carte).opacity }, { opacity: 0 }], 200);
  await attendre(1200); if (!ok()) return;

  // t = 0 : le passeport arrive
  etat.phase = 'carte'; fantome(false); remplirCarte(m);
  carte.classList.remove('cachee'); carte.getAnimations().forEach((a) => a.cancel());
  anime(carte, [{ opacity: 0, transform: 'translateY(-30px) scale(.92)' }, { opacity: 1, transform: 'none' }], 280, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  apres(80, () => UI.rouleau($('#numero'), m.num));
  sons.pop(); sons.papier();
  if (m.visite > 1 || m.recidiviste) apres(420, () => { if (ok()) { montrerVisite(m); sons.pop(); } });
  const v1 = await delai(pV1, 700); if (!ok()) return;
  const d1 = v1 ? v1.duration * 1000 * VITESSE : estimer(m.raison);
  sons.jouerVoix(v1); scene.expression('soupcon');   // le lutin lit la raison : le Père Noël plisse les yeux
  UI.sousTitreMots(`« ${m.raison} »`, 40); if (!m.grave) crisDansRaison(m.raison, 40, m.pseudo);
  const T1 = Math.max(R(2200), d1 + R(400));
  await attendre(T1 - 60); if (!ok()) return;

  // T1 : le Père Noël répond (réplique + chute), le poste s'affiche ; il lève le tampon…
  etat.phase = 'replique'; scene.jouerGeste('tampon'); scene.expression(m.grave ? 'neutre' : m.verdict === 'admis' ? 'content' : 'fache');
  await attendre(60); if (!ok()) return;
  const poste = $('#poste'); poste.textContent = m.poste; poste.classList.remove('attente'); UI.ajuster(poste, 34, 22); poste.classList.remove('revele'); void poste.offsetWidth; poste.classList.add('revele');
  UI.sousTitreReplique(m.replique, m.chute, m.verdict);
  if (m.grave) { $('#aide-3114').hidden = false; annulerApres(aide3114); }
  const v2 = await delai(pV2, 250); if (!ok()) return;
  const d2 = v2 ? v2.duration * 1000 * VITESSE : estimer(m.replique + ' ' + m.chute);
  sons.jouerVoix(v2); scene.parler(enveloppe(v2), d2);
  await attendre(Math.max(0, 350 - 0)); if (!ok()) return;

  // T1 + 0,35 s : TCHAC
  etat.phase = 'tampon'; frapperTampon(m.verdict); sons.tchac();
  // T2 : la barrière part sur la chute (« Passe ! », « Demi-tour ! ») : le cycle garde son rythme d'environ 7 à 8 s
  await attendre(Math.max(2000, d2 - dureeChute(d2, m.replique, m.chute)) - 350); if (!ok()) return;

  // T2 : verdict
  etat.phase = 'verdict';
  if (m.verdict === 'admis') {
    scene.barriere(true, 450); sons.grincement(); sons.clochesAdmis(); scene.jouerGeste('pouce');
    await attendre(300); if (!ok()) return;
    sons.vroum(); cacherPastille(); scene.sortieAdmis(1000);
    const p = scene.centreVehicule() || { x: 440, y: 1080 };
    effets.confettis(p.x, p.y, nuitFin > now() ? 120 : 80); effets.etoiles(p.x, p.y - 40, 12);
    UI.compteur('villageois', m.compteurs.villageois, true);
    await attendre(R(1100)); if (!ok()) return;
  } else {
    // un refus sur trois : le visiteur repart pris dans un glaçon (« BRRR ! AU FRIGO ! ») au lieu du charbon
    const gel = !m.grave && aleaGel(m.jid) < 0.34;
    scene.jouerGeste('non'); sons.buzzer();
    if (gel) { scene.glacon(); sons.gel(); cri('gel'); const p = scene.centreVehicule(); if (p) effets.etincelles(p.x, p.y - 60, 22, '#bfe8ff'); }
    else { scene.charbon(); apres(420, () => sons.clonk()); }
    await attendre(gel ? 750 : 200); if (!ok()) return;   // le glaçon reste un instant à l'arrêt, bien visible
    cacherPastille(); scene.demiTour(600, 700);
    UI.compteur('refoules', m.compteurs.refoules, true);
    await attendre(R(1300)); if (!ok()) return;
  }
  // T2 + 1,4 s : tout s'en va, la barrière redescend ; le visiteur suivant démarre déjà son arrivée (1,2 s)
  etat.phase = 'sortie'; sortieCarte(); scene.expression('neutre');
  if (m.verdict === 'admis') scene.barriere(false, 400);
  if (m.grave) aide3114 = apres(6000, () => { $('#aide-3114').hidden = true; });
  scene.occupe = false; cycle = null; etat.phase = 'attente'; etat.jid = null; etat.cycles[m.verdict === 'admis' ? 'admis' : 'refoule']++;
  envoyer({ type: 'fini', jid: m.jid });
  apres(1500, () => { if (!cycle && !fileTotal) fantome(true); });
}

// volume de la voix, 60 valeurs par seconde, de 0 à 1 (la bouche du Père Noël le suit)
function enveloppe(buf) {
  if (!buf || !buf.getChannelData) return null; if (buf.__env) return buf.__env;
  const d = buf.getChannelData(0), pas = buf.sampleRate / 60, n = Math.ceil(d.length / pas), env = new Float32Array(n); let max = 1e-6;
  for (let i = 0; i < n; i++) { const k0 = Math.floor(i * pas), k1 = Math.min(d.length, Math.floor((i + 1) * pas)); let q = 0; for (let k = k0; k < k1; k++) q += d[k] * d[k]; env[i] = Math.sqrt(q / Math.max(1, k1 - k0)); if (env[i] > max) max = env[i]; }
  for (let i = 0; i < n; i++) env[i] = Math.min(1, Math.max(0, env[i] / (max * 0.6) - 0.08));
  return (buf.__env = env);
}
// durée de la chute à la fin de la voix 2 (part des lettres + la pause entre les deux phrases)
function dureeChute(d2, replique, chute) {
  const n = (t) => (String(t || '').match(/[\p{L}\p{N}]/gu) || []).length, a = n(replique), b = n(chute);
  return a + b ? 150 + Math.max(0, d2 - 150) * b / (a + b) : 0;
}
function remplirCarte(m) {
  UI.rouleau($('#numero'), Math.max(0, m.num - 1));
  const ps = $('#pseudo'); ps.textContent = '@' + m.pseudo; UI.ajuster(ps, 50, 28);
  UI.avatar($('#avatar'), m.avatar, m.pseudo);
  $('#raison').textContent = UI.fr(`« ${m.raison} »`);
  const poste = $('#poste'); poste.textContent = '• • •'; poste.style.fontSize = '34px'; poste.classList.add('attente');
  $('#tampon').hidden = true; $('#visite').hidden = true;
}
// autocollant « 2ᵉ VISITE » / « RÉCIDIVISTE » (déjà refoulé aujourd'hui) sur la photo : il ne change rien au verdict
function montrerVisite(m) {
  const v = $('#visite'); v.textContent = m.recidiviste ? 'RÉCIDIVISTE' : `${UI.ordinal(m.visite).toUpperCase()} VISITE`;
  v.classList.toggle('recidiviste', !!m.recidiviste); v.hidden = false;
  anime(v, [{ transform: 'translateX(-50%) rotate(-7deg) scale(2.2)', opacity: 0 }, { transform: 'translateX(-50%) rotate(-7deg) scale(1)', opacity: 1 }], 180, { easing: 'cubic-bezier(.55,.085,.68,.53)' });
}
function frapperTampon(verdict) {
  const t = $('#tampon'), can = t.querySelector('canvas'), rot = -15 + (Math.random() * 6 - 3);
  dessinerTampon(can, verdict); t.hidden = false; t.style.opacity = 0.9;
  t.getAnimations().forEach((a) => a.cancel());
  anime(t, [{ transform: `rotate(${rot}deg) scale(2.4)`, opacity: 0 }, { transform: `rotate(${rot}deg) scale(1)`, opacity: 0.9 }], 140, { easing: 'cubic-bezier(.55,.085,.68,.53)' })
    .finished.then(() => anime(t, [{ transform: `rotate(${rot}deg) scale(.94)` }, { transform: `rotate(${rot}deg) scale(1)` }], 90)).catch(() => {});
  apres(140, () => {
    for (const el of [$('#carte')]) anime(el, [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 320, { fill: 'none' });
    effets.etincelles(700, 520, 10, verdict === 'admis' ? '#3fa34d' : '#d62d30');
  });
}
function sortieCarte(ms = 220) {
  for (const el of [$('#carte'), $('#tampon')]) { if (el.hidden) continue; const tr = getComputedStyle(el).transform; anime(el, [{ opacity: getComputedStyle(el).opacity, transform: tr === 'none' ? 'none' : tr }, { opacity: 0, transform: (tr === 'none' ? '' : tr + ' ') + 'translateY(-20px)' }], ms, { easing: 'cubic-bezier(.55,.055,.675,.19)' }); }
  apres(ms + 20, () => { $('#carte').classList.add('cachee'); $('#carte').getAnimations().forEach((a) => a.cancel()); $('#tampon').hidden = true; });
  UI.effacerSousTitre(ms);
}
function montrerPastille(nom) {
  const p = $('#pastille'); p.textContent = '@' + nom; p.hidden = false; p.style.opacity = 1; p.style.left = '449px'; p.style.top = '1006px';
  anime(p, [{ transform: 'translate(-50%,-50%) scale(.7)' }, { transform: 'translate(-50%,-50%) scale(1)' }], 180, { easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'none' });
}
function cacherPastille() { const p = $('#pastille'); if (p.hidden) return; anime(p, [{ opacity: 1 }, { opacity: 0 }], 250).finished.then(() => { p.hidden = true; p.getAnimations().forEach((a) => a.cancel()); }).catch(() => {}); }
function annuler(c, vite = false) {
  c.annule = true; if (cycle === c) cycle = null;
  sortieCarte(vite ? 60 : 200); cacherPastille(); $('#aide-3114').hidden = true;
  scene.barriere(false, 300); scene.occupe = false; scene.expression('neutre'); if (vite && scene.cacherVehicule) scene.cacherVehicule(); else if (scene.demiTour) scene.demiTour(500, 600);
  etat.phase = 'attente'; etat.jid = null;
}

// ---------- le Père Noël parle (file vide, annonces)
async function parle(m) {
  etat.parle++; etat.enParole = (etat.enParole || 0) + 1;
  try { await parler(m); } finally { etat.enParole--; }
}
async function parler(m) {
  scene.jouerGeste(m.genre === 'annonce' ? 'pouce' : 'coucou');
  const buf = await delai(sons.charger(m.voix && m.voix.url), 1500);
  UI.sousTitreTexte(m.texte); scene.parler(enveloppe(buf), estimer(m.texte)); if (m.genre === 'annonce') scene.expression('content');
  await (buf ? sons.jouerVoix(buf) : attendre(estimer(m.texte)));
  if (!cycle) scene.expression('neutre');
  await attendre(700); UI.effacerSousTitre();
  if (m.attendre && m.jid) { await attendre(300); envoyer({ type: 'fini', jid: m.jid }); }
}

// ---------- cadeaux, avalanche, nuit magique, mots-clés
function effet(m) {
  if (m.effet === 'cadeau') { const p = UI.centrePilule(m.id); sons.etincelle(); if (p) effets.etincelles(p.x, p.y, 16); }   // le détail des cadeaux est affiché par LIVE Studio
  else if (m.effet === 'avalanche') {
    const ms = m.ms || 4000; effets.avalanche(ms); scene.secousse(ms * 0.6, 0.09); sons.avalanche();
    const b = $('#bandeau-avalanche'); b.textContent = `❄ AVALANCHE de @${m.name} ❄`; b.hidden = false;
    anime(b, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], 380, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
    annulerApres(b._m); b._m = apres(ms, () => anime(b, [{ opacity: 1 }, { opacity: 0 }], 300).finished.then(() => { b.hidden = true; }));
  } else if (m.effet === 'nuit_magique') { sons.fanfare(); nuitMagique(m.ms || 20000); }
  else if (m.effet === 'mot_cle') {
    if (m.mot === 'danse') scene.jouerGeste('danse');
    else if (m.mot === 'neige') { effets.rafale(3); sons.sifflet(); }
    else if (m.mot === 'renne') scene.passerRenne();
    else if (m.mot === 'huss' || m.mot === 'allo') { criDe.set(m.name, now()); cri(m.mot); }
  }
}
// HUSS HUSS HUSS ! / ALLÔ DOUDOU ? : le texte claque mot par mot, le Père Noël et le visiteur s'y mettent, sons synthétisés
let criFin = 0; const criDe = new Map();   // pseudo → heure de son dernier cri (pas deux fois le même cri pour un même commentaire)
// temps : apparition de chaque mot (ms), calée sur les extraits sonores (« huss » à 0 / 0,54 / 0,92 s ; « allô » 0, « doudou » 0,34 s)
const CRIS = { huss: { mots: ['HUSS', 'HUSS', 'HUSS !'], temps: [60, 560, 940], icone: '📣', ms: 2900, geste: 1 }, allo: { mots: ['ALLÔ', 'DOUDOU ?'], temps: [40, 360], icone: '📞', ms: 2600, rose: 1, geste: 1 },
  gel: { mots: ['BRRR…', 'AU FRIGO !'], pas: 300, icone: '🧊', ms: 2000, rose: 1 } };
// tirage stable par visiteur (le même commentaire donne la même variante, aussi dans la vidéo de démo)
const aleaGel = (jid) => { let h = 2166136261; for (const c of String(jid)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
function cri(nom) {
  const c = CRIS[nom]; if (!c || now() < criFin - 600) return; criFin = now() + c.ms;
  const el = $('#cri'); el.className = nom; el.hidden = false; el.getAnimations().forEach((a) => a.cancel());
  el.querySelector('.icone').textContent = c.icone;
  el.querySelector('.mots').innerHTML = c.mots.map((w, i) => `<span class="mot${i === c.rose ? ' rose' : ''}">${w}</span>`).join('');
  if (c.geste) { sons[nom](); scene.jouerGeste(nom); scene.feteVisiteur(nom, c.ms); }
  [...el.querySelectorAll('.mot')].forEach((s, i) => apres(c.temps ? c.temps[i] : c.pas * (i + 1), () => { s.classList.add('vu'); if (nom === 'huss') scene.secousse(160, 0.035); }));
  if (nom === 'allo') apres(1300, () => effets.etincelles(540, 950, 26));
  annulerApres(cri._fin); cri._fin = apres(c.ms - 300, () => { el.classList.add('sortie'); apres(300, () => { el.hidden = true; el.className = ''; }); });
}
// la raison lue à la barrière contient le mot : l'effet part quand le mot s'affiche (comme sur le live de référence)
const sansAccents = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function crisDansRaison(raison, msParMot, nom) {
  if (now() - (criDe.get(nom) ?? -1e9) < 20000) return;   // déjà joué à l'arrivée du commentaire
  const mots = sansAccents(`« ${raison} »`).split(/[ \t\n]+/).filter(Boolean);
  for (let i = 0; i < mots.length; i++) {
    const w = mots[i].replace(/[^a-z]/g, ''), suite = (mots[i + 1] || '').replace(/[^a-z]/g, '');
    if (/^hu+s{2,}$/.test(w)) return apres(i * msParMot + 450, () => cri('huss'));
    if (/^al+o+$/.test(w) && /^doudou/.test(suite)) return apres((i + 1) * msParMot + 450, () => cri('allo'));
  }
}
function nuitMagique(ms) {
  nuitFin = now() + ms; document.body.classList.add('nuit'); scene.nuit(true); effets.feuxArtifice(ms);
  annulerApres(nuitMagique._m); nuitMagique._m = apres(ms, () => { if (soiree) return; document.body.classList.remove('nuit'); scene.nuit(false); });
}

// ---------- calendrier : « J-11 AVANT NOËL » en alternance avec le titre ; le 24 de 18 h au 25 à 6 h, nuit magique permanente.
// Heure locale du PC (?date=2026-12-24T19:00 pour essayer). Purement visuel : rien ne change dans les verdicts.
let soiree = false;
const dateLive = () => { const d = Q.get('date'); return d && !isNaN(new Date(d)) ? new Date(new Date(d).getTime() + now() / VITESSE) : new Date(); };
function texteNoel(d) {
  const an = d.getMonth() === 11 && d.getDate() > 25 ? d.getFullYear() + 1 : d.getFullYear();
  const jours = Math.round((new Date(an, 11, 25) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  if (jours === 0) return '🎁 JOYEUX NOËL ! 🎁';
  if (jours === 1) return d.getHours() >= 18 ? '✨ C\'EST CE SOIR ! ✨' : '🎄 C\'EST CE SOIR ! 🎄';
  return jours <= 60 ? `🎄 J-${jours} AVANT NOËL 🎄` : null;
}
const estSoiree = (d) => (d.getMonth() === 11 && d.getDate() === 24 && d.getHours() >= 18) || (d.getMonth() === 11 && d.getDate() === 25 && d.getHours() < 6);
function calendrier() {
  const d = dateLive(), s = estSoiree(d);
  if (s !== soiree) {
    soiree = s;
    if (s) { document.body.classList.add('nuit'); scene.nuit(true); effets.feuxArtifice(15000); }
    else if (nuitFin <= now()) { document.body.classList.remove('nuit'); scene.nuit(false); }
  } else if (s && d.getMinutes() % 4 === 0 && d.getSeconds() < 30) effets.feuxArtifice(12000);   // un bouquet toutes les 4 min
}
const RUBAN_TITRE = '🎄 EN DIRECT · LE POSTE-FRONTIÈRE DU PÔLE NORD 🎄';
function ruban(i = 0) {
  calendrier();
  const span = $('#ruban span'), noel = texteNoel(dateLive()), texte = noel && i % 2 ? noel : RUBAN_TITRE;
  if (span.textContent !== texte) {
    anime(span, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], 180).finished.catch(() => {}).then(() => {
      span.textContent = texte; span.classList.toggle('noel', texte !== RUBAN_TITRE);
      anime(span, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 220, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
  }
  apres(i % 2 ? 6000 : 9000, () => ruban(i + 1));   // titre 9 s, compte à rebours 6 s
}

// ---------- image par image
let dernier = performance.now(), images = 0, t0fps = dernier, ampoules = null, perfBas = 0;
function image(t) {
  const dt = (t - dernier) / 1000; dernier = t;
  try { scene.image(); } catch (e) { if (!image.err) { image.err = 1; envoyer({ type: 'erreur', texte: '3D : ' + e.message }); } }
  if (echantillon && etat.webgl) {   // test : la 3D n'est pas noire (lue juste après le rendu)
    const c = document.createElement('canvas'); c.width = 27; c.height = 48; const x = c.getContext('2d'); x.drawImage($('#c3d'), 0, 0, 27, 48);
    const d = x.getImageData(0, 0, 27, 48).data; let m = 0, m2 = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; m += l; m2 += l * l; n++; }
    m /= n; echantillon({ moyenne: m, ecart: Math.sqrt(Math.max(0, m2 / n - m * m)) }); echantillon = null;
  }
  effets.image(dt);
  // la pastille suit le véhicule
  const p = $('#pastille');
  if (!p.hidden) { const a = scene.ancreVisiteur && scene.ancreVisiteur(); if (a) { p.style.left = a.x.toFixed(1) + 'px'; p.style.top = a.y.toFixed(1) + 'px'; } }
  // guirlande dorée du meilleur lutin : un tour en 0,9 s
  ampoules = ampoules || [...document.querySelectorAll('#meilleur .ampoule')];
  const pas = Math.floor(now() / 300) % 3; if (pas !== image.pas) { image.pas = pas; ampoules.forEach((a, i) => a.classList.toggle('on', i % 3 === pas)); }
  images++;
  if (!VIDEO && t - t0fps > 5000) {
    etat.fps = Math.round(images * 1000 / (t - t0fps)); images = 0; t0fps = t;
    envoyer({ type: 'perf', fps: etat.fps, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0 });
    if (etat.fps < 24 && ++perfBas >= 2 && effets.qualite > 0.5 && !Q.has('qualite')) { effets.qualite = 0.5; effets.peuplerNeige(); if (scene.alleger && scene.alleger()) envoyer({ type: 'erreur', texte: 'Ordinateur lent : rendu 3D allégé (sans halo ni étalonnage)' }); }
  }
  if (!VIDEO) requestAnimationFrame(image);
}

// ---------- régie au clavier : Espace pause, N suivant, M musique, D démo
addEventListener('keydown', (e) => {
  if (e.repeat) return; const k = e.key.toLowerCase();
  if (k === ' ') { envoyer({ type: 'regie', action: 'pause' }); e.preventDefault(); }
  else if (k === 'n') envoyer({ type: 'regie', action: 'suivant' });
  else if (k === 'm') { if (!envoyer({ type: 'regie', action: 'musique' }) && sons) sons.basculerMusique(); }   // le serveur renvoie « musique_bascule » à tous les écrans
  else if (k === 'd') envoyer({ type: 'regie', action: 'demo' });
});

// ---------- enregistrement des messages (vidéo de démo : 1re passe) et rejeu image par image (2e passe)
const ENREG = Q.has('enregistrer') ? (window.__journalWS = []) : null;
class RejeuWS {   // rejoue les messages enregistrés à leur heure ; un visiteur attend que le précédent ait fini
  constructor(msgs) { this.msgs = msgs; this.i = 0; this.decal = 0; this.libre = true; this.readyState = 1; this.t0 = now(); }
  send(s) { try { if (JSON.parse(s).type === 'fini') this.libre = true; } catch {} }
  tic() {
    const t = now();
    while (this.i < this.msgs.length) {
      const e = this.msgs[this.i], te = this.t0 + e.t + this.decal; if (te > t) break;
      const bloquant = e.m.type === 'visiteur' || (e.m.type === 'parle' && e.m.attendre);
      if (bloquant && !this.libre) { this.decal += t - te; break; }
      if (bloquant) this.libre = false;
      this.i++; this.onmessage({ data: JSON.stringify(e.m) });
    }
  }
}
window.__rendreSon = async (duree) => {   // piste son de la vidéo, rendue hors ligne : WAV 16 bits en base64
  const b = await rendreJournal(sons.journal, duree), n = b.length, ch = [b.getChannelData(0), b.getChannelData(1)], buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < 2; c++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
  const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
window.__layout = () => UI.mesurer({ phase: etat.phase, webgl: etat.webgl });
let echantillon = null;
window.__echantillon3d = () => new Promise((ok) => { echantillon = ok; });
demarrer().catch((e) => { etat.erreurs.push(e.message); console.error(e); envoyer({ type: 'erreur', texte: 'démarrage : ' + e.message }); });
