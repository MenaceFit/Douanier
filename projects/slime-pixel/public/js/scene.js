// Scène 3D du Slime Pixel (Three.js) : fond de l'atelier, plateau, slimes de la photo, gouttes, paillettes, éclaboussure.
// Un gros slime (la photo entière, couleur moyenne) tombe sur le plateau puis se divise passe après passe en slimes
// de plus en plus petits, jusqu'à révéler la photo ; il se gonfle puis éclate.
// Le déroulé d'un tour est ici ; main.js s'occupe des textes et des sons grâce aux rappels
// (surPose, surCompte, surDivision, surTic, surDivisions, surFinPasse, surRevele, surPaillettes, surCharge, surExplosion).
//
// Performances : toutes les cases sont des instances d'une seule géométrie (trois niveaux de détail selon leur nombre),
// la gélatine est un MeshPhysicalMaterial sans transmission (pas de passe de rendu en plus), les gouttes et paillettes
// sont des nuages de points. Aucune simulation physique par case : tout est calculé à partir du front de division.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { tween, attendre, E, lerp } from './horloge.js';
import * as TX from './textures.js';
import { Mascotte } from './mascotte.js';

const W = 7.4;                 // côté de la photo sur le plateau (unités 3D)
const MAX = 200 * 200;          // cases au plus (200×200)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// paillettes : couleurs bonbon (linéaires, un peu au-dessus de 1 pour briller avec le mélange additif)
const PAILLETTES = ['#ff5fa2', '#b36bff', '#4fe3c1', '#ffd84f', '#6fc8ff', '#ffffff'].map((c) => new THREE.Color(c).multiplyScalar(1.4));

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.r.setPixelRatio(1); this.r.setSize(1080, 1920, false);
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.s = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(34, 1080 / 1920, 0.1, 200);
    this.camBase = new THREE.Vector3(0, 31, 21); this.cible = new THREE.Vector3(0, 0, 0.2);
    this.cam.position.copy(this.camBase); this.cam.lookAt(this.cible);
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.s.environment = this.env; this.s.environmentIntensity = 0.7;
    this.secousse = 0; this.zoom = 0; this.rappels = {};
    // gélatine globale : g.s = écrasement (1 = repos, < 1 aplati, > 1 étiré), g.y = hauteur au-dessus du plateau,
    // g.l = largeur imposée (null : déduite de l'écrasement, à volume constant)
    this.gel = { s: 1, y: 0, l: null };
    this.lumieres(); this.fonds(); this.slimes(); this.attenteBlob(); this.particules(); this.saupoudreuse();
    this.etat = { grille: null, front: null };
  }
  on(nom, f) { this.rappels[nom] = f; }
  emettre(nom, ...a) { const f = this.rappels[nom]; if (f) f(...a); }
  get gpu() { try { const gl = this.r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'WebGL'; } catch { return 'WebGL'; } }

  lumieres() {
    this.s.add(new THREE.HemisphereLight('#fff2fb', '#40305a', 0.85));
    const d = this.soleil = new THREE.DirectionalLight('#fff3f6', 2.5); d.position.set(-6, 16, 8); d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); d.shadow.bias = -0.0004; d.shadow.normalBias = 0.02;
    this.s.add(d, d.target);
    // contre-jour froid : liseré brillant sur l'arrière des slimes (effet gelée)
    const c = new THREE.DirectionalLight('#d8e6ff', 1.1); c.position.set(7, 7, -8); this.s.add(c);
  }

  // ---------- trois ateliers rendus dans Blender (blender/construire_atelier.py, même caméra que celle-ci) :
  // l'image fait le fond, la scène temps réel se pose dessus ; des plans « ombre seule » posent les ombres
  // temps réel sur le plateau (y 0) et la table (y −0,62).
  fonds() {
    const ch = new THREE.TextureLoader();
    const reglage = [
      { nom: 'bonbon', expo: 1.0, soleil: '#fff3f6', fort: 2.5, ombre: 0.3 },
      { nom: 'menthe', expo: 1.0, soleil: '#f4fff9', fort: 2.5, ombre: 0.28 },
      { nom: 'nuit', expo: 0.95, soleil: '#ffd9f0', fort: 2.3, ombre: 0.4 },
    ];
    this.themes = reglage.map((r, i) => ({ ...r, tex: null, i }));
    this.chargement = Promise.all(this.themes.map((t) => new Promise((ok) => ch.load(`/assets/fonds/atelier_${t.i}.jpg`, (x) => { x.colorSpace = THREE.SRGBColorSpace; t.tex = x; if (this.iTheme === t.i) this.s.background = x; ok(); }, undefined, () => ok()))));
    this.ombreMat = new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false });
    const plan = (l, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, l), this.ombreMat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; this.s.add(m); return m; };
    plan(9.3, 0.002); plan(60, -0.62);
    this.niveau = 2; this.theme(0);
  }
  // qualité : 2 = complète, 1 = ombres allégées et gélatine simplifiée, 0 = sans ombres
  qualite(n) {
    n = Math.max(0, Math.min(2, n)); if (n === this.niveau) return; this.niveau = n;
    this.basse = n < 2;
    const sh = n === 2 ? 2048 : 1024;
    if (this.soleil.shadow.mapSize.x !== sh) { this.soleil.shadow.mapSize.set(sh, sh); if (this.soleil.shadow.map) { this.soleil.shadow.map.dispose(); this.soleil.shadow.map = null; } }
    this.r.shadowMap.enabled = n > 0;
    this.lods.forEach((m, k) => { m.material = this.basse || k === 2 ? this.matSimple : this.matGel; });
    this.s.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }
  qualiteBasse() { this.qualite(0); }
  theme(i) {
    const t = this.themes[this.iTheme = i % this.themes.length];
    this.s.background = t.tex || new THREE.Color('#f7a8cf');
    this.r.toneMappingExposure = t.expo; this.soleil.color.set(t.soleil); this.soleil.intensity = t.fort; this.ombreMat.opacity = t.ombre;
  }

  // ---------- slimes : trois niveaux de détail selon leur nombre. Coins très arrondis = petites gelées bombées.
  slimes() {
    // gélatine : vernis épais (clearcoat), reflet doux (sheen) ; pas de transmission (elle coûterait une passe de rendu)
    this.matGel = new THREE.MeshPhysicalMaterial({ roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.5, sheenRoughness: 0.35, sheenColor: '#ffffff', envMapIntensity: 1.15 });
    this.matSimple = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0, envMapIntensity: 1.2 });
    const geos = [new RoundedBoxGeometry(1, 1, 1, 4, 0.42), new RoundedBoxGeometry(1, 1, 1, 2, 0.36), new RoundedBoxGeometry(1, 1, 1, 1, 0.3)];
    const capas = [1600, 12000, MAX];
    this.lods = geos.map((g, k) => {
      const m = new THREE.InstancedMesh(g, k === 2 ? this.matSimple : this.matGel, capas[k]); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capas[k] * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.castShadow = k < 2; m.receiveShadow = true; m.frustumCulled = false; this.s.add(m); return m;
    });
    this.cases = new Float32Array(MAX * 8);   // par case : x, z, sx, sz, h, r, g, b
    this.nCases = 0;
  }
  lodPour(n) { return this.basse ? (n <= 300 ? 0 : n <= 3000 ? 1 : 2) : (n <= 1600 ? 0 : n <= 12000 ? 1 : 2); }

  // ---------- attente (personne dans la file) : un slime rose respire et rebondit sur le plateau vide
  attenteBlob() {
    const m = this.blob = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 6, 0.48), new THREE.MeshPhysicalMaterial({ color: '#ff6fae', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.6, sheenColor: '#ffd1ea', envMapIntensity: 1.2 }));
    m.castShadow = true; m.visible = false; this.s.add(m); this.tAttente = -1e9;
  }
  attente(t) {
    const b = this.blob, cycle = (t % 1500) / 1500;   // un rebond toutes les 1,5 s
    let s, y;
    if (cycle < 0.45) { const u = cycle / 0.45; y = 1.6 * Math.sin(Math.PI * u); s = 1 + 0.18 * Math.sin(Math.PI * u); }          // saut, étiré
    else { const u = (cycle - 0.45) / 0.55; y = 0; s = 1 - 0.32 * Math.exp(-5 * u) * Math.cos(u * 14); }                           // atterrissage, gigote
    const L = 3.1, H = 2.0;
    b.scale.set(L / Math.sqrt(s), H * s, L / Math.sqrt(s)); b.position.set(Math.sin(t / 1700) * 0.3, y + (H * s) / 2 + 0.01, 0.2); b.rotation.y = Math.sin(t / 2100) * 0.25;
    b.visible = true; this.tAttente = t;
    if (cycle > 0.45 && this.cycleVu !== Math.floor(t / 1500)) { this.cycleVu = Math.floor(t / 1500); for (let k = 0; k < 10; k++) this.goutte(b.position.x + (Math.random() - 0.5) * 2.6, 0.3, (Math.random() - 0.5) * 2.6, 1, 0.43, 0.68, 2.2, 0.8); }
  }

  // ---------- gouttes (division, éclaboussure : couleurs de la photo)
  particules() {
    const n = this.nGo = 2200;
    this.goPos = new Float32Array(n * 3).fill(-50); this.goVel = new Float32Array(n * 3); this.goVie = new Float32Array(n); this.goCol = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.goPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.goCol, 3));
    this.gouttes = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.42, map: new THREE.CanvasTexture(TX.goutte()), vertexColors: true, transparent: true, alphaTest: 0.25, depthWrite: true }));
    this.gouttes.frustumCulled = false; this.s.add(this.gouttes); this.iGo = 0;
  }
  goutte(x, y, z, r, g, b, force = 3, vie = 0.7) {
    const i = this.iGo = (this.iGo + 1) % this.nGo, a = Math.random() * 6.283, v = force * (0.35 + Math.random());
    this.goPos.set([x, y, z], i * 3); this.goVel.set([Math.cos(a) * v, 2.5 + Math.random() * force * 1.5, Math.sin(a) * v], i * 3);
    this.goCol.set([r, g, b], i * 3); this.goVie[i] = vie * (0.6 + Math.random() * 0.6);
  }

  // ---------- saupoudreuse à paillettes (Blender, assets/3d/saupoudreuse.glb) et paillettes
  saupoudreuse() {
    const g = this.pot = new THREE.Group(); g.visible = false; this.s.add(g);
    const charge = new Promise((ok) => new GLTFLoader().load('/assets/3d/saupoudreuse.glb', (gl) => {
      gl.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = true;
        // verre : la transmission de Blender ne rend rien de lisible ici → verre clair simple, brillant
        if (o.material && o.material.name === 'verre') o.material = new THREE.MeshPhysicalMaterial({ color: '#f3eaff', roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
        if (o.material && o.material.name === 'paillettes') o.renderOrder = -1; });
      gl.scene.scale.setScalar(2.1); g.add(gl.scene); ok();
    }, undefined, () => ok()));
    this.chargement = Promise.all([this.chargement, charge]);
    const n = this.nPa = 420; this.paPos = new Float32Array(n * 3).fill(-50); this.paVel = new Float32Array(n * 3); this.paVie = new Float32Array(n); this.paCol = new Float32Array(n * 3); this.iPa = 0;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.paPos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.paCol, 3));
    this.paillettes = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.26, map: new THREE.CanvasTexture(TX.paillette()), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.paillettes.frustumCulled = false; this.s.add(this.paillettes);
  }
  // la saupoudreuse arrive au-dessus de la photo, se secoue trois fois, repart (sans bloquer le tour)
  saupoudrer(ms) {
    const g = this.pot; if (!g.children.length) return; g.visible = true;
    const de = new THREE.Vector3(7.5, 9, 3.5), au = new THREE.Vector3(3.3, 4.6, -1.2), bec = new THREE.Vector3();
    tween(ms, (e, p) => {
      const entree = Math.min(1, p / 0.25), sortie = Math.max(0, (p - 0.8) / 0.2), sec = p > 0.25 && p < 0.8 ? Math.sin((p - 0.25) / 0.55 * Math.PI * 6) : 0;
      g.position.lerpVectors(de, au, E.outBack(entree)).lerp(de, sortie * sortie);
      g.position.y += sec * 0.35; g.position.x += sec * 0.12;
      g.rotation.set(-0.5, 0.3, 2.1 + sec * 0.25 - (1 - entree) * 1.2);
      if (p > 0.25 && p < 0.8 && sec < -0.2) {          // à chaque secousse vers le bas : une pincée de paillettes
        bec.set(0, 1.45 * 2.1, 0).applyEuler(g.rotation).add(g.position);
        for (let k = 0; k < 26; k++) { const i = this.iPa = (this.iPa + 1) % this.nPa, c = PAILLETTES[(Math.random() * PAILLETTES.length) | 0];
          this.paPos.set([bec.x + (Math.random() - 0.5) * 0.3, bec.y, bec.z + (Math.random() - 0.5) * 0.3], i * 3);
          this.paVel.set([-1.4 + (Math.random() - 0.5) * 3.4, -1 - Math.random() * 2, 0.8 + (Math.random() - 0.5) * 3.4], i * 3);
          this.paCol.set([c.r, c.g, c.b], i * 3); this.paVie[i] = 1.7; }
        this.paillettes.geometry.attributes.color.needsUpdate = true;
      }
    }).then(() => { g.visible = false; });
    this.emettre('surPaillettes');
  }

  // ---------- image du tour
  // couleurs : Uint8ClampedArray taille×taille×4 (sRGB) ; on prépare une table de sommes pour moyenner un rectangle en O(1)
  preparer(couleurs, taille) {
    const N = taille, S = new Float64Array((N + 1) * (N + 1) * 3), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const p = (y * N + x) * 4, o = ((y + 1) * (N + 1) + x + 1) * 3, a = (y * (N + 1) + x + 1) * 3, b = ((y + 1) * (N + 1) + x) * 3, c = (y * (N + 1) + x) * 3;
      for (let k = 0; k < 3; k++) S[o + k] = lin(couleurs[p + k]) + S[a + k] + S[b + k] - S[c + k];
    }
    this.etat = { N, S, grille: [1, 1], front: null };
  }
  moyenne(u0, u1, v0, v1, out, o) {
    const { N, S } = this.etat, n = (u1 - u0) * (v1 - v0), L = N + 1;
    for (let k = 0; k < 3; k++) out[o + k] = (S[(v1 * L + u1) * 3 + k] - S[(v0 * L + u1) * 3 + k] - S[(v1 * L + u0) * 3 + k] + S[(v0 * L + u0) * 3 + k]) / n;
  }
  bords(n) { const N = this.etat.N, e = new Int32Array(n + 1); for (let i = 0; i <= n; i++) e[i] = Math.round((i * N) / n); return e; }
  // reconstruit la liste des cases : grille « avant » d'un côté du front, grille « après » de l'autre.
  // Juste derrière le front, les slimes qui viennent de se séparer gigotent : une oscillation amortie dans l'espace
  // (étirés en hauteur au ras du front, puis aplatis, puis au repos), à volume constant (plus haut = plus étroit).
  construire() {
    const { N, grille, front } = this.etat, C = this.cases; let n = 0;
    const ajout = (u0, u1, v0, v1, neuf, dist) => {
      if (u1 <= u0 || v1 <= v0) return;
      const o = n * 8, cx = ((u1 - u0) / N) * W, cz = ((v1 - v0) / N) * W;
      C[o] = -W / 2 + ((u0 + u1) / 2 / N) * W; C[o + 1] = -W / 2 + ((v0 + v1) / 2 / N) * W;
      const gap = Math.min(cx, cz) * 0.09 + 0.006; let sx = Math.max(0.004, cx - gap), sz = Math.max(0.004, cz - gap);
      // hauteur : un gros slime est bombé (moins haut que large), les petits sont presque des billes
      let h = clamp(Math.min(cx, cz) * 0.5, 0.035, 1.25);
      if (neuf) { const k = dist / 0.85, s = 1 + 0.62 * Math.cos(Math.PI * 1.6 * k) * Math.exp(-1.9 * k); h *= s; const l = 1 / Math.sqrt(s); sx *= l; sz *= l; }
      C[o + 2] = sx; C[o + 3] = sz; C[o + 4] = h;
      this.moyenne(u0, u1, v0, v1, C, o + 5); n++;
    };
    if (!front) {
      const ex = this.bords(grille[0]), ey = this.bords(grille[1]);
      for (let j = 0; j < grille[1]; j++) for (let i = 0; i < grille[0]; i++) ajout(ex[i], ex[i + 1], ey[j], ey[j + 1], false, 9);
    } else {
      const { axe, de, vers, p, sens } = front;   // axe 0 : divisions verticales (colonnes) ; p : position du front, en pixels
      const avant = this.bords(de), apres = this.bords(vers), autre = this.bords(grille[1 - axe]), nAutre = grille[1 - axe];
      const rect = (a0, a1, b0, b1, neuf, d) => (axe === 0 ? ajout(a0, a1, b0, b1, neuf, d) : ajout(b0, b1, a0, a1, neuf, d));
      const pxW = W / N;
      if (sens > 0) {
        let k = 0; while (k < vers && apres[k + 1] <= p) k++;
        const L = apres[k];
        for (let i = 0; i < k; i++) for (let j = 0; j < nAutre; j++) rect(apres[i], apres[i + 1], autre[j], autre[j + 1], true, (p - (apres[i] + apres[i + 1]) / 2) * pxW);
        let x = L; for (let i = 0; i <= de; i++) { const e = avant[i]; if (e > x) { for (let j = 0; j < nAutre; j++) rect(x, e, autre[j], autre[j + 1], false, 9); x = e; } }
      } else {
        const q = N - p; let k = vers; while (k > 0 && apres[k - 1] >= q) k--;
        const R = apres[k];
        for (let i = k; i < vers; i++) for (let j = 0; j < nAutre; j++) rect(apres[i], apres[i + 1], autre[j], autre[j + 1], true, ((apres[i] + apres[i + 1]) / 2 - q) * pxW);
        let x = 0; for (let i = 0; i <= de; i++) { const e = Math.min(avant[i], R); if (e > x) { for (let j = 0; j < nAutre; j++) rect(x, e, autre[j], autre[j + 1], false, 9); x = e; } }
      }
    }
    this.nCases = n; this.ecrire(); return n;
  }
  // écrit les matrices et couleurs des instances. lumiere : position du reflet de révélation (ou null)
  ecrire(lumiere = null) {
    const n = this.nCases, C = this.cases, lod = this.lodPour(n);
    this.lods.forEach((m, k) => { m.count = k === lod ? n : 0; m.visible = k === lod; });
    const m = this.lods[lod], M = m.instanceMatrix.array, K = m.instanceColor.array, vg = this.vague;
    const gs = this.gel.s, gy = this.gel.y, gl = this.gel.l ?? 1 + (1 - gs) * 0.45;   // écrasement global : plus bas = plus large (les slimes voisins se touchent)
    for (let i = 0; i < n; i++) {
      const o = i * 8, b = i * 16; let h = C[o + 4] * gs, l = gl;
      if (vg) { const d = (vg.axe === 0 ? C[o] : C[o + 1]) - vg.pos, k = 1 + vg.amp * Math.exp(-d * d * 0.9); h *= k; l /= Math.sqrt(k); }
      M[b] = C[o + 2] * l; M[b + 1] = 0; M[b + 2] = 0; M[b + 3] = 0; M[b + 4] = 0; M[b + 5] = h; M[b + 6] = 0; M[b + 7] = 0;
      M[b + 8] = 0; M[b + 9] = 0; M[b + 10] = C[o + 3] * l; M[b + 11] = 0; M[b + 12] = C[o]; M[b + 13] = h / 2 + 0.01 + gy; M[b + 14] = C[o + 1]; M[b + 15] = 1;
      let f = 1; if (lumiere !== null) { const d = (C[o] + C[o + 1]) * 0.7071 - lumiere; f = 1 + 1.3 * Math.exp(-d * d * 1.8); }
      K[i * 3] = C[o + 5] * f; K[i * 3 + 1] = C[o + 6] * f; K[i * 3 + 2] = C[o + 7] * f;
    }
    // n'envoyer à la carte graphique que les cases utilisées (et pas les 40 000 places réservées)
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16);
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, Math.max(1, n) * 3);
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
  }
  // « boing » : tout le slime s'écrase puis rebondit et gigote (sans bloquer la suite)
  boing(ms, force = 1) {
    const jeton = this.jetonBoing = {};
    tween(ms, (e, p) => { if (this.jetonBoing !== jeton) return; this.gel.s = p >= 1 ? 1 : 1 - 0.3 * force * Math.exp(-4.2 * p) * Math.cos(p * Math.PI * 3.2); if (!this.etat.front) this.ecrire(); });
  }

  // ---------- un tour complet
  // etapes : [[gx, gy], …] (voir lib/file.js) ; vitesse : 1 = normal
  async tour({ taille, etapes, vitesse = 1, theme = 0 }) {
    const V = (ms) => ms / vitesse, N = taille;
    this.theme(theme); this.blob.visible = false; this.jetonBoing = null; this.gel.s = 1; this.gel.y = 0; this.gel.l = null;
    this.etat.grille = [1, 1]; this.etat.front = null;
    // entrée : le gros slime tombe, étiré, s'écrase en « splat » et gigote
    this.construire(); const c0 = this.cases;
    await tween(V(190), (e) => { this.gel.y = 9 * (1 - e * e); this.gel.s = 1.25; this.ecrire(); this.zoom = 1 - e; }, E.lin);
    this.gel.y = 0; this.secousse = 0.28; this.emettre('surPose'); this.emettre('surCompte', 1, 0, N * N);
    for (let k = 0; k < 70; k++) { const a = Math.random() * 6.283, r = W * 0.5; this.goutte(Math.cos(a) * r, 0.3, Math.sin(a) * r, c0[5], c0[6], c0[7], 4.5, 0.75); }
    this.boing(V(420), 1.25); await attendre(V(150));
    let px = -1, axePrec = -1, cote = { 0: 1, 1: 1 }, divs = 0, divsVues = 0; this.emettre('surDivisions', 0);   // côté de départ pour chaque axe (1 : depuis le bord négatif)
    const nEt = etapes.length, coul = new Float32Array(3);
    for (let s = 0; s < nEt; s++) {
      const [gx, gy] = etapes[s], axe = gx !== this.etat.grille[0] ? 0 : 1, de = this.etat.grille[axe], vers = axe === 0 ? gx : gy;
      if (vers === de) continue;
      const sens = cote[axe]; cote[axe] = -sens;
      const duree = V(lerp(190, 80, s / Math.max(1, nEt - 1)));
      if (axe !== axePrec) await attendre(V(24)); axePrec = axe;   // petite respiration quand la division change de sens
      this.emettre('surDivision', s, nEt, vers);
      this.etat.front = { axe, de, vers, p: 0, sens };
      let derniereColonne = 0;
      await tween(duree, (e) => {
        const p = Math.round(e * N); this.etat.front.p = p;
        const n = this.construire();
        const pos = (sens > 0 ? -W / 2 + e * W : W / 2 - e * W);
        const col = Math.floor(e * vers);
        if (col !== derniereColonne) {
          // chaque séparation : un « pop » et quelques gouttes de la couleur locale, projetées depuis le front
          derniereColonne = col; this.emettre('surTic', e, s / nEt);
          const pc = clamp(Math.round(sens > 0 ? p : N - p), 1, N - 1), nG = vers > 60 ? 2 : 3;
          for (let r = 0; r < nG; r++) {
            const l = Math.random(), lp = clamp(Math.floor(l * N), 0, N - 2);
            if (axe === 0) this.moyenne(pc - 1, pc + 1, lp, lp + 2, coul, 0); else this.moyenne(lp, lp + 2, pc - 1, pc + 1, coul, 0);
            const ll = (l - 0.5) * W, y = 0.25 + Math.min(1, W / vers) * 0.3;
            if (axe === 0) this.goutte(pos, y, ll, coul[0], coul[1], coul[2], 1.6, 0.55); else this.goutte(ll, y, pos, coul[0], coul[1], coul[2], 1.6, 0.55);
          }
        }
        if (n !== px) { px = n; this.emettre('surCompte', n, s + e, N * N); }
        const c = divs + Math.floor(e * (vers - de)); if (c !== divsVues) { divsVues = c; this.emettre('surDivisions', c); }
      }, E.inOutSine);
      divs += vers - de; divsVues = divs; this.emettre('surDivisions', divs);
      this.etat.grille[axe] = vers; this.etat.front = null; this.construire(); this.secousse = Math.min(0.3, 0.1 + s * 0.02);
      this.emettre('surFinPasse', s, nEt);
      // fin de passe : tout le slime fait « boing », et une vague de gelée court dans le sens de la division
      this.boing(V(340), clamp(0.55 + s * 0.05, 0.55, 0.9));
      { const v = this.vague = { axe, pos: -9, amp: 0 }, a0 = W / 2 + 1.5;
        tween(V(320), (e) => { if (this.vague !== v) return; v.pos = sens > 0 ? lerp(-a0, a0, e) : lerp(a0, -a0, e); v.amp = 0.5 * Math.sin(Math.PI * Math.min(1, e * 1.4)) + 0.2 * (1 - e);
          if (!this.etat.front) this.ecrire(); if (e >= 1) { this.vague = null; if (!this.etat.front) this.ecrire(); } }); }
      this.emettre('surCompte', this.nCases, s + 1, N * N);
      await attendre(V(8));
    }
    // révélation : reflet qui balaie la photo, la saupoudreuse lâche des paillettes
    this.emettre('surRevele'); this.saupoudrer(V(720));
    await tween(V(360), (e) => this.ecrire(lerp(-W, W, e)), E.inOutSine); this.ecrire();
    await attendre(V(300));
    // éclaboussure : vus de dessus, les slimes gonflent jusqu'à se ressouder en une seule masse qui tremble de plus en
    // plus, elle s'aplatit d'un coup, puis éclate
    this.emettre('surCharge'); this.jetonBoing = null; this.vague = null;
    await tween(V(230), (e) => { const tr = Math.sin(e * 46) * 0.05 * e; this.gel.l = 1 + 0.32 * e * e + tr; this.gel.s = 1 + 0.25 * e * e - tr; this.ecrire(); }, E.lin);
    await tween(V(60), (e) => { this.gel.s = lerp(1.25, 0.5, e); this.gel.l = lerp(1.32, 1.5, e); this.ecrire(); }, E.inCubic);
    this.gel.s = 1; this.gel.l = null;
    this.emettre('surExplosion'); this.paVie.fill(0); this.paPos.fill(-50); this.paillettes.geometry.attributes.position.needsUpdate = true;
    await this.eclabousser(V(600));
    this.lods.forEach((m) => { m.count = 0; }); this.nCases = 0;
  }
  // les slimes volent en s'étirant dans le sens de leur vitesse, puis rétrécissent ; des gouttes partout
  async eclabousser(ms) {
    const n = this.nCases, C = this.cases, lod = this.lodPour(n), m = this.lods[lod], M = m.instanceMatrix.array;
    const v = new Float32Array(n * 4), mat = new THREE.Matrix4(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), dir = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const o = i * 8, x = C[o], z = C[o + 1], d = Math.hypot(x, z) + 0.15, f = 4 + Math.random() * 8;
      v[i * 4] = (x / d) * f; v[i * 4 + 1] = 9 + Math.random() * 10; v[i * 4 + 2] = (z / d) * f; v[i * 4 + 3] = 0.7 + Math.random() * 0.6;
    }
    this.secousse = 0.6; this.zoom = -0.6;
    // grosses gouttes aux couleurs de la photo (peu nombreuses : une éclaboussure, pas de la neige)
    for (let k = 0; k < 220; k++) { const c = ((Math.random() * Math.max(1, n)) | 0) * 8; this.goutte(C[c] * 0.7, 0.6, C[c + 1] * 0.7, C[c + 5], C[c + 6], C[c + 7], 6, 0.7); }
    // plus il y a de slimes, plus chacun grossit en vol (sinon 4 096 petits points ressemblent à de la poussière)
    const grossit = clamp(Math.sqrt(n) / 9, 1.4, 4);
    await tween(ms, (e, p) => {
      const t = p * ms / 1000, g = 34, fin = (1 - p ** 2.2) * lerp(1.5, grossit, Math.min(1, p * 3));
      for (let i = 0; i < n; i++) {
        const o = i * 8, b = i * 4, vy = v[b + 1] - g * t;
        pos.set(C[o] + v[b] * t, C[o + 4] / 2 + v[b + 1] * t - 0.5 * g * t * t, C[o + 1] + v[b + 2] * t);
        // étirement : la gelée s'allonge selon sa vitesse (à volume constant)
        dir.set(v[b], vy, v[b + 2]); const vit = dir.length(); dir.multiplyScalar(1 / (vit || 1)); q.setFromUnitVectors(haut, dir);
        const st = 1 + Math.min(1.2, vit * 0.05) * v[b + 3], r = Math.max(C[o + 2], C[o + 3]) * fin / Math.sqrt(st);
        sc.set(r, C[o + 4] * fin * st + r * 0.2, r); mat.compose(pos, q, sc); mat.toArray(M, i * 16);
      }
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16); m.instanceMatrix.needsUpdate = true;
    }, E.lin);
  }

  // ---------- image
  image(t) {
    const dt = Math.min(0.05, (t - (this.tPrec ?? t)) / 1000); this.tPrec = t;
    if (this.blob.visible && t - this.tAttente > 120) this.blob.visible = false;
    // gouttes : tombent, rebondissent une fois sur le plateau en s'étalant, s'effacent
    let vivantes = 0;
    for (let i = 0; i < this.nGo; i++) {
      if (this.goVie[i] <= 0) continue; vivantes++; const o = i * 3;
      this.goVie[i] -= dt; if (this.goVie[i] <= 0) { this.goPos[o + 1] = -50; continue; }
      this.goVel[o + 1] -= 26 * dt;
      for (let k = 0; k < 3; k++) this.goPos[o + k] += this.goVel[o + k] * dt;
      if (this.goPos[o + 1] < 0.12 && this.goVel[o + 1] < 0 && Math.abs(this.goPos[o]) < 4.6 && Math.abs(this.goPos[o + 2]) < 4.6) { this.goPos[o + 1] = 0.12; this.goVel[o + 1] *= -0.25; this.goVel[o] *= 0.4; this.goVel[o + 2] *= 0.4; this.goVie[i] = Math.min(this.goVie[i], 0.22); }
    }
    if (vivantes || this.goVues) { this.gouttes.geometry.attributes.position.needsUpdate = true; this.gouttes.geometry.attributes.color.needsUpdate = true; } this.goVues = vivantes;
    // paillettes : tombent, se posent sur la photo, scintillent, s'effacent
    let pv = 0;
    for (let i = 0; i < this.nPa; i++) {
      if (this.paVie[i] <= 0) continue; pv++; this.paVie[i] -= dt; const o = i * 3;
      if (this.paVie[i] <= 0) { this.paPos[o + 1] = -50; continue; }
      if (this.paPos[o + 1] > 0.5) { this.paVel[o + 1] -= 14 * dt; for (let k = 0; k < 3; k++) this.paPos[o + k] += this.paVel[o + k] * dt; }
      else this.paPos[o + 1] = 0.5;
    }
    if (pv || this.paVues) this.paillettes.geometry.attributes.position.needsUpdate = true; this.paVues = pv;
    if (pv) this.paillettes.material.size = 0.26 + Math.sin(t / 45) * 0.06;   // scintillement
    // caméra fixe (le fond Blender est rendu depuis ce point de vue) : respiration, secousse et zoom bougent l'image
    // entière (fond + scène ensemble, donc rien ne glisse)
    this.secousse = Math.max(0, this.secousse - dt * 1.6); this.zoom += (0 - this.zoom) * Math.min(1, dt * 5);
    const sx = (Math.random() - 0.5) * this.secousse * 26, sy = (Math.random() - 0.5) * this.secousse * 26;
    const z = Math.max(1.012, 1.02 - this.zoom * 0.03 + Math.sin(t / 2400) * 0.004);   // toujours > 1 : jamais de bord vide
    const tr = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${z.toFixed(4)})`; if (tr !== this.trPrec) { this.canvas.style.transform = tr; this.trPrec = tr; }
    this.r.render(this.s, this.cam);
    // mascotte dans le cadre en bas à gauche (intérieur du cadre blanc ; WebGL compte y depuis le bas)
    if (this.mascotte && this.mascotte.visible) {
      // le cadre de Mochi est fixe à l'écran alors que l'image bouge : on compense le zoom et la secousse
      const X = 540 + (34 - 540 - sx) / z, Ycss = 960 + (1500 - 960 - sy) / z, Lm = 340 / z, Hm = 360 / z;
      this.mascotte.rendre(this.r, t, Math.round(X), Math.round(1920 - Ycss - Hm), Math.round(Lm), Math.round(Hm));
    }
  }
  activerMascotte(oui) { if (oui && !this.mascotte) this.mascotte = new Mascotte(this.env); if (this.mascotte) this.mascotte.visible = !!oui; return this.mascotte; }
  // position d'un point 3D à l'écran (pixels de la page 1080×1920)
  ecran(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) * 540, y: (1 - v.y) * 960 }; }
}
