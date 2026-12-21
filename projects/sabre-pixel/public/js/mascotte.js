// Mochi : mascotte 3D originale (chien de type shiba, modélisé ici en volumes arrondis), dessinée dans le cadre en bas
// à gauche avec le même moteur que la scène. Elle respire, cligne des yeux, remue la queue, bouge les oreilles,
// regarde le plateau pendant la division, saute de joie à la révélation, sursaute à l'explosion, s'endort quand la file
// est vide. Ce n'est PAS une webcam : le cadre affiche son nom.
import * as THREE from 'three';

const ORANGE = '#df7426', ORANGE_F = '#c96a26', CREME = '#fffaf3', NOIR = '#1c1416', ROSE = '#f3aaa6', ROUGE = '#d8262f';

function fourrure(c, sheen = '#ffd9b0') {
  return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(sheen), clearcoat: 0.08 });
}
const brillant = (c, r = 0.18) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: 1, clearcoatRoughness: 0.08 });
const boule = (r, mat, sx = 1, sy = 1, sz = 1, seg = 32) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), mat); m.scale.set(sx, sy, sz); return m; };

// fond : petite pièce chaleureuse (dégradé + reflet de fenêtre), coussin rouge au sol
function fond() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  const d = g.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, '#ffd7a8'); d.addColorStop(0.55, '#f5a46b'); d.addColorStop(1, '#b8573a');
  g.fillStyle = d; g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Mascotte {
  constructor(env) {
    this.s = new THREE.Scene(); this.s.background = fond(); this.s.environment = env || null; this.s.environmentIntensity = 0.7;
    this.cam = new THREE.PerspectiveCamera(30, 340 / 360, 0.1, 50); this.cam.position.set(0, 2.15, 7.4); this.cam.lookAt(0, 1.85, 0);
    this.s.add(new THREE.HemisphereLight('#fff6e8', '#7a3b2a', 0.8));
    const cle = new THREE.DirectionalLight('#fff1dc', 2.4); cle.position.set(-3, 5, 5); this.s.add(cle);
    const contour = new THREE.DirectionalLight('#ffd0a0', 1.6); contour.position.set(3, 3, -4); this.s.add(contour);
    // coussin (zabuton) et son ombre douce
    const coussin = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.28, 48), brillant(ROUGE, 0.45)); coussin.scale.z = 0.62; coussin.position.y = 0.06; this.s.add(coussin);
    const liseré = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.05, 10, 64), brillant('#f6c445', 0.3)); liseré.rotation.x = Math.PI / 2; liseré.scale.y = 0.62; liseré.position.y = 0.2; this.s.add(liseré);
    this.construire();
    // « z » qui montent quand il dort
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.font = '900 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = '#15121b'; g.strokeText('z', 32, 34); g.fillStyle = '#ffffff'; g.fillText('z', 32, 34);
    const tz = new THREE.CanvasTexture(c); tz.colorSpace = THREE.SRGBColorSpace;
    this.zzz = [0, 1, 2].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tz, transparent: true, depthTest: false })); sp.visible = false; this.s.add(sp); return sp; });
    this.etat = 'eveil'; this.tEtat = 0; this.cligne = 0; this.prochainCligne = 1500; this.oreille = 0; this.regard = 0; this.regardCible = 0;
    this.visible = true; this.tPrec = null;
  }

  construire() {
    const O = fourrure(ORANGE), C = fourrure(CREME, '#ffffff'), N = brillant(NOIR, 0.12), R = fourrure(ROSE, '#ffe0e0');
    const chien = this.chien = new THREE.Group(); chien.position.y = 0.2; this.s.add(chien);
    // corps assis
    const corps = this.corps = new THREE.Group(); chien.add(corps);
    const tronc = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 0.55, 12, 32), O); tronc.position.set(0, 1.0, -0.05); tronc.rotation.x = -0.18; corps.add(tronc);
    const poitrail = boule(0.62, C, 0.95, 1.15, 0.6); poitrail.position.set(0, 1.0, 0.42); corps.add(poitrail);
    for (const x of [-1, 1]) {
      const cuisse = boule(0.5, O, 0.85, 0.75, 1.15); cuisse.position.set(x * 0.55, 0.42, -0.1); corps.add(cuisse);
      const piedA = boule(0.2, C, 1.2, 0.7, 1.5); piedA.position.set(x * 0.62, 0.1, 0.42); corps.add(piedA);
      const patte = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.62, 8, 20), O); patte.position.set(x * 0.3, 0.5, 0.55); corps.add(patte);
      const bas = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.18, 8, 20), C); bas.position.set(x * 0.3, 0.2, 0.57); corps.add(bas);
      const pied = boule(0.19, C, 1.1, 0.72, 1.35); pied.position.set(x * 0.3, 0.08, 0.66); corps.add(pied);
    }
    // queue enroulée sur le dos (blanc dessous)
    const queue = this.queue = new THREE.Group(); queue.position.set(0, 1.25, -0.72); corps.add(queue);
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.17, 18, 40, Math.PI * 1.55), O); anneau.rotation.set(0, Math.PI / 2, 0.4); queue.add(anneau);
    const pointe = boule(0.2, C, 1, 1, 1.1); pointe.position.set(0, 0.32, 0.12); queue.add(pointe);
    // collier rouge + clochette dorée
    const collier = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 12, 48), brillant(ROUGE, 0.35)); collier.position.set(0, 1.62, 0.12); collier.rotation.x = Math.PI / 2 - 0.25; collier.scale.set(1, 0.85, 1); corps.add(collier);
    const cloche = boule(0.11, brillant('#f6c445', 0.15)); cloche.position.set(0, 1.47, 0.6); corps.add(cloche); this.cloche = cloche;

    // tête
    const tete = this.tete = new THREE.Group(); tete.position.set(0, 2.08, 0.22); corps.add(tete);
    tete.add(boule(0.66, O, 1.12, 0.95, 1));
    for (const x of [-1, 1]) {
      const joue = boule(0.27, C, 1.05, 0.85, 0.9); joue.position.set(x * 0.3, -0.24, 0.42); tete.add(joue);
      const maro = boule(0.07, C, 1.4, 1, 0.6); maro.position.set(x * 0.22, 0.27, 0.6); tete.add(maro);   // « sourcils » clairs
      // oreille : cône aplati, intérieur rose
      const o = new THREE.Group(); o.position.set(x * 0.4, 0.5, 0.02); o.rotation.z = -x * 0.32; tete.add(o);
      const ext = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.55, 24), O); ext.scale.z = 0.55; ext.position.y = 0.2; o.add(ext);
      const int = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 20), R); int.scale.z = 0.4; int.position.set(0, 0.16, 0.07); o.add(int);
      (x < 0 ? (this.oreilleG = o) : (this.oreilleD = o));
    }
    // bandeau (hachimaki) rouge à pastille dorée, noué derrière
    const tissu = brillant('#d8141f', 0.5), bandeau = new THREE.Mesh(new THREE.CylinderGeometry(0.665, 0.70, 0.15, 48, 1, true), tissu); tissu.side = THREE.DoubleSide; bandeau.scale.set(1.09, 1, 0.98); bandeau.position.set(0, 0.36, 0); bandeau.rotation.x = -0.16; bandeau.scale.x = 1.0; bandeau.scale.z = 0.93; tete.add(bandeau);
    const pastille = boule(0.085, brillant('#ffc83d', 0.15), 1, 1, 0.35); pastille.position.set(0, 0.42, 0.655); tete.add(pastille);
    for (const x of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.5, 0.025), tissu); p.position.set(0.72 + x * 0.05, 0.14, -0.25 + x * 0.06); p.rotation.set(0, 0.5, 0.45 + x * 0.22); tete.add(p); }
    const museau = boule(0.31, C, 1.1, 0.78, 1.05); museau.position.set(0, -0.19, 0.6); tete.add(museau);
    const nez = boule(0.1, N, 1.35, 0.95, 0.9); nez.position.set(0, -0.08, 0.96); tete.add(nez);
    // bouche en « w » (deux petits arcs) et langue (joie)
    const levre = new THREE.MeshStandardMaterial({ color: '#3a2326', roughness: 0.6 });
    for (const x of [-1, 1]) { const a = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 6, 16, Math.PI), levre); a.position.set(x * 0.075, -0.28, 0.9); a.rotation.set(0.25, 0, Math.PI); tete.add(a); }
    const langue = this.langue = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.08, 6, 14), brillant('#ff6f86', 0.3)); langue.position.set(0, -0.38, 0.86); langue.rotation.x = 0.5; langue.visible = false; tete.add(langue);
    // yeux brillants (reflet blanc) ; les yeux « contents » (arcs ^ ^) remplacent les yeux ouverts pendant la joie et le dodo
    this.yeux = []; this.yeuxContents = [];
    const blanc = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const x of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(x * 0.26, 0.07, 0.6); tete.add(g);
      g.add(boule(0.088, N, 1, 1.15, 0.8, 20));
      const reflet = boule(0.028, blanc, 1, 1, 1, 10); reflet.position.set(x * -0.02 + 0.02, 0.04, 0.07); g.add(reflet);
      this.yeux.push(g);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 16, Math.PI), levre); arc.position.set(x * 0.26, 0.05, 0.66); arc.visible = false; tete.add(arc); this.yeuxContents.push(arc);
    }
    this.chien.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  }

  // ---------- réactions (appelées par la page)
  // fige(etat) : garde un état (captures de contrôle) ; fige(null) rend la main
  fige(e) { this.figé = null; this.etat = 'eveil'; if (e === 'dodo') this.dormir(true); else if (e === 'joie') this.joie(); else if (e === 'surprise') this.surprise(); else if (e) this.etat = e; this.figé = e; }
  joie() { if (this.figé) return; this.etat = 'joie'; this.tEtat = this.t || 0; }
  surprise() { if (this.figé) return; if (this.etat !== 'joie') { this.etat = 'surprise'; this.tEtat = this.t || 0; } }
  dormir(oui) { if (this.figé) return; if (oui) { if (this.etat !== 'dodo') { this.etat = 'dodo'; this.tEtat = this.t || 0; } } else if (this.etat === 'dodo') { this.etat = 'eveil'; this.tEtat = this.t || 0; } }
  regarder(v) { this.regardCible = v; }   // 0 = toi, 1 = le plateau (à droite, en haut)
  coucou() { this.oreille = 1; this.remue = (this.t || 0) + 900; }

  maj(t) {
    this.t = t; const dt = Math.min(0.05, (t - (this.tPrec ?? t)) / 1000); this.tPrec = t;
    const e = (t - this.tEtat) / 1000, st = this.etat;
    // états à durée limitée
    if (this.figé) this.tEtat = t - (this.figé === 'surprise' ? 175 : this.figé === 'joie' ? 230 : 0);
    if (st === 'joie' && e > 1.4) { this.etat = 'eveil'; this.tEtat = t; }
    if (st === 'surprise' && e > 0.7) { this.etat = 'eveil'; this.tEtat = t; }
    const dodo = st === 'dodo', joie = st === 'joie', surprise = st === 'surprise';
    // respiration
    const souffle = Math.sin(t / (dodo ? 900 : 520));
    this.corps.scale.set(1 + souffle * 0.012, 1 + souffle * (dodo ? 0.03 : 0.018), 1);
    // sauts
    let y = 0.2;
    if (joie) y += Math.abs(Math.sin(e * Math.PI * 2.2)) * 0.55 * Math.max(0, 1 - e / 1.4);
    if (surprise) y += Math.sin(Math.min(1, e / 0.35) * Math.PI) * 0.3;
    this.chien.position.y = y;
    // tête : regard vers le plateau, petite inclinaison curieuse, tête posée quand il dort
    this.regard += (this.regardCible - this.regard) * Math.min(1, dt * 4);
    const cur = Math.sin(t / 2300) * 0.12;
    this.tete.rotation.set(dodo ? 0.28 : -this.regard * 0.18 + Math.sin(t / 1700) * 0.03, this.regard * 0.4 + (dodo ? 0.2 : 0), dodo ? 0.32 : cur * (1 - this.regard * 0.5));
    this.tete.position.y = 2.08 + (dodo ? -0.12 : 0) + souffle * 0.01;
    this.chien.rotation.y = Math.sin(t / 3100) * 0.08 + this.regard * 0.12;
    // queue : remue (vite si content)
    const rapide = joie || (this.remue && t < this.remue);
    const amp = dodo ? 0.04 : rapide ? 0.55 : 0.18, vit = rapide ? 55 : 160;
    this.queue.rotation.z = Math.sin(t / vit) * amp;
    // oreilles : dressées (surprise), en arrière (joie), tombantes (dodo), petits frémissements
    this.oreille = Math.max(0, this.oreille - dt * 2);
    const fr = Math.sin(t / 90) * this.oreille * 0.15 + (Math.sin(t / 4100) > 0.97 ? Math.sin(t / 50) * 0.1 : 0);
    const base = dodo ? 0.35 : joie ? 0.22 : surprise ? -0.12 : 0;
    this.oreilleG.rotation.x = base + fr; this.oreilleD.rotation.x = base - fr * 0.7;
    // yeux : clignement, ou yeux contents ^ ^
    if (!dodo && t > this.prochainCligne) { this.cligne = t; this.prochainCligne = t + 1800 + Math.random() * 3200; }
    const ferme = Math.max(0, 1 - Math.abs(t - this.cligne - 70) / 70);
    const contents = joie || dodo;
    this.yeux.forEach((g) => { g.visible = !contents; g.scale.y = 1 - ferme * 0.9; g.scale.x = surprise ? 1.25 : 1; });
    this.yeuxContents.forEach((a) => { a.visible = contents; a.rotation.z = dodo ? Math.PI : 0; });
    this.langue.visible = joie;
    this.zzz.forEach((sp, i) => { const k = ((t / 2400) + i / 3) % 1; sp.visible = dodo; sp.position.set(0.75 + k * 0.7 + Math.sin(k * 6 + i) * 0.1, 2.5 + k * 1.3, 0.6); sp.scale.setScalar(0.28 + k * 0.32); sp.material.opacity = Math.min(1, k * 4) * (1 - k); });
    this.cloche.position.x = Math.sin(t / 140) * (joie ? 0.06 : 0.015);
  }

  // dessin dans le cadre : x, y, l, h en pixels du canevas (origine en bas à gauche pour WebGL)
  rendre(r, t, x, y, l, h) {
    if (!this.visible) return;
    this.maj(t);
    const expo = r.toneMappingExposure, ombres = r.shadowMap.enabled, tm = r.toneMapping;
    r.toneMappingExposure = 1.12; r.shadowMap.enabled = false; r.toneMapping = THREE.NeutralToneMapping;   // couleurs franches
    r.setScissorTest(true); r.setViewport(x, y, l, h); r.setScissor(x, y, l, h);
    r.render(this.s, this.cam);
    r.setScissorTest(false); const s = r.getSize(new THREE.Vector2()); r.setViewport(0, 0, s.x, s.y);
    r.toneMappingExposure = expo; r.shadowMap.enabled = ombres; r.toneMapping = tm;
  }
}
