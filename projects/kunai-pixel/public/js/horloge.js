// Horloge de la page : toutes les animations passent par ici.
//  - vitesse réglable pour les tests (?vitesse=3) ;
//  - mode « vidéo » (window.__VIDEO, posé par scripts/video_demo.js) : le temps n'avance que quand l'enregistreur
//    le demande (window.__pas), image par image ; minuteries, interpolations, animations Web et CSS suivent ce temps-là.
const q = new URLSearchParams(location.search);
export const VIDEO = !!window.__VIDEO;
export const VITESSE = VIDEO ? 1 : Math.max(0.1, Math.min(20, +q.get('vitesse') || 1));

let tv = 0;
const minuteries = [], tics = new Set(), suivies = new WeakMap();
export const now = () => (VIDEO ? tv : performance.now() * VITESSE);                     // millisecondes « du live »
export const reel = (ms) => ms / VITESSE;
export const attendre = (ms) => (VIDEO
  ? new Promise((ok) => minuteries.push({ t: tv + Math.max(0, ms), ok }))
  : new Promise((ok) => setTimeout(ok, Math.max(0, ms) / VITESSE)));
export function apres(ms, fn) { const h = { annule: false }; attendre(ms).then(() => { if (!h.annule) fn(); }); return h; }
export const annulerApres = (h) => { if (h) h.annule = true; };
export function anime(el, kf, ms, o = {}) {
  const a = el.animate(kf, { duration: ms / VITESSE, fill: 'forwards', ...o });
  if (VIDEO) { a.pause(); suivies.set(a, tv); const fin = attendre(ms).then(() => a); fin.catch(() => {}); Object.defineProperty(a, 'finished', { value: fin }); }
  return a;
}

export const E = {
  lin: (t) => t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inCubic: (t) => t ** 3,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) ** 2,
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
};

// interpolation : fn(p) avec p de 0 à 1 (après la courbe), résout à la fin
export function tween(ms, fn, ease = E.lin) {
  return new Promise((ok) => {
    const t0 = now();
    const pas = () => {
      const p = ms <= 0 ? 1 : Math.min(1, (now() - t0) / ms);
      fn(ease(p), p);
      if (p >= 1) { tics.delete(pas); ok(); return true; }
      return false;
    };
    // une seule cadence pour tout : la boucle d'images de la page appelle tic() (live) ou avancer() (vidéo)
    if (!pas()) tics.add(pas);
  });
}
export const lerp = (a, b, p) => a + (b - a) * p;
export const hasard = (a, b) => a + Math.random() * (b - a);

// ---------- mode vidéo : avancer le temps de dt millisecondes
export function synchroniserAnimations() {
  for (const a of document.getAnimations()) {
    if (!suivies.has(a)) { const c = +a.currentTime || 0; a.pause(); suivies.set(a, tv - c); }
    try { a.currentTime = Math.max(0, tv - suivies.get(a)); } catch {}
  }
}
export async function avancer(dt) {
  tv += dt;
  for (let tour = 0; tour < 20; tour++) {   // minuteries échues (dans l'ordre), puis ce qu'elles ont déclenché
    minuteries.sort((a, b) => a.t - b.t);
    const dues = []; while (minuteries.length && minuteries[0].t <= tv) dues.push(minuteries.shift());
    if (!dues.length) break;
    dues.forEach((m) => m.ok());
    await new Promise((r) => setTimeout(r, 0));
  }
  for (const f of [...tics]) f();
  await new Promise((r) => setTimeout(r, 0));
  synchroniserAnimations();
}

// live : fait avancer toutes les interpolations d'un pas, juste avant de dessiner l'image
export function tic() { for (const f of [...tics]) f(); }
