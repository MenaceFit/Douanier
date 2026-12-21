// Photos des spectateurs : vraie photo de profil TikTok (via /img, le serveur la relaie) ou, en démo / sans photo,
// un portrait dessiné à partir du pseudo (toujours le même pour un même pseudo).
const cache = new Map();
const graine = (txt) => { let h = 2166136261; for (const ch of String(txt)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; }; };

const FONDS = [['#ffd166', '#ef476f'], ['#06d6a0', '#118ab2'], ['#a78bfa', '#f472b6'], ['#fca5a5', '#fb923c'], ['#7dd3fc', '#6366f1'], ['#bef264', '#22c55e'], ['#fde68a', '#f59e0b'], ['#f0abfc', '#8b5cf6']];
const PEAUX = ['#ffdbc2', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffe0bd'];
const CHEVEUX = ['#1f1a17', '#4a2f1d', '#7b4b2a', '#d6a55a', '#c0392b', '#2d3e8f', '#f3f3f3', '#ff7eb6'];

// portrait illustré (original) : fond dégradé, buste, visage, cheveux, yeux, sourire
export function portraitDessine(nom, T = 256) {
  const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d'), r = graine(nom);
  const pick = (a) => a[Math.floor(r() * a.length)], s = T / 256;
  const [f1, f2] = pick(FONDS), gr = g.createLinearGradient(0, 0, T, T); gr.addColorStop(0, f1); gr.addColorStop(1, f2);
  g.fillStyle = gr; g.fillRect(0, 0, T, T);
  g.globalAlpha = 0.18; g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(r() * T, r() * T, (20 + r() * 50) * s, 0, 7); g.fill(); } g.globalAlpha = 1;
  const peau = pick(PEAUX), chev = pick(CHEVEUX), haut = `hsl(${Math.floor(r() * 360)},70%,${40 + r() * 20}%)`;
  g.fillStyle = haut; g.beginPath(); g.ellipse(128 * s, 262 * s, 96 * s, 70 * s, 0, 0, 7); g.fill();
  g.fillStyle = peau; g.fillRect(110 * s, 160 * s, 36 * s, 40 * s);
  const long = r() < 0.45;
  if (long) { g.fillStyle = chev; g.beginPath(); g.ellipse(128 * s, 140 * s, 70 * s, 92 * s, 0, 0, 7); g.fill(); }
  g.fillStyle = peau; g.beginPath(); g.ellipse(128 * s, 118 * s, 54 * s, 64 * s, 0, 0, 7); g.fill();
  g.fillStyle = chev; g.beginPath(); g.ellipse(128 * s, 76 * s, 60 * s, 36 * s, 0, Math.PI, 0); g.fill();
  g.beginPath(); g.ellipse(128 * s, 82 * s, 58 * s, 22 * s, 0, 0, 7); g.fill();
  if (r() < 0.3) { g.fillStyle = pick(['#ef4444', '#111827', '#f8fafc', '#22c55e']); g.beginPath(); g.ellipse(128 * s, 58 * s, 64 * s, 26 * s, 0, Math.PI, 0); g.fill(); g.fillRect(70 * s, 56 * s, 116 * s, 10 * s); }
  g.fillStyle = '#1b1b1b'; for (const x of [106, 150]) { g.beginPath(); g.ellipse(x * s, 120 * s, 7 * s, 9 * s, 0, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; for (const x of [108, 152]) { g.beginPath(); g.arc(x * s, 117 * s, 2.6 * s, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,120,120,.35)'; for (const x of [92, 164]) { g.beginPath(); g.ellipse(x * s, 140 * s, 10 * s, 6 * s, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#7a2e2e'; g.lineWidth = 4 * s; g.lineCap = 'round'; g.beginPath(); g.arc(128 * s, 138 * s, 18 * s, 0.2, Math.PI - 0.2); g.stroke();
  if (r() < 0.25) { g.strokeStyle = '#111'; g.lineWidth = 4 * s; for (const x of [106, 150]) { g.beginPath(); g.arc(x * s, 120 * s, 15 * s, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(121 * s, 120 * s); g.lineTo(135 * s, 120 * s); g.stroke(); }
  return c;
}

// adresse à charger : le serveur donne déjà « /img?u=… » (il relaie la photo de TikTok) ; une adresse https brute
// est relayée de la même façon ; tout le reste (data:, blob:, chemin local) est chargé tel quel
export function adresseImage(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return '/img?u=' + encodeURIComponent(url);
  return url;
}
function chargerImage(url, ms) {
  return new Promise((ok) => {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; let fini = false;
    const t = setTimeout(() => { if (!fini) { fini = true; ok(null); } }, ms);
    im.onload = () => { if (fini) return; fini = true; clearTimeout(t);
      if (!(im.naturalWidth > 1)) return ok(null);
      (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im)); };
    im.onerror = () => { if (!fini) { fini = true; clearTimeout(t); ok(null); } };
    im.src = adresseImage(url);
  });
}

// source carrée (canvas ou image) d'un spectateur ; mise en cache par id (la promesse, pour ne charger qu'une fois
// même si la file et le tour la demandent en même temps). Photo introuvable : portrait dessiné, nouvel essai 60 s après.
export const stats = { reelles: 0, dessinees: 0 };
export function source(user, ms = 5000) {
  const cle = user.id || user.name, c = cache.get(cle);
  if (c && (c.reel || !user.avatar || Date.now() - c.t < 60000)) return c.p;
  const p = (async () => {
    const im = user.avatar ? await chargerImage(user.avatar, ms) : null;
    const e = cache.get(cle); if (e) e.reel = !!im;
    if (im) { stats.reelles++; return im; }
    stats.dessinees++; return portraitDessine(user.name || cle);
  })();
  cache.set(cle, { p, t: Date.now(), reel: false }); if (cache.size > 300) cache.delete(cache.keys().next().value);
  return p;
}

// image carrée T×T (la gelée a besoin d'un canvas carré)
export function carre(src, T = 512) {
  const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d'), w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, cote = Math.min(w, h);
  g.imageSmoothingQuality = 'high'; g.drawImage(src, (w - cote) / 2, (h - cote) / 2, cote, cote, 0, 0, T, T); return c;
}
// grande fusion : les photos des derniers passés côte à côte (3×3 ou 4×4)
export function mosaique(srcs, n, T = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d'), p = T / n;
  for (let i = 0; i < n * n; i++) g.drawImage(carre(srcs[i % srcs.length], Math.ceil(p)), (i % n) * p, Math.floor(i / n) * p, p, p); return c;
}
export function oublier(id) { cache.delete(id); }

// couleurs N×N (rognage centré, carré)
export function pixels(src, N) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, cote = Math.min(w, h);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(src, (w - cote) / 2, (h - cote) / 2, cote, cote, 0, 0, N, N);
  return g.getImageData(0, 0, N, N).data;
}

// petite vignette (file d'attente)
export function vignette(src, T = 128) {
  const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d');
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, cote = Math.min(w, h);
  g.drawImage(src, (w - cote) / 2, (h - cote) / 2, cote, cote, 0, 0, T, T);
  return c.toDataURL('image/jpeg', 0.85);
}
