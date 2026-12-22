// Finale MÉTAMORPHOSE : les cubes de la pierre s'envolent et sculptent une forme (initiale du pseudo, cœur, étoile, couronne, diamant, tête de
// Mochi). Une image 2D sert de gabarit ; les cubes couvrent sa surface, bombée au milieu (devant ≈ 70 %, dos ≈ 30 %).
import * as THREE from 'three';
export const FORMES = ['initiale', 'coeur', 'mochi', 'etoile', 'couronne', 'diamant'];
const T = 220;
function gabarit(nom, lettre) {
  const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d', { willReadFrequently: true }), pol = (l) => { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }; g.scale(T / 200, T / 200); g.fillStyle = '#fff'; g.lineJoin = 'round'; g.strokeStyle = '#fff';
  if (nom === 'initiale') { g.font = "190px Dela, 'Nunito', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(lettre), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, l = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, k = Math.min(184 / h, 188 / l); g.translate(100, 100); g.scale(k, k); g.fillText(lettre, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, h / 2 - m.actualBoundingBoxDescent); }
  else if (nom === 'coeur') { g.beginPath(); g.moveTo(100, 188); g.bezierCurveTo(-60, 85, 25, -25, 100, 48); g.bezierCurveTo(175, -25, 260, 85, 100, 188); g.fill(); }
  else if (nom === 'etoile') { g.lineWidth = 14; const l = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 42 : 92; l.push([100 + r * Math.cos(a), 106 + r * Math.sin(a)]); } pol(l); g.stroke(); }
  else if (nom === 'couronne') { pol([[14, 56], [56, 104], [100, 26], [144, 104], [186, 56], [168, 172], [32, 172]]); for (const [x, y] of [[14, 50], [100, 20], [186, 50]]) { g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); } }
  else if (nom === 'diamant') { pol([[52, 26], [148, 26], [192, 78], [100, 188], [8, 78]]); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 5; g.beginPath(); g.moveTo(8, 78); g.lineTo(192, 78); g.moveTo(66, 78); g.lineTo(100, 180); g.lineTo(134, 78); g.lineTo(100, 28); g.lineTo(66, 78); g.stroke(); }
  else {   // Mochi
    pol([[22, 12], [74, 44], [30, 92]]); pol([[178, 12], [126, 44], [170, 92]]); g.beginPath(); g.ellipse(100, 112, 82, 74, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const x of [68, 132]) { g.beginPath(); g.arc(x, 100, 11, 0, 7); g.fill(); } g.beginPath(); g.ellipse(100, 126, 13, 9, 0, 0, 7); g.fill(); g.lineWidth = 6; g.beginPath(); g.arc(86, 138, 14, 0.1, Math.PI * 0.95); g.stroke(); g.beginPath(); g.arc(114, 138, 14, 0.05, Math.PI * 0.9); g.stroke(); }
  return g.getImageData(0, 0, T, T).data;
}
// texture N×N : xyz = place du cube dans la forme (x droite, y haut, z vers le spectateur), w = taille du cube
export function cible(nom, lettre, N) {
  const d = gabarit(nom, lettre), plein = (x, y) => x >= 0 && y >= 0 && x < T && y < T && d[(y * T + x) * 4 + 3] > 127, dist = new Float32Array(T * T), COTE = 6.1;
  let aire = 0; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (plein(x, y)) { aire++; dist[y * T + x] = Math.min(x ? dist[y * T + x - 1] + 1 : 1, y ? dist[(y - 1) * T + x] + 1 : 1); }
  for (let y = T - 1; y >= 0; y--) for (let x = T - 1; x >= 0; x--) if (plein(x, y)) dist[y * T + x] = Math.min(dist[y * T + x], (x < T - 1 ? dist[y * T + x + 1] : 0) + 1, (y < T - 1 ? dist[(y + 1) * T + x] : 0) + 1);
  const poser = (n, face) => { const s = Math.sqrt(aire / n), l = []; for (let y = s / 2; y < T; y += s) for (let x = s / 2; x < T; x += s) { const i = Math.floor(x), j = Math.floor(y); if (!plein(i, j)) continue; const h = Math.min(1, dist[j * T + i] / (T * 0.13)), b = Math.sqrt(1 - (1 - h) ** 2); l.push([(x / T - 0.5) * COTE, (0.5 - y / T) * COTE, face * (0.16 + 0.62 * b), s / T * COTE]); } return l; };
  const nb = N * N, l = [...poser(nb * 0.7, 1), ...poser(nb * 0.3, -1)].sort((a, b) => b[1] - a[1] || a[0] - b[0]); const out = new Float32Array(nb * 4); if (!l.length) l.push([0, 0, 0, 1]);
  for (let i = 0; i < nb; i++) { const p = l[Math.min(l.length - 1, Math.floor(i * l.length / nb))]; out.set(p, i * 4); }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
