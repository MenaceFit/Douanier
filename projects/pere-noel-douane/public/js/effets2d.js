// Effets 2D par-dessus la 3D : neige (deux couches), confettis, étoiles, étincelles dorées, feux d'artifice, bouffée grise,
// vague d'avalanche. Coordonnées en pixels de la scène 1080 × 1920 ; les canevas ont la taille réelle de l'écran.
import { VITESSE } from './horloge.js';

const COULEURS = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff'];
const R = (a, b) => a + Math.random() * (b - a);

export class Effets {
  constructor(fond, avant) {
    this.c = { fond, avant }; this.x = { fond: fond.getContext('2d'), avant: avant.getContext('2d') };
    this.p = { fond: [], avant: [] }; this.s = 1; this.qualite = 1; this.surplusNeige = 0; this.vague = null; this.feux = 0; this.prochainFeu = 0;
    this.neige = { fond: [], avant: [] };
    this.peuplerNeige();
  }
  taille(s, w, h) {
    this.s = s;
    for (const k of ['fond', 'avant']) { const c = this.c[k]; c.width = Math.round(w); c.height = Math.round(h); c.style.width = w + 'px'; c.style.height = h + 'px'; }
  }
  peuplerNeige() {
    const n = Math.round(120 * this.qualite);
    this.neige.fond = Array.from({ length: Math.round(n * 0.65) }, () => this.flocon(false, true));
    this.neige.avant = Array.from({ length: Math.round(n * 0.35) }, () => this.flocon(true, true));
  }
  flocon(pres, partout) {
    return { x: R(-40, 1120), y: partout ? R(-20, 1920) : R(-120, -10), r: pres ? R(3.2, 6) : R(1.3, 3), v: pres ? R(95, 150) : R(35, 70), ph: R(0, 6.28), a: pres ? R(0.7, 0.95) : R(0.55, 0.85) };
  }

  // ---------- déclencheurs
  confettis(x, y, n = 80) {
    n = Math.round(n * (0.5 + 0.5 * this.qualite));
    for (let i = 0; i < n; i++) {
      const ang = R(-Math.PI * 0.92, -Math.PI * 0.08), v = R(520, 1150), forme = i % 3;
      this.p.avant.push({ t: 'conf', x: x + R(-30, 30), y: y + R(-20, 20), vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, rot: R(0, 6.28), vr: R(-12, 12), forme,
        coul: COULEURS[i % COULEURS.length], w: forme === 1 ? R(6, 9) : R(10, 15), h: forme === 1 ? R(18, 28) : R(8, 12), vie: 1.4 + R(-0.15, 0.25), age: 0 });
    }
  }
  etoiles(x, y, n = 14) {
    for (let i = 0; i < n; i++) {
      const ang = R(0, 6.28), v = R(120, 420);
      this.p.avant.push({ t: 'etoile', x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 120, r: R(8, 16), rot: R(0, 6.28), vr: R(-4, 4), coul: i % 2 ? '#ffd166' : '#fff6c9', vie: R(0.8, 1.2), age: 0 });
    }
  }
  etincelles(x, y, n = 26, coul = '#ffd34d') {
    for (let i = 0; i < n; i++) {
      const ang = R(0, 6.28), v = R(180, 520);
      this.p.avant.push({ t: 'etinc', x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, coul, vie: R(0.45, 0.8), age: 0, l: R(10, 22) });
    }
  }
  bouffee(x, y) {
    for (let i = 0; i < 9; i++) this.p.fond.push({ t: 'fumee', x: x + R(-40, 40), y: y + R(-20, 10), vx: R(-60, 60), vy: R(-90, -30), r: R(22, 40), vie: R(0.7, 1.0), age: 0 });
  }
  charbon(x, y) {   // petits morceaux de charbon qui tombent (2D, pour le décor fixe)
    for (let i = 0; i < 6; i++) this.p.avant.push({ t: 'charbon', x: x + R(-50, 50), y: y - R(260, 380), vx: R(-20, 20), vy: R(200, 300), r: R(9, 14), vie: 0.75, age: 0, rot: R(0, 6.28) });
  }
  avalanche(ms = 4000) { this.vague = { age: 0, duree: ms / 1000 }; this.surplusNeige = Math.max(this.surplusNeige, ms / 1000); }
  rafale(s = 3) { this.surplusNeige = Math.max(this.surplusNeige, s); }
  feuxArtifice(ms) { this.feux = Math.max(this.feux, ms / 1000); this.prochainFeu = 0; }
  fusee() {
    const x = R(150, 930), y = R(120, 560), coul = COULEURS[Math.floor(R(0, 5))], n = Math.round(46 * (0.5 + 0.5 * this.qualite));
    for (let i = 0; i < n; i++) { const ang = (i / n) * 6.28, v = R(160, 300); this.p.fond.push({ t: 'feu', x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, coul, vie: R(0.9, 1.3), age: 0 }); }
  }

  // ---------- une image
  image(dt) {
    dt = Math.min(0.05, dt) * VITESSE;
    const s = this.s;
    for (const k of ['fond', 'avant']) { const x = this.x[k]; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.c[k].width, this.c[k].height); x.setTransform(s, 0, 0, s, 0, 0); }
    // neige
    const extra = this.surplusNeige > 0 ? 2.6 : 1; this.surplusNeige = Math.max(0, this.surplusNeige - dt);
    const vent = this.surplusNeige > 0 ? 160 : 18;
    for (const k of ['fond', 'avant']) {
      const x = this.x[k], L = this.neige[k];
      if (extra > 1 && L.length < (k === 'fond' ? 78 : 42) * 2.6 * this.qualite) for (let i = 0; i < 4; i++) L.push(this.flocon(k === 'avant', false));
      if (extra === 1 && L.length > (k === 'fond' ? 78 : 42) * this.qualite) L.length = Math.max(L.length - 2, 0);
      x.fillStyle = '#fff';
      for (const f of L) {
        f.ph += dt * 1.3; f.y += f.v * dt * (extra > 1 ? 1.6 : 1); f.x += (Math.sin(f.ph) * 20 + vent) * dt;
        if (f.y > 1940 || f.x > 1130) { Object.assign(f, this.flocon(k === 'avant', false)); f.x = R(-200, 1080); }
        x.globalAlpha = f.a; x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283); x.fill();
      }
      x.globalAlpha = 1;
    }
    // feux d'artifice (nuit magique)
    if (this.feux > 0) { this.feux -= dt; this.prochainFeu -= dt; if (this.prochainFeu <= 0) { this.fusee(); this.prochainFeu = R(0.45, 0.9); } }
    // particules
    for (const k of ['fond', 'avant']) {
      const x = this.x[k], L = this.p[k];
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i]; p.age += dt; if (p.age >= p.vie) { L.splice(i, 1); continue; }
        const q = p.age / p.vie;
        if (p.t === 'conf') {
          p.vx *= 1 - 2.2 * dt; p.vy = p.vy * (1 - 2.2 * dt) + 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.globalAlpha = q > 0.75 ? (1 - q) / 0.25 : 1; x.fillStyle = p.coul;
          if (p.forme === 2) etoile(x, 0, 0, p.w * 0.75, p.w * 0.32); else x.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.rot * 1.7)), p.w, p.h * Math.abs(Math.cos(p.rot * 1.7)) + 1);
          x.restore();
        } else if (p.t === 'etoile') {
          p.vy += 300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.globalAlpha = 1 - q; x.fillStyle = p.coul; etoile(x, 0, 0, p.r * (1 - q * 0.4), p.r * 0.42); x.restore();
        } else if (p.t === 'etinc') {
          p.vx *= 1 - 3 * dt; p.vy = p.vy * (1 - 3 * dt) + 200 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          x.globalAlpha = 1 - q; x.strokeStyle = p.coul; x.lineWidth = 3; x.lineCap = 'round';
          const n = Math.hypot(p.vx, p.vy) || 1; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx / n * p.l, p.y - p.vy / n * p.l); x.stroke(); x.globalAlpha = 1;
        } else if (p.t === 'fumee') {
          p.x += p.vx * dt; p.y += p.vy * dt; const r = p.r * (1 + q * 1.4);
          x.globalAlpha = 0.55 * (1 - q); x.fillStyle = '#9aa1ad'; x.beginPath(); x.arc(p.x, p.y, r, 0, 6.283); x.fill(); x.globalAlpha = 1;
        } else if (p.t === 'feu') {
          p.vx *= 1 - 1.4 * dt; p.vy = p.vy * (1 - 1.4 * dt) + 120 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          x.globalAlpha = 1 - q; x.fillStyle = p.coul; x.beginPath(); x.arc(p.x, p.y, 3.2, 0, 6.283); x.fill();
          x.globalAlpha = (1 - q) * 0.35; x.beginPath(); x.arc(p.x, p.y, 7, 0, 6.283); x.fill(); x.globalAlpha = 1;
        } else if (p.t === 'charbon') {
          p.vy += 1800 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += 6 * dt;
          x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = '#1d1d22'; x.beginPath();
          for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283, rr = p.r * (j % 2 ? 0.8 : 1); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
          x.fill(); x.restore();
        }
      }
    }
    // vague d'avalanche : un rideau de neige qui balaie l'écran
    if (this.vague) {
      const v = this.vague; v.age += dt; const q = v.age / v.duree; if (q >= 1) { this.vague = null; return; }
      const x = this.x.avant, front = -300 + q * 2900, g = x.createLinearGradient(0, front - 420, 0, front);
      const a = q < 0.7 ? 0.82 : 0.82 * (1 - q) / 0.3;
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, `rgba(240,248,255,${a})`); g.addColorStop(1, `rgba(255,255,255,${a * 0.2})`);
      x.fillStyle = g; x.fillRect(0, front - 420, 1080, 420);
      x.fillStyle = `rgba(255,255,255,${a})`;
      for (let i = 0; i < 18; i++) { const bx = (i / 17) * 1080, by = front - 400 + Math.sin(i * 1.7 + v.age * 6) * 40; x.beginPath(); x.arc(bx, by, 60 + (i % 3) * 18, 0, 6.283); x.fill(); }
    }
  }
}

function etoile(x, cx, cy, R1, R2) {
  x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R2 : R1; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  x.closePath(); x.fill();
}
