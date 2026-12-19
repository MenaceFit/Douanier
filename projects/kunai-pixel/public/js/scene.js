// Scène 3D du Kunai Pixel (Three.js) : fond du thème, plateau, tuiles de la photo, kunai, étincelles, explosion.
// Le déroulé d'un tour (découpes, révélation, explosion) est ici ; main.js s'occupe des textes et des sons
// grâce aux rappels (surCompte, surCoupe, surTic, surRevele, surExplosion).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { now, tween, attendre, E, lerp } from './horloge.js';
import * as TX from './textures.js';
import { Mascotte } from './mascotte.js';

const W = 7.4;                 // côté de la photo sur le plateau (unités 3D)
const MAX = 200 * 200;          // tuiles au plus (200×200)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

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
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.s.environment = this.env; this.s.environmentIntensity = 0.55;
    this.secousse = 0; this.zoom = 0; this.rappels = {};
    this.lumieres(); this.fonds(); this.tuiles(); this.kunai(); this.particules();
    this.etat = { grille: null, front: null };
  }
  on(nom, f) { this.rappels[nom] = f; }
  emettre(nom, ...a) { const f = this.rappels[nom]; if (f) f(...a); }
  get gpu() { try { const gl = this.r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'WebGL'; } catch { return 'WebGL'; } }

  lumieres() {
    this.s.add(new THREE.HemisphereLight('#fff6ea', '#3a2a40', 0.9));
    const d = this.soleil = new THREE.DirectionalLight('#fff3e0', 2.6); d.position.set(-6, 16, 8); d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); d.shadow.bias = -0.0004; d.shadow.normalBias = 0.02;
    this.s.add(d, d.target);
    const c = new THREE.DirectionalLight('#cfe0ff', 0.9); c.position.set(8, 6, -6); this.s.add(c);
  }

  // ---------- trois thèmes : sol + plateau
  fonds() {
    const tex = (canvas, rep = 1) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; };
    const sol = (t, rough = 0.85) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: t, roughness: rough, metalness: 0 })); m.rotation.x = -Math.PI / 2; m.position.y = -0.62; m.receiveShadow = true; return m; };
    this.themes = [];
    // 0 — dojo : tatamis + planche en hinoki
    {
      const g = new THREE.Group(), t = tex(TX.tatami(), 3); g.add(sol(t, 0.9));
      const planche = new THREE.Mesh(new RoundedBoxGeometry(9.6, 0.62, 9.6, 4, 0.22), new THREE.MeshStandardMaterial({ map: tex(TX.bois([176, 122, 70], 3), 1), roughness: 0.5 }));
      planche.position.y = -0.31; planche.castShadow = planche.receiveShadow = true; g.add(planche);
      this.themes.push({ g, fond: '#6d5a33', nom: 'dojo', expo: 0.78 });
    }
    // 1 — sakura : laque rouge, assiette laquée noire cerclée d'or, pétales qui tombent
    {
      const g = new THREE.Group(); g.add(sol(tex(TX.laque(), 2), 0.35));
      const assiette = new THREE.Mesh(new THREE.CylinderGeometry(5.55, 5.3, 0.5, 96), new THREE.MeshPhysicalMaterial({ color: '#141014', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }));
      assiette.position.y = -0.25; assiette.castShadow = assiette.receiveShadow = true; g.add(assiette);
      const cercle = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.13, 20, 128), new THREE.MeshStandardMaterial({ color: '#e7b54a', metalness: 1, roughness: 0.25 }));
      cercle.rotation.x = Math.PI / 2; cercle.position.y = 0.0; g.add(cercle);
      const fil = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.03, 8, 128), cercle.material); fil.rotation.x = Math.PI / 2; fil.position.y = 0.005; g.add(fil);
      this.themes.push({ g, fond: '#7a1233', nom: 'sakura', petales: true });
    }
    // 2 — nuit : dalles d'ardoise, socle de pierre à liseré doré
    {
      const g = new THREE.Group(); g.add(sol(tex(TX.ardoise(), 2), 0.6));
      const socle = new THREE.Mesh(new RoundedBoxGeometry(9.5, 0.6, 9.5, 3, 0.12), new THREE.MeshStandardMaterial({ map: tex(TX.pierre(), 1), roughness: 0.7 }));
      socle.position.y = -0.3; socle.castShadow = socle.receiveShadow = true; g.add(socle);
      const liseré = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.04, 8.2), new THREE.MeshStandardMaterial({ color: '#d9a94e', metalness: 1, roughness: 0.3 }));
      liseré.position.y = 0.0; g.add(liseré);
      const creux = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.045, 7.9), new THREE.MeshStandardMaterial({ color: '#2b313b', roughness: 0.8 })); creux.position.y = 0.002; g.add(creux);
      this.themes.push({ g, fond: '#141b28', nom: 'nuit' });
    }
    this.decors(); this.niveau = 2;
    for (const t of this.themes) { t.g.visible = false; this.s.add(t.g); }
    // pétales (thème sakura)
    const pg = new THREE.PlaneGeometry(0.28, 0.28), pm = new THREE.MeshStandardMaterial({ map: tex(TX.petaleSprite()), transparent: true, side: THREE.DoubleSide, roughness: 0.6, depthWrite: false });
    this.petales = new THREE.InstancedMesh(pg, pm, 140); this.petales.frustumCulled = false; this.s.add(this.petales);
    this.petalesData = Array.from({ length: 140 }, (_, i) => ({ x: (Math.random() - 0.5) * 16, y: Math.random() * 14, z: (Math.random() - 0.5) * 22, v: 0.8 + Math.random() * 1.2, ph: Math.random() * 6, rot: Math.random() * 6 }));
    this.theme(0);
  }
  // ---------- décors autour du plateau (objets « jouet », brillants), un jeu par thème
  decors() {
    const brillant = (c, r = 0.3) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.3 });
    const mat = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const ombre = (o) => { o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } }); return o; };
    const amas = (couleurs, n, rayon, graine) => {   // grappe de boules brillantes (buisson, fleurs, cristaux)
      const g = new THREE.Group(); let h = graine;
      const r = () => { h = (h * 16807) % 2147483647; return h / 2147483647; };
      for (let i = 0; i < n; i++) {
        const k = 0.45 + r() * 0.55, b = new THREE.Mesh(new THREE.SphereGeometry(rayon * k, 28, 20), brillant(couleurs[i % couleurs.length]));
        const a = r() * 6.28, d = rayon * (i ? 0.55 + r() * 0.5 : 0);
        b.position.set(Math.cos(a) * d, rayon * k * 0.8 + r() * rayon * 0.7, Math.sin(a) * d); g.add(b);
      }
      return g;
    };
    const pot = (c, r = 0.75, h = 0.9) => { const g = new THREE.Group(), m = brillant(c, 0.4);
      const corps = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.78, h, 32), m); corps.position.y = h / 2; g.add(corps);
      const bord = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 12, 32), m); bord.rotation.x = Math.PI / 2; bord.position.y = h; g.add(bord);
      const terre = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 24), mat('#3b2a1c', 1)); terre.rotation.x = -Math.PI / 2; terre.position.y = h * 0.96; g.add(terre); return g; };
    const lanterne = (c) => { const g = new THREE.Group(), noir = mat('#1c1a1e', 0.5);
      const corps = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 24), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.6 }));
      corps.scale.set(1, 1.25, 1); corps.position.y = 1.0; g.add(corps);
      for (const y of [0.1, 1.9]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 24), noir); cap.position.y = y; g.add(cap); }
      for (let i = 0; i < 5; i++) { const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.75 * Math.sin(((i + 1) / 6) * Math.PI) * 1.0, 0.018, 6, 40), noir); anneau.rotation.x = Math.PI / 2; anneau.position.y = 1.0 + Math.cos(((i + 1) / 6) * Math.PI) * -0.94; g.add(anneau); }
      g.userData.lueur = corps.material; return g; };
    const tasse = (c) => { const g = new THREE.Group(), m = brillant(c, 0.25);
      const corps = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.55, 28, 1, true), m); corps.material.side = THREE.DoubleSide; corps.position.y = 0.28; g.add(corps);
      const fond = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), m); fond.rotation.x = -Math.PI / 2; fond.position.y = 0.02; g.add(fond);
      const the = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), new THREE.MeshPhysicalMaterial({ color: '#7fae3c', roughness: 0.1, clearcoat: 1 })); the.rotation.x = -Math.PI / 2; the.position.y = 0.42; g.add(the); return g; };
    const bambou = (n) => { const g = new THREE.Group(), m = brillant('#7bc043', 0.35), nd = brillant('#5a9a2c', 0.4);
      for (let i = 0; i < n; i++) { const h = 2.4 + i * 0.7, t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, h, 20), m); t.position.set(i * 0.45 - 0.4, h / 2 - 0.6, (i % 2) * 0.35); g.add(t);
        for (let y = 0.4; y < h - 0.2; y += 0.7) { const k = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 20), nd); k.rotation.x = Math.PI / 2; k.position.set(t.position.x, y - 0.6, t.position.z); g.add(k); } }
      return g; };
    const dango = () => { const g = new THREE.Group(); const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), mat('#d9b37a', 0.8)); baton.rotation.z = Math.PI / 2; g.add(baton);
      ['#ff9ec4', '#fff6ea', '#8fd16a'].forEach((c, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 20), brillant(c, 0.35)); b.position.x = -0.9 + i * 0.85; g.add(b); });
      g.position.y = 0.42; return g; };
    const toro = () => { const g = new THREE.Group(), pierre = mat('#8b8f99', 0.9);
      const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.4, 6), pierre); pied.position.y = 0.7; g.add(pied);
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.25, 6), pierre); plat.position.y = 1.5; g.add(plat);
      const feu = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffb347', emissiveIntensity: 1.4, roughness: 0.5 })); feu.position.y = 1.95; g.add(feu);
      const toit = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.75, 6), pierre); toit.position.y = 2.65; g.add(toit);
      const bout = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), pierre); bout.position.y = 3.1; g.add(bout);
      const l = new THREE.PointLight('#ffb347', 6, 7, 1.6); l.position.y = 1.95; g.add(l); g.userData.lueur = feu.material; return g; };
    const branche = (couleurs) => { const g = new THREE.Group(), bois = mat('#4a2a22', 0.8);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.6, 8), bois); b.rotation.z = 1.2; b.position.y = 0.5; g.add(b);
      const fl = amas(couleurs, 9, 0.75, 77); fl.position.set(-0.9, 0.3, 0); g.add(fl); const f2 = amas(couleurs, 6, 0.6, 91); f2.position.set(1.0, 0.9, 0.2); g.add(f2); return g; };
    const place = (t, o, x, z, ry = 0, k = 1) => { o.position.x = x; o.position.z = z; o.position.y += -0.62; o.rotation.y = ry; o.scale.multiplyScalar(k); ombre(o); this.themes[t].g.add(o); if (o.userData.lueur) this.lueurs.push(o.userData.lueur); return o; };
    this.lueurs = [];
    // dojo : bonsaï en pot, bambous, tasses de thé, lanterne de papier
    { const b = pot('#2f4f7a'); const f = amas(['#59c15a', '#3fa548', '#7fd36b'], 8, 0.95, 13); f.position.y = 0.9; b.add(f); place(0, b, -6.1, 5.2, 0, 1.25); }
    place(0, bambou(3), 6.3, 4.6, 0.3, 1.1); place(0, tasse('#f4efe6'), 5.9, -4.4); place(0, tasse('#3a5d7c'), 6.5, -3.4); place(0, lanterne('#fff0c8'), -6.4, -4.6, 0, 1.05);
    // sakura : branches fleuries, lanterne rouge, brochette de dango
    place(1, branche(['#ffb3cf', '#ff8fb8', '#fff0f6']), -6.2, 5.0, 0.4, 1.2); place(1, lanterne('#ff3b3b'), 6.4, 4.6, 0, 1.1);
    place(1, dango(), 6.0, -4.6, -0.6, 1.1); place(1, amas(['#ffb3cf', '#ffd9e8', '#ff8fb8'], 7, 0.8, 5), -6.3, -4.6, 0, 1.1);
    // nuit : lanternes de pierre allumées, cristaux bleus, galets
    place(2, toro(), -6.4, -4.6, 0.3, 1.05); place(2, toro(), 6.4, 4.9, -0.2, 1.15);
    place(2, amas(['#5fd7ff', '#3d8bff', '#b9f0ff'], 8, 0.9, 31), -6.2, 5.0, 0, 1.15); place(2, amas(['#7a7f8c', '#5c606b', '#9aa0ad'], 6, 0.55, 3), 6.2, -4.4, 0, 1);
  }
  // qualité : 2 = complète, 1 = ombres allégées (carte 1024, décors sans ombre, tuiles plus simples), 0 = sans ombres
  qualite(n) {
    n = Math.max(0, Math.min(2, n)); if (n === this.niveau) return; this.niveau = n;
    this.basse = n < 2;
    const sh = n === 2 ? 2048 : 1024;
    if (this.soleil.shadow.mapSize.x !== sh) { this.soleil.shadow.mapSize.set(sh, sh); if (this.soleil.shadow.map) { this.soleil.shadow.map.dispose(); this.soleil.shadow.map = null; } }
    this.r.shadowMap.enabled = n > 0;
    for (const t of this.themes) t.g.traverse((o) => { if (o.isMesh) o.castShadow = n === 2; if (o.isPointLight) o.visible = n > 0; });
    this.petales.count = n === 2 ? 140 : 70;
    this.s.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }
  qualiteBasse() { this.qualite(0); }
  theme(i) {
    this.iTheme = i % this.themes.length;
    this.themes.forEach((t, k) => { t.g.visible = k === this.iTheme; });
    this.s.background = new THREE.Color(this.themes[this.iTheme].fond);
    this.r.toneMappingExposure = this.themes[this.iTheme].expo || 1.05;
    this.petales.visible = !!this.themes[this.iTheme].petales;
  }

  // ---------- tuiles : trois niveaux de détail selon leur nombre
  tuiles() {
    const mat = this.matTuile = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.9 });
    const geos = [new RoundedBoxGeometry(1, 1, 1, 3, 0.14), new RoundedBoxGeometry(1, 1, 1, 1, 0.12), new THREE.BoxGeometry(1, 1, 1)];
    const capas = [1600, 12000, MAX];
    this.lods = geos.map((g, k) => {
      const m = new THREE.InstancedMesh(g, mat, capas[k]); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capas[k] * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.castShadow = k < 2; m.receiveShadow = true; m.frustumCulled = false; this.s.add(m); return m;
    });
    this.cases = new Float32Array(MAX * 8);   // par case : x, z, sx, sz, h, r, g, b
    this.nCases = 0;
  }
  lodPour(n) { return this.basse ? (n <= 300 ? 0 : n <= 3000 ? 1 : 2) : (n <= 1600 ? 0 : n <= 12000 ? 1 : 2); }

  // ---------- kunai : lame en losange, poignée tressée, anneau
  kunai() {
    const g = this.kunaiG = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: '#d7dce4', metalness: 1, roughness: 0.16, envMapIntensity: 1.4 });
    const sombre = new THREE.MeshStandardMaterial({ color: '#2a2d33', metalness: 0.9, roughness: 0.35 });
    const L = 5.2, l = 0.95;   // longueur et largeur de la lame
    const forme = new THREE.Shape();
    forme.moveTo(0, -0.18); forme.lineTo(L * 0.28, -l / 2); forme.quadraticCurveTo(L * 0.62, -l * 0.34, L, 0); forme.quadraticCurveTo(L * 0.62, l * 0.34, L * 0.28, l / 2); forme.lineTo(0, 0.18); forme.lineTo(0, -0.18);
    const lame = new THREE.Mesh(new THREE.ExtrudeGeometry(forme, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.1, bevelSegments: 2, curveSegments: 24 }), metal);
    lame.geometry.translate(0, 0, -0.01); lame.castShadow = true; g.add(lame);
    const arete = new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, 0.035, 0.18), new THREE.MeshStandardMaterial({ color: '#f4f7fb', metalness: 1, roughness: 0.08 }));
    arete.position.x = L * 0.45; g.add(arete);
    const garde = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 24), sombre); garde.rotation.z = Math.PI / 2; garde.position.x = -0.08; g.add(garde);
    const manche = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.3, 24), new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.7 }));
    manche.rotation.z = Math.PI / 2; manche.position.x = -1.3; manche.castShadow = true; g.add(manche);
    const corde = new THREE.MeshStandardMaterial({ color: '#b3242f', roughness: 0.75 });   // tressage rouge
    for (let i = 0; i < 14; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.045, 8, 20), corde); t.rotation.y = Math.PI / 2; t.rotation.x = 0.45 * (i % 2 ? 1 : -1); t.position.x = -0.32 - i * 0.142; g.add(t); }
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 16, 40), sombre); anneau.position.x = -2.9; anneau.castShadow = true; g.add(anneau);
    g.scale.setScalar(1.45); g.position.set(0, 3, 0); this.s.add(g);
    this.kunaiL = (L + 3.3) * 1.45;
    // sillage (traînée blanche derrière la lame)
    const tm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(TX.sillage()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    this.trainee = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tm); this.trainee.rotation.x = -Math.PI / 2; this.s.add(this.trainee);
  }

  // ---------- étincelles (coupes) et traits (explosion)
  particules() {
    const n = this.nEt = 900;
    this.etPos = new Float32Array(n * 3); this.etVel = new Float32Array(n * 3); this.etVie = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.etPos, 3));
    this.etincelles = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, map: new THREE.CanvasTexture(TX.etincelle()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.etincelles.frustumCulled = false; this.s.add(this.etincelles); this.iEt = 0;
    const m = this.nTr = 1400;
    this.trPos = new Float32Array(m * 6); this.trCol = new Float32Array(m * 6); this.trDat = new Float32Array(m * 8);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.trPos, 3)); lg.setAttribute('color', new THREE.BufferAttribute(this.trCol, 3));
    this.traits = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.traits.frustumCulled = false; this.traits.visible = false; this.s.add(this.traits);
  }
  jaillir(x, y, z, n = 6, force = 3) {
    for (let k = 0; k < n; k++) {
      const i = this.iEt = (this.iEt + 1) % this.nEt;
      this.etPos.set([x + (Math.random() - 0.5) * 0.2, y, z + (Math.random() - 0.5) * 0.2], i * 3);
      const a = Math.random() * 6.28, v = force * (0.4 + Math.random());
      this.etVel.set([Math.cos(a) * v, 2 + Math.random() * force * 1.6, Math.sin(a) * v], i * 3); this.etVie[i] = 0.35 + Math.random() * 0.35;
    }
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
  // reconstruit la liste des cases : grille « avant » d'un côté du front, grille « après » de l'autre
  construire() {
    const { N, grille, front } = this.etat, C = this.cases; let n = 0;
    const ajout = (u0, u1, v0, v1, neuf, dist) => {
      if (u1 <= u0 || v1 <= v0) return;
      const o = n * 8, cx = ((u1 - u0) / N) * W, cz = ((v1 - v0) / N) * W;
      C[o] = -W / 2 + ((u0 + u1) / 2 / N) * W; C[o + 1] = -W / 2 + ((v0 + v1) / 2 / N) * W;
      const gap = Math.min(cx, cz) * 0.07 + 0.006; C[o + 2] = Math.max(0.004, cx - gap); C[o + 3] = Math.max(0.004, cz - gap);
      let h = clamp(Math.min(cx, cz) * 0.42, 0.03, 0.8); if (neuf) h *= 1 + 0.9 * Math.max(0, 1 - dist / 1.1) ** 2; C[o + 4] = h;
      this.moyenne(u0, u1, v0, v1, C, o + 5); n++;
    };
    if (!front) {
      const ex = this.bords(grille[0]), ey = this.bords(grille[1]);
      for (let j = 0; j < grille[1]; j++) for (let i = 0; i < grille[0]; i++) ajout(ex[i], ex[i + 1], ey[j], ey[j + 1], false, 9);
    } else {
      const { axe, de, vers, p, sens } = front;   // axe 0 : coupes verticales (colonnes) ; p : position du front, en pixels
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
  ecrire(lumiere = null) {
    const n = this.nCases, C = this.cases, lod = this.lodPour(n);
    this.lods.forEach((m, k) => { m.count = k === lod ? n : 0; m.visible = k === lod; });
    const m = this.lods[lod], M = m.instanceMatrix.array, K = m.instanceColor.array;
    for (let i = 0; i < n; i++) {
      const o = i * 8, b = i * 16, h = C[o + 4];
      M[b] = C[o + 2]; M[b + 1] = 0; M[b + 2] = 0; M[b + 3] = 0; M[b + 4] = 0; M[b + 5] = h; M[b + 6] = 0; M[b + 7] = 0;
      M[b + 8] = 0; M[b + 9] = 0; M[b + 10] = C[o + 3]; M[b + 11] = 0; M[b + 12] = C[o]; M[b + 13] = h / 2 + 0.01; M[b + 14] = C[o + 1]; M[b + 15] = 1;
      let f = 1; if (lumiere !== null) { const d = (C[o] + C[o + 1]) * 0.7071 - lumiere; f = 1 + 1.3 * Math.exp(-d * d * 1.8); }
      K[i * 3] = C[o + 5] * f; K[i * 3 + 1] = C[o + 6] * f; K[i * 3 + 2] = C[o + 7] * f;
    }
    // n'envoyer à la carte graphique que les cases utilisées (et pas les 40 000 places réservées)
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16);
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, Math.max(1, n) * 3);
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
  }

  // ---------- un tour complet
  // etapes : [[gx, gy], …] (voir lib/file.js) ; vitesse : 1 = normal
  async tour({ taille, etapes, vitesse = 1, theme = 0 }) {
    const V = (ms) => ms / vitesse;
    this.theme(theme);
    this.etat.grille = [1, 1]; this.etat.front = null;
    // entrée : la tuile unique tombe sur le plateau
    this.kunaiPose(-W / 2 - 0.6, this.kunaiOuNiveau() + 2.5, 3.9, 0, 1.12); this.kunaiG.visible = true; this.trainee.material.opacity = 0;
    this.construire(); const hauteur = this.cases[4];
    await tween(V(200), (e) => { this.cases[4] = hauteur * e; this.ecrire(); this.zoom = 1 - e; }, E.outBack);
    this.cases[4] = hauteur; this.ecrire(); this.emettre('surPose'); this.emettre('surCompte', 1, 0, taille * taille);
    let px = -1, axePrec = -1, cote = { 0: 1, 1: 1 }, coupes = 0, coupesVues = 0; this.emettre('surCoupes', 0);   // côté de départ pour chaque axe (1 : depuis le bord négatif)
    const nEt = etapes.length;
    for (let s = 0; s < nEt; s++) {
      const [gx, gy] = etapes[s], axe = gx !== this.etat.grille[0] ? 0 : 1, de = this.etat.grille[axe], vers = axe === 0 ? gx : gy;
      if (vers === de) continue;
      const sens = cote[axe]; cote[axe] = -sens;
      const duree = V(lerp(170, 72, s / Math.max(1, nEt - 1))), N = taille;
      // le kunai se place au départ de la passe (petit saut, quart de tour si l'axe change)
      await this.kunaiVers(axe, sens, axe !== axePrec ? V(58) : V(30)); axePrec = axe;
      this.emettre('surCoupe', s, nEt, vers);
      this.etat.front = { axe, de, vers, p: 0, sens };
      let derniereColonne = 0;
      await tween(duree, (e) => {
        const p = Math.round(e * N); this.etat.front.p = p;
        const n = this.construire();
        const pos = (sens > 0 ? -W / 2 + e * W : W / 2 - e * W);
        this.kunaiSur(axe, pos, e);
        const col = Math.floor(e * vers);
        if (col !== derniereColonne) { derniereColonne = col; this.emettre('surTic', e, s / nEt); const t = 0.8 + Math.random() * 0.6;
          for (let r = 0; r < 3; r++) { const l = (Math.random() - 0.5) * W; axe === 0 ? this.jaillir(pos, 0.35, l, 2, t) : this.jaillir(l, 0.35, pos, 2, t); } }
        if (n !== px) { px = n; this.emettre('surCompte', n, s + e, N * N); }
        const c = coupes + Math.floor(e * (vers - de)); if (c !== coupesVues) { coupesVues = c; this.emettre('surCoupes', c); }
      }, E.inOutSine);
      coupes += vers - de; coupesVues = coupes; this.emettre('surCoupes', coupes);
      this.etat.grille[axe] = vers; this.etat.front = null; this.construire(); this.secousse = Math.min(0.35, 0.12 + s * 0.02);
      this.emettre('surFinPasse', s, nEt);
      this.emettre('surCompte', this.nCases, s + 1, N * N);
      await attendre(V(6));
    }
    // révélation : reflet qui balaie la photo
    this.emettre('surRevele');
    this.kunaiG.visible = true; this.kunaiLeve();
    await tween(V(360), (e) => this.ecrire(lerp(-W, W, e)), E.inOutSine); this.ecrire();
    await attendre(V(150));
    // explosion : le kunai plonge au centre, les pixels volent
    this.emettre('surPlonge'); await this.kunaiPlonge(V(140));
    this.emettre('surExplosion');
    await this.exploser(V(580));
    this.lods.forEach((m) => { m.count = 0; }); this.nCases = 0;
    this.kunaiG.visible = false; this.traits.visible = false;
  }

  // ---------- poses du kunai
  // le kunai est couché le long des lignes de coupe, tranchant en bas, et balaie le plateau
  kunaiPose(x, y, z, axe, incl = 0.3) {
    const k = this.kunaiG; k.position.set(x, y, z);
    k.rotation.set(0, 0, 0); k.rotation.order = 'YXZ';
    k.rotation.y = axe === 0 ? Math.PI / 2 : 0; k.rotation.x = incl;
  }
  kunaiOuNiveau() { return 1.05; }
  kunaiSur(axe, pos, e) {
    const y = this.kunaiOuNiveau() + Math.sin(e * Math.PI) * 0.08, decal = 3.9;
    if (axe === 0) this.kunaiPose(pos, y, decal, 0, 1.12); else this.kunaiPose(-decal, y, pos, 1, -1.12);
    // traînée derrière la lame
    const t = this.trainee, long = 1.6 + 2.4 * Math.sin(e * Math.PI);
    t.material.opacity = 0.75 * Math.sin(e * Math.PI);
    t.position.set(axe === 0 ? pos : 0, 0.9, axe === 0 ? 0 : pos); t.scale.set(axe === 0 ? long : W * 1.1, axe === 0 ? W * 1.1 : long, 1);
    t.rotation.set(-Math.PI / 2, 0, axe === 0 ? 0 : Math.PI / 2);
  }
  async kunaiVers(axe, sens, ms) {
    const k = this.kunaiG, p0 = k.position.clone(), r0 = k.rotation.y;
    const bord = sens > 0 ? -W / 2 - 0.6 : W / 2 + 0.6, y = this.kunaiOuNiveau();
    const p1 = axe === 0 ? new THREE.Vector3(bord, y, 3.9) : new THREE.Vector3(-3.9, y, bord), r1 = axe === 0 ? Math.PI / 2 : 0;
    this.trainee.material.opacity = 0;
    await tween(ms, (e) => { k.position.lerpVectors(p0, p1, e); k.position.y += Math.sin(e * Math.PI) * 0.9; k.rotation.y = lerp(r0, r1, e); k.rotation.x = (axe === 0 ? 1.12 : -1.12) - Math.sin(e * Math.PI) * 0.3 * (axe === 0 ? 1 : -1); }, E.outCubic);
  }
  kunaiLeve() { const k = this.kunaiG; this.trainee.material.opacity = 0; tween(400, (e) => { k.position.y = lerp(k.position.y, 3.4, e * 0.25); k.rotation.x = lerp(k.rotation.x, 0.9, e * 0.2); k.rotation.y += 0.04; }, E.outCubic); }
  async kunaiPlonge(ms) {
    const k = this.kunaiG, p0 = k.position.clone();
    k.rotation.order = 'XYZ';
    await tween(ms, (e) => {
      k.position.set(lerp(p0.x, 0, e), lerp(7.5, 0.9, e * e), lerp(p0.z, 0, e));
      k.rotation.set(0, e * 7, -Math.PI / 2);   // pointe vers le bas, en vrille
    }, E.lin);
  }
  async exploser(ms) {
    const n = this.nCases, C = this.cases, lod = this.lodPour(n), m = this.lods[lod], M = m.instanceMatrix.array;
    const v = new Float32Array(n * 6), q = new THREE.Quaternion(), mat = new THREE.Matrix4(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), ax = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const o = i * 8, x = C[o], z = C[o + 1], d = Math.hypot(x, z) + 0.15, f = 7 + Math.random() * 11;
      v[i * 6] = (x / d) * f; v[i * 6 + 1] = 5 + Math.random() * 12; v[i * 6 + 2] = (z / d) * f; v[i * 6 + 3] = Math.random() - 0.5; v[i * 6 + 4] = Math.random() - 0.5; v[i * 6 + 5] = 4 + Math.random() * 14;
    }
    // traits lumineux depuis le centre, aux couleurs de la photo
    const T = this.nTr;
    for (let i = 0; i < T; i++) {
      const c = Math.floor(Math.random() * Math.max(1, n)) * 8, a = Math.random() * 6.283, el = Math.random() * 0.9, sp = 9 + Math.random() * 16;
      this.trDat.set([Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp * 0.6 + 1, Math.sin(a) * Math.cos(el) * sp, C[c + 5] * 1.8 + 0.25, C[c + 6] * 1.8 + 0.25, C[c + 7] * 1.8 + 0.25, 0.3 + Math.random() * 0.5, 0], i * 8);
    }
    this.traits.visible = true; this.secousse = 0.6; this.zoom = -0.6;
    for (let k = 0; k < 40; k++) this.jaillir(0, 0.6, 0, 6, 6);
    const k = this.kunaiG, kp = k.position.clone();
    await tween(ms, (e, p) => {
      const t = p * ms / 1000, g = 30, fin = 1 - p ** 3;
      for (let i = 0; i < n; i++) {
        const o = i * 8, b = i * 6;
        pos.set(C[o] + v[b] * t, C[o + 4] / 2 + v[b + 1] * t - 0.5 * g * t * t, C[o + 1] + v[b + 2] * t);
        ax.set(v[b + 3], 1, v[b + 4]).normalize(); q.setFromAxisAngle(ax, v[b + 5] * t);
        sc.set(C[o + 2] * fin, C[o + 4] * fin, C[o + 3] * fin); mat.compose(pos, q, sc); mat.toArray(M, i * 16);
      }
      m.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < T; i++) {
        const d = i * 8, r = this.trDat, s = Math.min(1, p * 2.2), long = r[d + 6] * (1 - p * 0.6);
        const x1 = r[d] * t * 0.9, y1 = 0.5 + r[d + 1] * t * 0.9, z1 = r[d + 2] * t * 0.9, l = 1 - long * 0.5;
        this.trPos.set([x1 * l, y1 * l + 0.2, z1 * l, x1, y1, z1], i * 6);
        const a = (1 - p) * s; this.trCol.set([0, 0, 0, r[d + 3] * a, r[d + 4] * a, r[d + 5] * a], i * 6);
      }
      this.traits.geometry.attributes.position.needsUpdate = true; this.traits.geometry.attributes.color.needsUpdate = true;
      k.position.set(kp.x, kp.y + e * 14, kp.z); k.rotation.y += 0.5;
    }, E.lin);
  }

  // ---------- attente (personne dans la file) : le kunai tourne au-dessus du plateau vide
  attente(t) {
    const k = this.kunaiG; k.visible = true; k.rotation.order = 'YXZ';
    k.position.set(Math.sin(t / 900) * 0.4, 2.4 + Math.sin(t / 600) * 0.25, 0.3); k.rotation.set(0.5 + Math.sin(t / 700) * 0.15, t / 1300, -0.35);
    this.trainee.material.opacity = 0;
  }

  // ---------- image
  image(t) {
    const dt = Math.min(0.05, (t - (this.tPrec ?? t)) / 1000); this.tPrec = t;
    // étincelles
    for (let i = 0; i < this.nEt; i++) {
      if (this.etVie[i] <= 0) { this.etPos[i * 3 + 1] = -50; continue; }
      this.etVie[i] -= dt; this.etVel[i * 3 + 1] -= 18 * dt;
      for (let k = 0; k < 3; k++) this.etPos[i * 3 + k] += this.etVel[i * 3 + k] * dt;
    }
    this.etincelles.geometry.attributes.position.needsUpdate = true;
    // pétales
    if (this.petales.visible) {
      const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
      this.petalesData.forEach((d, i) => {
        d.y -= d.v * dt; if (d.y < -0.5) { d.y = 13 + Math.random() * 3; d.x = (Math.random() - 0.5) * 16; }
        p.set(d.x + Math.sin(t / 900 + d.ph) * 0.8, d.y, d.z); e.set(t / 700 + d.ph, d.rot, t / 1100 + d.ph); q.setFromEuler(e); mm.compose(p, q, s); this.petales.setMatrixAt(i, mm);
      });
      this.petales.instanceMatrix.needsUpdate = true;
    }
    if (this.lueurs) this.lueurs.forEach((m, i) => { m.emissiveIntensity = (m.userData.base ??= m.emissiveIntensity) * (0.9 + 0.1 * Math.sin(t / 130 + i * 2.1) * Math.sin(t / 370 + i)); });
    // caméra : légère respiration, secousse, zoom
    this.secousse = Math.max(0, this.secousse - dt * 1.6); this.zoom += (0 - this.zoom) * Math.min(1, dt * 5);
    const sx = (Math.random() - 0.5) * this.secousse * 0.5, sz = (Math.random() - 0.5) * this.secousse * 0.5;
    const z = 1 + this.zoom * 0.05 + Math.sin(t / 2400) * 0.006;
    this.cam.position.set(this.camBase.x * z + sx, this.camBase.y * z, this.camBase.z * z + sz); this.cam.lookAt(this.cible.x + sx * 0.3, this.cible.y, this.cible.z + sz * 0.3);
    this.r.render(this.s, this.cam);
    // mascotte dans le cadre en bas à gauche (intérieur du cadre blanc ; WebGL compte y depuis le bas)
    if (this.mascotte && this.mascotte.visible) this.mascotte.rendre(this.r, t, 34, 60, 340, 360);
  }
  activerMascotte(oui) { if (oui && !this.mascotte) this.mascotte = new Mascotte(this.env); if (this.mascotte) this.mascotte.visible = !!oui; return this.mascotte; }
  // position d'un point 3D à l'écran (pixels de la page 1080×1920)
  ecran(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) * 540, y: (1 - v.y) * 960 }; }
}
