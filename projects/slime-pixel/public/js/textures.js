// Sprites dessinés par programme (aucune image extérieure) pour les nuages de points de la scène.
function toile(l, h) { const c = document.createElement('canvas'); c.width = l; c.height = h; return [c, c.getContext('2d')]; }

// ---------- goutte de slime : bille translucide avec reflet (teintée par la couleur du sommet)
export function goutte() {
  const [c, g] = toile(64, 64), gr = g.createRadialGradient(32, 34, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(235,235,235,.95)'); gr.addColorStop(0.86, 'rgba(160,160,160,.85)'); gr.addColorStop(1, 'rgba(120,120,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const h = g.createRadialGradient(24, 22, 0, 24, 22, 10); h.addColorStop(0, 'rgba(255,255,255,1)'); h.addColorStop(1, 'rgba(255,255,255,0)');
  g.globalCompositeOperation = 'lighter'; g.fillStyle = h; g.fillRect(0, 0, 64, 64); return c;
}
// ---------- paillette : étoile à quatre branches (mélange additif)
export function paillette() {
  const [c, g] = toile(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 12);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(32, 2); g.quadraticCurveTo(34, 30, 62, 32); g.quadraticCurveTo(34, 34, 32, 62); g.quadraticCurveTo(30, 34, 2, 32); g.quadraticCurveTo(30, 30, 32, 2); g.fill();
  return c;
}
