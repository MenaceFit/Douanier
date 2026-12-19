// Textures dessinées par programme (aucune image extérieure) : fonds des trois thèmes et matières des plateaux.
// Tout est original : tatami et planche en bois (dojo), laque rouge et pétales (sakura), ardoise et lanternes (nuit).
const graine = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
function toile(l, h) { const c = document.createElement('canvas'); c.width = l; c.height = h; return [c, c.getContext('2d')]; }

// ---------- dojo : sol en tatamis (paille tressée, bordures vert sombre)
export function tatami() {
  const [c, g] = toile(2048, 2048), r = graine(11);
  g.fillStyle = '#b9a46c'; g.fillRect(0, 0, 2048, 2048);
  const tapis = [[0, 0, 1024, 2048, 'v'], [1024, 0, 1024, 1024, 'h'], [1024, 1024, 1024, 1024, 'h']];
  for (const [x, y, l, h, sens] of tapis) {
    // brins de paille
    const n = sens === 'v' ? l / 7 : h / 7;
    for (let i = 0; i < n; i++) {
      const v = 150 + r() * 45, tint = `rgb(${v + 22},${v + 8},${v * 0.55})`;
      g.fillStyle = tint;
      if (sens === 'v') g.fillRect(x + i * 7, y, 6, h); else g.fillRect(x, y + i * 7, l, 6);
    }
    // trame : petites coutures régulières
    g.globalAlpha = 0.18; g.fillStyle = '#5a4a24';
    for (let k = 0; k < (sens === 'v' ? h : l); k += 22) { if (sens === 'v') g.fillRect(x, y + k, l, 2); else g.fillRect(x + k, y, 2, h); }
    g.globalAlpha = 1;
    // bordure (heri)
    g.fillStyle = '#20352a'; const b = 34;
    if (sens === 'v') { g.fillRect(x, y, b, h); g.fillRect(x + l - b, y, b, h); } else { g.fillRect(x, y, l, b); g.fillRect(x, y + h - b, l, b); }
    g.fillStyle = 'rgba(255,240,200,.25)';
    if (sens === 'v') { g.fillRect(x + 6, y, 3, h); g.fillRect(x + l - b + 6, y, 3, h); } else { g.fillRect(x, y + 6, l, 3); g.fillRect(x, y + h - b + 6, l, 3); }
  }
  return c;
}

// ---------- bois clair (planche à découper du dojo)
export function bois(teinte = [214, 176, 122], s = 3) {
  const [c, g] = toile(1024, 1024), r = graine(s);
  const [R, V, B] = teinte;
  g.fillStyle = `rgb(${R},${V},${B})`; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) {
    const y = r() * 1024, a = 0.05 + r() * 0.12, ep = 1 + r() * 4, d = r() * 40;
    g.strokeStyle = `rgba(${R * 0.55},${V * 0.45},${B * 0.35},${a})`; g.lineWidth = ep; g.beginPath();
    for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x / 140 + d) * 10 + Math.sin(x / 37 + d) * 2);
    g.stroke();
  }
  for (let i = 0; i < 6; i++) {   // nœuds
    const x = r() * 1024, y = r() * 1024, rr = 10 + r() * 18;
    const gr = g.createRadialGradient(x, y, 1, x, y, rr * 2.4); gr.addColorStop(0, `rgba(${R * 0.4},${V * 0.3},${B * 0.2},.55)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rr * 2.4, rr, 0, 0, 7); g.fill();
  }
  return c;
}

// ---------- sakura : laque rouge profonde, reflets doux, pétales posés
export function laque() {
  const [c, g] = toile(2048, 2048), r = graine(5);
  const gr = g.createRadialGradient(1024, 900, 100, 1024, 1024, 1500); gr.addColorStop(0, '#d23a5f'); gr.addColorStop(0.55, '#a01843'); gr.addColorStop(1, '#5c0b28');
  g.fillStyle = gr; g.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 70; i++) {   // bokeh
    const x = r() * 2048, y = r() * 2048, rr = 20 + r() * 90, gb = g.createRadialGradient(x, y, 0, x, y, rr);
    gb.addColorStop(0, `rgba(255,${190 + r() * 50},${210 + r() * 40},${0.10 + r() * 0.18})`); gb.addColorStop(1, 'rgba(255,200,220,0)');
    g.fillStyle = gb; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
  }
  for (let i = 0; i < 900; i++) petale(g, r() * 2048, r() * 2048, 9 + r() * 16, r() * 6.3, `rgba(255,${200 + r() * 40},${215 + r() * 30},${0.55 + r() * 0.4})`);
  return c;
}
export function petale(g, x, y, t, a, coul) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = coul; g.beginPath();
  g.moveTo(0, -t); g.bezierCurveTo(t * 0.9, -t * 0.6, t * 0.7, t * 0.7, 0, t); g.bezierCurveTo(-t * 0.7, t * 0.7, -t * 0.9, -t * 0.6, -t * 0.12, -t * 0.82);
  g.lineTo(0, -t * 0.62); g.closePath(); g.fill(); g.restore();
}
export function petaleSprite() {
  const [c, g] = toile(128, 128);
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#fff4f8'); gr.addColorStop(1, '#ff9fc2');
  petale(g, 64, 64, 54, 0, gr); return c;
}

// ---------- nuit : dalles d'ardoise, joints dorés, halos de lanternes
export function ardoise() {
  const [c, g] = toile(2048, 2048), r = graine(9);
  g.fillStyle = '#1b2433'; g.fillRect(0, 0, 2048, 2048);
  const T = 256;
  for (let y = 0; y < 2048; y += T) for (let x = 0; x < 2048; x += T) {
    const v = 30 + r() * 16; g.fillStyle = `rgb(${v * 0.8},${v * 0.95},${v * 1.35})`; g.fillRect(x + 4, y + 4, T - 8, T - 8);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${150 + r() * 60},${170 + r() * 60},${210},${r() * 0.05})`; g.fillRect(x + r() * T, y + r() * T, 2 + r() * 30, 1 + r() * 3); }
  }
  g.strokeStyle = 'rgba(214,170,80,.55)'; g.lineWidth = 3;
  for (let k = 0; k <= 2048; k += T) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 2048); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(2048, k); g.stroke(); }
  for (const [x, y] of [[330, 420], [1720, 380], [260, 1660], [1780, 1700]]) {
    const gb = g.createRadialGradient(x, y, 0, x, y, 520); gb.addColorStop(0, 'rgba(255,170,80,.55)'); gb.addColorStop(0.4, 'rgba(255,120,50,.18)'); gb.addColorStop(1, 'rgba(255,120,50,0)');
    g.fillStyle = gb; g.fillRect(x - 520, y - 520, 1040, 1040);
  }
  return c;
}
export function pierre() {
  const [c, g] = toile(1024, 1024), r = graine(4);
  g.fillStyle = '#4a515c'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5000; i++) { const v = 60 + r() * 60; g.fillStyle = `rgba(${v},${v + 4},${v + 12},${0.08 + r() * 0.12})`; g.fillRect(r() * 1024, r() * 1024, 1 + r() * 6, 1 + r() * 6); }
  return c;
}

// ---------- reflet doux pour le sillage du kunai (dégradé blanc → transparent)
export function sillage() {
  const [c, g] = toile(256, 16), gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,.9)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 16); return c;
}
export function etincelle() {
  const [c, g] = toile(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,236,170,.9)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
}
