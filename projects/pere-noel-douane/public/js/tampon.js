// Tampon ADMIS / REFOULÉ dessiné au canevas : lettres creuses (contour épais), double cadre arrondi, encre usée,
// et 6 à 10 éclaboussures d'encre autour. Le tampon fait 420 × 130 au centre d'un canevas 620 × 330.
const ENCRES = { admis: '#3fa34d', refoule: '#d62d30' };

export function dessinerTampon(canvas, verdict) {
  const x = canvas.getContext('2d'), W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2, w = 420, h = 130;
  const encre = ENCRES[verdict] || ENCRES.admis, mot = verdict === 'admis' ? 'ADMIS' : 'REFOULÉ';
  x.clearRect(0, 0, W, H);
  x.save();
  x.strokeStyle = encre; x.fillStyle = encre; x.lineJoin = 'round';
  // double cadre arrondi
  x.lineWidth = 9; arrondi(x, cx - w / 2 + 5, cy - h / 2 + 5, w - 10, h - 10, 22); x.stroke();
  x.lineWidth = 3.5; arrondi(x, cx - w / 2 + 17, cy - h / 2 + 17, w - 34, h - 34, 14); x.stroke();
  // lettres creuses
  let taille = 92; x.font = `${taille}px "Lilita One"`;
  while (x.measureText(mot).width > w - 74 && taille > 50) { taille -= 2; x.font = `${taille}px "Lilita One"`; }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10;
  x.strokeText(mot, cx, cy + 4);
  // encre usée (masque de grain)
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) { const px = cx - w / 2 + Math.random() * w, py = cy - h / 2 + Math.random() * h, r = Math.random() ** 3 * 3.4 + 0.4; x.globalAlpha = 0.35 + Math.random() * 0.6; x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill(); }
  for (let i = 0; i < 7; i++) { const px = cx - w / 2 + Math.random() * w, py = cy - h / 2 + Math.random() * h; x.globalAlpha = 0.25; x.beginPath(); x.ellipse(px, py, 18 + Math.random() * 30, 4 + Math.random() * 6, Math.random() * 3, 0, 6.283); x.fill(); }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  // éclaboussures d'encre autour du tampon
  const n = 6 + Math.floor(Math.random() * 5);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, d = 1.05 + Math.random() * 0.35, px = cx + Math.cos(a) * (w / 2) * d, py = cy + Math.sin(a) * (h / 2) * d * 1.15, r = 4 + Math.random() * 9;
    x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill();
    for (let j = 0; j < 3; j++) { const b = a + (Math.random() - 0.5) * 0.9, e = r + 4 + Math.random() * 16; x.beginPath(); x.arc(px + Math.cos(b) * e, py + Math.sin(b) * e, 1.2 + Math.random() * 2.6, 0, 6.283); x.fill(); }
  }
  x.restore();
}

function arrondi(x, l, t, w, h, r) {
  x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}
