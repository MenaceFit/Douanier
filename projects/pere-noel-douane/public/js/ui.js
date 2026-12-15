// Interface 2D du live (HTML par-dessus la 3D) : passeport, panneau des cadeaux, file, compteurs, classements, sous-titres.
import { anime, attendre, apres, annulerApres, now } from './horloge.js';

const $ = (s) => document.querySelector(s);
export const nombre = (n) => Math.round(+n || 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ');
export const fr = (t) => String(t ?? '').replace(/[ \t]+([!?:;»])/g, '\u00a0$1').replace(/«[ \t]+/g, '«\u00a0');   // espaces insécables de la typographie française
const echap = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function teinte(nom) { let h = 2166136261; for (const c of String(nom || '')) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 360; }
export function initiales(nom) {
  const m = String(nom || '').normalize('NFKD').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().split(/[\s._-]+/).filter(Boolean);
  return ((m[0] || '?')[0] + (m[1] ? m[1][0] : (m[0] || '')[1] || '')).toUpperCase();
}
export function avatar(el, url, nom) {
  if (!el) return; const img = el.querySelector('img'), ini = el.querySelector('.initiales');
  ini.textContent = initiales(nom); el.style.background = `hsl(${teinte(nom)} 55% 52%)`;
  el.classList.remove('photo'); img.onload = img.onerror = null;
  if (url) { img.onload = () => el.classList.add('photo'); img.onerror = () => el.classList.remove('photo'); img.src = url; } else img.removeAttribute('src');
}
// réduit la police jusqu'à ce que le texte tienne dans sa boîte
export function ajuster(el, max, min) {
  el.style.fontSize = max + 'px'; let t = max;
  while (t > min && el.scrollWidth > el.clientWidth + 1) { t -= 1; el.style.fontSize = t + 'px'; }
}

// ---------- numéro qui roule (chiffres à tambour)
export function rouleau(el, valeur, n = 5) {
  const s = String(Math.max(0, Math.round(valeur))).padStart(n, '0');
  if (el.children.length !== s.length) {
    el.innerHTML = ''; for (let i = 0; i < s.length; i++) { const d = document.createElement('span'); d.className = 'chiffre'; d.innerHTML = '<span class="colonne">' + [...'0123456789'].map((c) => `<span>${c}</span>`).join('') + '</span>'; el.appendChild(d); }
  }
  [...el.children].forEach((d, i) => { d.firstChild.style.transform = `translateY(${-(+s[i])}em)`; });
}

// ---------- compteurs VILLAGEOIS / REFOULÉS
export function compteur(id, n, pulse = false) {
  const el = $('#' + id); el.querySelector('.nb').textContent = nombre(n);
  if (pulse) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
}

// ---------- panneau des cadeaux (5 lignes, aucun appel à offrir : seulement ce que fait chaque cadeau)
const LIGNES = { lutin_chef: 'DEVENIR<br>LUTIN EN CHEF', plus_1: '+1 PLACE', en_tete: 'PASSE<br>EN TÊTE', plus_5: '+5 PLACES', avalanche: 'AVALANCHE' };
export function panneau(lignes) {
  const p = $('#panneau');
  if (p.children.length !== lignes.length) {
    p.innerHTML = lignes.map((l, i) => `<div class="ligne" data-effet="${l.effet}" style="top:${i * 77}px"><img class="icone" alt=""><span class="compte"></span><div class="lib"></div></div>`).join('');
  }
  lignes.forEach((l, i) => {
    const d = p.children[i], img = d.querySelector('.icone'), src = l.icone || `/assets/ui/cadeau_${l.effet}.png`;
    if (img.dataset.src !== src) { img.dataset.src = src; img.onerror = () => { if (img.src.indexOf('/assets/ui/') < 0) img.src = `/assets/ui/cadeau_${l.effet}.png`; }; img.src = src; }
    d.querySelector('.compte').textContent = l.compte ? nombre(l.compte) : '';
    const lib = d.querySelector('.lib'), html = LIGNES[l.effet] || echap(l.libelle);
    if (lib.innerHTML !== html) { lib.innerHTML = html; ajuster(lib, 27, 17); }
  });
}
export function eclatCadeau(effet, compte) {
  const d = document.querySelector(`#panneau .ligne[data-effet="${effet}"]`); if (!d) return null;
  if (compte != null) d.querySelector('.compte').textContent = nombre(compte);
  d.classList.remove('eclat'); void d.offsetWidth; d.classList.add('eclat');
  return { x: 659 + 44, y: 386 + d.offsetTop + 36 };
}

// ---------- file d'attente : pastilles en zigzag, la plus basse passe la première
export const posFile = (i) => ({ x: 456 + (i % 2 ? -10 : 10), y: 911 - 35.6 * i });
let resteTxt = '', resteVu = false, restePointe = false, placeFin = 0, placeMin = null;
export function file(visibles, total, pointe = false) {
  const box = $('#file'), vus = new Set();
  visibles.slice(0, 6).forEach((v, i) => {
    let el = box.querySelector(`.pil[data-id="${CSS.escape(v.id)}"]`);
    const { x, y } = posFile(i);
    if (!el) { el = document.createElement('div'); el.className = 'pil'; el.dataset.id = v.id; el.style.left = x + 'px'; el.style.top = (y - 36) + 'px'; el.style.opacity = 0; box.appendChild(el); void el.offsetWidth; }
    el.textContent = '@' + v.name; vus.add(el);
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.opacity = i === 5 ? 0.5 : 1; el.dataset.rang = i;
  });
  [...box.children].forEach((el) => { if (!vus.has(el) && !el.classList.contains('envol')) el.remove(); });
  const reste = Math.max(0, total - Math.min(6, visibles.length));
  resteVu = !!reste || !!pointe; restePointe = !!pointe;   // en pointe sans personne au-delà des 6 visibles : pas de « +0 »
  resteTxt = reste ? `${pointe ? '⚡ ' : ''}+${nombre(reste)} DANS LA FILE` : '⚡ HEURE DE POINTE';
  if (now() >= placeFin) afficherReste();   // une place annoncée reste affichée jusqu'au bout
}
function afficherReste() {
  const r = $('#file-reste'); r.classList.remove('place'); r.classList.toggle('pointe', restePointe); r.hidden = !resteVu; r.textContent = resteTxt;
}
// « @léa · 23ᵉ place » dans la pastille de la file, 2,6 s (la dernière annonce gagne)
export const ordinal = (n) => n === 1 ? '1ʳᵉ' : `${n}ᵉ`;
export function place(m, ms = 2600) {
  const r = $('#file-reste');
  r.innerHTML = `<span class="n">@${echap(m.name)}</span><span class="p">${m.cadeau ? ' ⏩ ' : ' · '}${ordinal(m.position)} place</span>`;
  r.classList.remove('pointe'); r.classList.add('place'); r.hidden = false;
  r.getAnimations().forEach((a) => a.cancel());
  anime(r, [{ transform: 'scale(.86)', opacity: 0.4 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'none' });
  placeFin = now() + ms; annulerApres(placeMin); placeMin = apres(ms, afficherReste);
}
// la pastille du bas s'envole vers la place du visiteur (400 ms)
export async function envolerPremier(id, nom, cible) {
  const box = $('#file'); let el = id && box.querySelector(`.pil[data-id="${CSS.escape(id)}"]`);
  if (!el) { el = document.createElement('div'); el.className = 'pil'; const p = posFile(0); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.textContent = '@' + nom; box.appendChild(el); }
  el.classList.add('envol'); el.style.transition = 'none';
  const x0 = parseFloat(el.style.left), y0 = parseFloat(el.style.top);
  anime(el, [{ left: x0 + 'px', top: y0 + 'px', transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
    { left: cible.x + 'px', top: cible.y + 'px', transform: 'translate(-50%,-50%) scale(1.5)', opacity: 1, background: '#fff4c2' }], 400, { easing: 'cubic-bezier(.4,0,.2,1)' });
  await attendre(400); el.remove();
}

// ---------- likes
export function likes(total, objectif) {
  const el = $('#likes'), r = objectif ? Math.min(1, total / objectif) : 0;
  el.querySelector('.remplissage').style.width = (r * 100).toFixed(2) + '%';
  el.querySelector('.texte').textContent = `❤ OBJECTIF LIKES : ${nombre(total)} / ${nombre(objectif)}`;
}

// ---------- lutin en chef, meilleur lutin, plus généreux
export function chef(c, pop = false) {
  const el = $('#chef'); el.hidden = !c; if (!c) return;
  avatar(el.querySelector('.avatar'), c.avatar, c.name); el.querySelector('.nom').textContent = '@' + c.name;
  if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}
export function meilleur(m) {
  const el = $('#meilleur'); el.hidden = !m; if (!m) return;
  avatar(el.querySelector('.avatar'), m.avatar, m.name); el.querySelector('.nom').textContent = '@' + m.name;
}
export function ampoules() {   // guirlande dorée qui court autour du cadre « meilleur lutin »
  const box = document.querySelector('#meilleur .ampoules'), W = 284, H = 175, pts = [];
  for (let i = 0; i < 14; i++) pts.push([8 + i * (W - 16) / 13, 5]);
  for (let i = 1; i <= 6; i++) pts.push([W - 5, 5 + i * (H - 10) / 7]);
  for (let i = 13; i >= 0; i--) pts.push([8 + i * (W - 16) / 13, H - 5]);
  for (let i = 6; i >= 1; i--) pts.push([5, 5 + i * (H - 10) / 7]);
  box.innerHTML = pts.map(([x, y]) => `<span class="ampoule" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px"></span>`).join('');
  return [...box.children];
}
export function top(liste) {
  const el = $('#top'); el.hidden = !liste || !liste.length; if (el.hidden) return;
  const L = el.querySelector('.lignes');
  L.innerHTML = liste.slice(0, 3).map((g, i) => `<div class="rang"><span class="n">${i + 1}</span><div class="avatar"><img alt=""><span class="initiales"></span></div><span class="nom">${echap(g.name)}</span><span class="total">${nombre(g.pieces)}</span></div>`).join('');
  [...L.children].forEach((r, i) => avatar(r.querySelector('.avatar'), liste[i].avatar, liste[i].name));
}

// ---------- notifications d'abonnés (une à la fois, 3 s)
const notifs = []; let notifEnCours = false;
export function notif(m) { notifs.push(m); if (notifs.length > 6) notifs.shift(); if (!notifEnCours) suivanteNotif(); }
async function suivanteNotif() {
  const m = notifs.shift(); if (!m) { notifEnCours = false; return; } notifEnCours = true;
  const el = $('#notif'); avatar(el.querySelector('.avatar'), m.avatar, m.name); el.querySelector('.texte').textContent = m.texte; el.hidden = false;
  anime(el, [{ opacity: 0, transform: 'translateY(14px) scale(.9)' }, { opacity: 1, transform: 'none' }], 260, { easing: 'cubic-bezier(.34,1.56,.64,1)' });
  await attendre(3000);
  await anime(el, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-10px)' }], 220).finished.catch(() => {});
  el.hidden = true; suivanteNotif();
}

// ---------- sous-titres
const st = () => document.querySelector('#sous-titre .ligne');
export function sousTitreMots(texte, msParMot = 40) {   // la raison apparaît mot à mot
  const el = st(), mots = fr(texte).split(/[ \t\n]+/).filter(Boolean);
  el.innerHTML = mots.map((m) => `<span class="mot">${echap(m)}</span>`).join(' ');
  el.style.opacity = 1; ajusterSousTitre(el);
  return (async () => { for (const s of el.querySelectorAll('.mot')) { s.classList.add('vu'); await attendre(msParMot); } })();
}
export async function sousTitreReplique(replique, chute, verdict) {   // fondu enchaîné 120 ms vers la réplique + la chute en couleur
  const el = st();
  await anime(el, [{ opacity: 1 }, { opacity: 0 }], 60).finished.catch(() => {});
  el.innerHTML = `${echap(fr(replique))} ${chute ? `<span class="chute ${verdict === 'admis' ? 'admis' : 'refoule'}">${echap(fr(chute))}</span>` : ''}`;
  ajusterSousTitre(el);
  anime(el, [{ opacity: 0 }, { opacity: 1 }], 60);
}
export function sousTitreTexte(texte) { const el = st(); el.textContent = fr(texte); ajusterSousTitre(el); anime(el, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], 160); }
export function effacerSousTitre(ms = 220) { const el = st(); return anime(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-20px)' }], ms, { easing: 'cubic-bezier(.55,0,1,.45)' }).finished.catch(() => {}); }
function ajusterSousTitre(el) {   // 2 lignes au plus : on réduit la police si besoin
  el.style.fontSize = '44px'; let t = 44;
  while (t > 30 && el.scrollHeight > 44 * 1.1 * 2 + 4) { t -= 2; el.style.fontSize = t + 'px'; }
  el.style.webkitTextStroke = Math.round(9 * t / 44) + 'px #000';
}

// ---------- mesures pour les tests : boîtes en pixels de la scène 1080 × 1920 (sans les transformations d'animation)
export function mesurer(etat) {
  const ui = $('#scene-ui'), R = ui.getBoundingClientRect(), s = R.width / 1080, out = {};
  for (const el of document.querySelectorAll('[data-layout]')) {
    const k = el.dataset.layout, cs = getComputedStyle(el);
    if (el.hidden || cs.display === 'none') { out[k] = { visible: false }; continue; }
    let x = 0, y = 0, w = el.offsetWidth, h = el.offsetHeight;
    for (let e = el; e && e !== ui; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    if (/translate\(-50%|matrix\(1, 0, 0, 1, -/.test(el.style.transform + cs.transform) && (el.classList.contains('pil') || el.id === 'pastille')) { x -= w / 2; y -= h / 2; }
    const o = { visible: cs.opacity !== '0' && !el.closest('.cachee'), x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), classes: el.className };
    if (el.childElementCount === 0 && el.textContent.trim()) {   // ligne de base du texte
      const b = document.createElement('span'); b.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; el.appendChild(b);
      o.base = Math.round((b.getBoundingClientRect().bottom - R.top) / s); b.remove();
    }
    out[k] = o;
  }
  out.pilules = [...document.querySelectorAll('#file .pil:not(.envol)')].map((p) => ({ x: Math.round(parseFloat(p.style.left)), y: Math.round(parseFloat(p.style.top)), h: p.offsetHeight, opacite: +p.style.opacity }));
  out.echelle = s; out.etat = etat;
  return out;
}
