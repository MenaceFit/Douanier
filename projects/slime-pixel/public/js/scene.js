// Scène 3D du Slime Pixel (Three.js) : décor (image Blender), gelée (gelee.js), gouttes, patte de Mochi, caméra.
// Un tour se joue comme un morceau de musique : B = un temps (128 BPM). Chute, divisions en cascade (1 → 4 → 16 …),
// fusion en photo nette, la patte appuie dedans, puis une des quatre finales. main.js s'occupe des textes et des sons
// (rappels : surPose, surCompte, surDivision, surTic, surFinPasse, surRevele, surAppui, surCharge, surExplosion, surBulle).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { now, tween, attendre, E, lerp } from './horloge.js';
import { Gelee, LUMIERE, W } from './gelee.js';
import { Mascotte } from './mascotte.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const versSrgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const alea = (a, b) => a + Math.random() * (b - a);
export const TEMPS = 60000 / 128;        // un temps de la musique du jeu (128 BPM), en millisecondes
export const FINALES = ['eclat', 'tourbillon', 'bulles', 'coulee'];
export const THEMES = [
  { nom: 'BONBON', ciel: '#c9a9c0', sol: '#8a4a72', cle: '#fff6f2', nuit: 0, ombre: 0.62, lueur: 1.0 },
  { nom: 'LAGON', ciel: '#a4c8d4', sol: '#2f7f86', cle: '#fffaf0', nuit: 0, ombre: 0.6, lueur: 1.0 },
  { nom: 'NUIT FLUO', ciel: '#5b3a9a', sol: '#5a1060', cle: '#ffe3ff', nuit: 1, ombre: 0.85, lueur: 1.8 },
  { nom: 'OR NOIR', ciel: '#b09a7c', sol: '#4a3420', cle: '#fff0d8', nuit: 0, ombre: 0.8, lueur: 1.3 },
  { nom: 'NOËL', ciel: '#c4c2cc', sol: '#7a2f34', cle: '#fff4e4', nuit: 0, ombre: 0.66, lueur: 1.0 },
];
const NG = 760;                          // gouttes au plus

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(1); this.r.setSize(1080, 1920, false);
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.05;
    this.s = new THREE.Scene();
    // même caméra que blender/construire_atelier.py : ne pas la bouger (le décor est une image)
    this.cam = new THREE.PerspectiveCamera(34, 1080 / 1920, 0.1, 200); this.cam.position.set(0, 24.6, 11.2); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld();
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.s.environment = this.env; this.s.environmentIntensity = 0.6;
    this.s.add(new THREE.HemisphereLight('#fff4fb', '#6a4a70', 0.9)); const cle = new THREE.DirectionalLight('#fff3f0', 2.3); cle.position.set(-6, 12, 6); this.s.add(cle);
    this.secousse = 0; this.zoom = 0; this.rappels = {}; this.niveau = 2; this.phase = 'vide';
    this.gelee = new Gelee(this.r, this.s); this.g = this.gelee.g;
    this.fonds(); this.gouttes3D(); this.pattes();
  }
  on(nom, f) { this.rappels[nom] = f; }
  emettre(nom, ...a) { const f = this.rappels[nom]; if (f) f(...a); }
  get gpu() { try { const gl = this.r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'WebGL'; } catch { return 'WebGL'; } }

  // ---------- décors (blender/construire_atelier.py)
  fonds() {
    const ch = new THREE.TextureLoader(); this.fondsTex = THEMES.map(() => null);
    this.chargement = Promise.all(THEMES.map((_, i) => new Promise((ok) => ch.load(`/assets/fonds/atelier_${i}.jpg`, (x) => { x.colorSpace = THREE.SRGBColorSpace; this.fondsTex[i] = x; if (this.iTheme === i) this.s.background = x; ok(); }, undefined, () => ok()))));
    this.theme(0);
  }
  theme(i) {
    const t = THEMES[this.iTheme = i % THEMES.length], l = this.gelee.lum;
    this.s.background = this.fondsTex[this.iTheme] || new THREE.Color('#f7a8cf');
    l.uCiel.value.set(t.ciel); l.uSol.value.set(t.sol); l.uCle.value.set(t.cle); l.uNuit.value = t.nuit; this.gelee.uB.uForce.value = t.ombre; this.gelee.uB.uLueur.value = t.lueur;
  }
  // qualité : 2 = complète, 1 = relief 768, 0 = relief 512 sans ombres internes
  qualite(n) { n = clamp(n, 0, 2); if (n === this.niveau) return; this.niveau = n; this.gelee.niveau(n); }

  // ---------- gouttes : vraies billes de gelée (même éclairage que le slime), étirées par la vitesse, aplaties à l'impact
  gouttes3D() {
    const mat = new THREE.ShaderMaterial({ uniforms: this.gelee.lum, toneMapped: false,
      vertexShader: `varying vec3 vN, vP, vC; void main(){ vC = instanceColor; vec4 w = instanceMatrix * vec4(position, 1.0); vP = w.xyz;
        mat3 m = mat3(instanceMatrix); vN = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vN, vP, vC; ${LUMIERE}
        void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vP); float nv = clamp(dot(n, V), 0.0, 1.0), dif = clamp((dot(n, L) + 0.45) / 1.45, 0.0, 1.0);
          vec3 vif = pow(max(vC, 0.0), vec3(0.72)) * 1.08, c = vC * (0.3 + 0.85 * dif); c = mix(c, vif * (0.55 + 0.5 * dif), 0.2 + 0.25 * (1.0 - nv));
          c += studio(reflect(-V, n), 0.0) * fresnel(nv, 0.05); gl_FragColor = vec4(srgb(c), 1.0); }` });
    const m = this.go = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), mat, NG); m.frustumCulled = false; m.count = 0; m.renderOrder = 3;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NG * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); this.s.add(m);
    this.lg = []; this.vitre = []; this.tmp = { m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), d: new THREE.Vector3(), h: new THREE.Vector3(0, 1, 0) };
  }
  goutte(x, y, z, c, force = 3, r = 0.1, haut = 1) {
    if (this.lg.length > NG - 24) return; const a = Math.random() * 6.283, v = force * alea(0.3, 1.2);
    this.lg.push({ x, y, z, vx: Math.cos(a) * v, vy: (2.5 + Math.random() * force * 1.4) * haut, vz: Math.sin(a) * v, r: r * alea(0.55, 1.35), c, sol: 0 });
  }
  // couleur de la photo sous un point du slime (linéaire)
  couleur(x, z) { const { N, px } = this.photo, i = clamp(Math.floor((x / W + 0.5) * N), 0, N - 1), j = clamp(Math.floor((z / W + 0.5) * N), 0, N - 1), o = (j * N + i) * 3; return [px[o], px[o + 1], px[o + 2]]; }
  // quelques gouttes s'écrasent sur « la vitre » (l'écran) et dégoulinent
  surVitre(n) { for (let i = 0; i < n; i++) { const c = this.couleur(alea(-3, 3), alea(-3, 3)), g = Math.random() < 0.5; this.vitre.push({ x: g ? alea(-500, -330) : alea(330, 500), y: alea(-430, 300), r: alea(26, 58), c, t: -Math.random() * 0.12, vit: alea(50, 160) }); } }
  majGouttes(dt) {
    const { m, p, q, s, d, h } = this.tmp, M = this.go, K = M.instanceColor.array; let n = 0;
    const met = (c) => { m.compose(p, q, s); m.toArray(M.instanceMatrix.array, n * 16); K[n * 3] = c[0]; K[n * 3 + 1] = c[1]; K[n * 3 + 2] = c[2]; n++; };
    this.lg = this.lg.filter((g) => {
      if (!g.sol) {
        g.vy -= 30 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
        if (g.y < g.r * 0.4 && g.vy < 0) { g.sol = 0.0001; g.y = 0.02; if (this.gelee.actif && Math.abs(g.x) < W / 2 && Math.abs(g.z) < W / 2) this.gelee.choc(g.x, g.z, g.r * 2.2, -0.06); }
        d.set(g.vx, g.vy, g.vz); const v = d.length(); q.setFromUnitVectors(h, d.multiplyScalar(1 / (v || 1))); const e = 1 + Math.min(0.9, v * 0.045), l = g.r / Math.sqrt(e); s.set(l, g.r * e, l);
      } else { g.sol += dt; const k = g.sol / 0.55; if (k >= 1) return false; const f = 1 - k * k, e = E.outBack(Math.min(1, g.sol / 0.12)); q.identity(); s.set(g.r * (1 + 0.8 * e) * f, g.r * (1 - 0.7 * e) * f, g.r * (1 + 0.8 * e) * f); }
      if (g.y < -8) return false; p.set(g.x, g.y, g.z); met(g.c); return n < NG - 20;
    });
    const px = Math.tan(THREE.MathUtils.degToRad(17)) * 3 / 960;
    this.vitre = this.vitre.filter((g) => {
      g.t += dt; if (g.t < 0) return true; if (g.t > 1.5) return false; const a = E.outBack(Math.min(1, g.t / 0.14)), f = g.t > 1.1 ? 1 - (g.t - 1.1) / 0.4 : 1, gl = Math.max(0, g.t - 0.2) ** 2 * g.vit;
      q.copy(this.cam.quaternion);
      for (const [dy, k, al] of [[0, 1, 1 + Math.min(0.35, gl / 200)], [-gl * 0.75, 0.42, 1.6]]) { p.set(g.x * px, (g.y - gl - dy) * px, -3).applyQuaternion(this.cam.quaternion).add(this.cam.position); const r = g.r * a * f * k * px; s.set(r, r * al, r * 0.35); if (k === 1 || gl > 12) met(g.c); }
      return true;
    });
    M.count = n; M.visible = n > 0; if (n) { for (const [a, t] of [[M.instanceMatrix, 16], [M.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * t); a.needsUpdate = true; } }
  }

  // ---------- la patte de Mochi : elle descend et s'enfonce dans la gelée
  pattes() {
    const g = this.patte = new THREE.Group(), f = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.6, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffe0c0') });
    const O = f('#e87a26'), C = f('#fffaf3'), b = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
    b(0.72, C, 0, 0.62, 0, 1.05, 0.85, 1.05); for (const [x, z] of [[-0.56, -0.42], [-0.2, -0.66], [0.2, -0.66], [0.56, -0.42]]) b(0.29, C, x, 0.36, z, 0.95, 1.05, 1.1);
    const bras = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 9, 12, 32), O), axe = new THREE.Vector3(-0.85, 0.34, 0.85).normalize(); bras.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axe); bras.position.copy(axe).multiplyScalar(5.6).add(new THREE.Vector3(0, 0.6, 0)); g.add(bras);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createRadialGradient(32, 32, 4, 32, 32, 32); d.addColorStop(0, 'rgba(40,5,40,.6)'); d.addColorStop(1, 'rgba(40,5,40,0)'); x.fillStyle = d; x.fillRect(0, 0, 64, 64);
    this.ombrePatte = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); this.ombrePatte.renderOrder = 4;
    g.traverse((o) => { o.renderOrder = 5; }); g.scale.setScalar(1.05); g.visible = this.ombrePatte.visible = false; this.s.add(g, this.ombrePatte);
  }
  // points : [[x, z], …] un appui par temps ; ms = durée d'un appui
  async caresser(points, ms) {
    const g = this.patte, om = this.ombrePatte, haut = 3.2; g.visible = om.visible = true; const cote = points[0][0] < 0 ? 1 : -1; g.scale.set(1.05 * cote, 1.05, 1.05); let [px, pz] = [points[0][0] - 5 * cote, points[0][1] + 6];   // le bras vient du côté où il appuie : il ne barre pas la photo
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i]; let fait = false;
      await tween(ms, (e, p) => {
        const a = clamp(p / 0.42, 0, 1), k = E.inOutSine(a), bas = p < 0.42 ? E.inCubic(a) : p < 0.62 ? 1 : 1 - E.outCubic((p - 0.62) / 0.38);
        const X = lerp(px, x, k), Z = lerp(pz, z, k), y = lerp(haut, 0.18, bas); g.position.set(X, y, Z); g.rotation.x = -0.25 * (1 - bas); om.position.set(X + y * 0.25, 1.0, Z - y * 0.25); om.scale.setScalar(2.2 + y * 0.5); om.material.opacity = 0.35 + 0.65 * bas;
        if (p > 0.38 && p < 0.66) this.gelee.choc(X, Z, 1.05, -0.075);
        if (!fait && p > 0.4) { fait = true; this.emettre('surAppui', i); this.secousse = Math.max(this.secousse, 0.12); this.gelee.choc(X, Z, 1.9, 0.12); }
      });
      px = x; pz = z;
    }
    const p0 = g.position.clone(); await tween(ms * 0.45, (e) => { g.position.set(lerp(p0.x, p0.x - 5 * cote, e), p0.y + e * 3, lerp(p0.z, 13, e)); om.material.opacity = 0.35 * (1 - e); }, E.inQuad); g.visible = om.visible = false;
  }
  // le public tape l'écran ou commente : des doigts invisibles s'enfoncent dans le slime
  tapoter(n = 1) {
    if (!this.gelee.actif || this.phase === 'finale') return; n = Math.min(4, n);
    for (let i = 0; i < n; i++) { const x = alea(-3, 3), z = alea(-3, 3); this.gelee.choc(x, z, 0.55, -0.42); this.gelee.choc(x, z, 1.0, 0.13); if (this.photo && Math.random() < 0.5) this.goutte(x, 0.8, z, this.couleur(x, z), 1.4, 0.07); }
  }

  // ---------- image du tour. source : canvas carré net ; couleurs : N×N×4 (sRGB) ; grilles : [1, 2, 4, …, N]
  preparer(source, couleurs, N, grilles) {
    const px = new Float32Array(N * N * 3); for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) px[i * 3 + k] = lin(couleurs[i * 4 + k]);
    this.photo = { N, px };
    const niv = grilles.map((g) => { const f = N / g, data = new Uint8Array(g * g * 4);
      for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { const s = [0, 0, 0]; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const o = ((y * f + j) * N + x * f + i) * 3; s[0] += px[o]; s[1] += px[o + 1]; s[2] += px[o + 2]; }
        const o = (y * g + x) * 4; for (let k = 0; k < 3; k++) data[o + k] = versSrgb(s[k] / (f * f)); data[o + 3] = 255; }
      return { g, data }; });
    this.gelee.photo(source, niv);
  }
  // photo cachée depuis la régie : on la remplace tout de suite, sans arrêter le tour
  remplacer(source, couleurs) {
    const g = this.g, G = this.gelee, { uDe, uVers, uT } = g, v = [uDe.value, uVers.value, uT.value], gr = G.grilles.slice(); this.preparer(source, couleurs, this.photo.N, gr);
    [uDe.value, uVers.value, uT.value] = v; const n = (x) => G.niv[Math.max(0, gr.indexOf(x))]; g.tAvant.value = n(v[0]); g.tApres.value = n(v[1]);
  }
  poser() {   // valeurs de repos avant un tour
    const g = this.g; Object.entries({ uFus: 0, uPhoto: 0, uMarbre: 1, uVrille: 4.2, uRond: 1, uLarge: 0.62, uHaut: 1.5, uTourne: 0, uTrou: 0, uPop: 0, uCoule: 0, uEcart: 0.07, uT: 0 }).forEach(([k, v]) => { g[k].value = v; });
    g.uGraine.value = Math.random() * 20; this.gelee.u.uY.value = 0; this.gelee.u.uBalai.value = -99; this.gelee.u.uEclat.value = 1; this.gelee.calme(); this.gelee.montrer(true);
  }
  // atterrissage : la boule s'écrase et devient un gros slime carré arrondi
  etaler(ms) { const g = this.g; return tween(ms, (e, p) => { const o = Math.exp(-4.5 * p) * Math.cos(p * 13); g.uLarge.value = 1 - 0.30 * o; g.uHaut.value = 1 + 0.62 * -Math.exp(-5 * p) * Math.sin(p * 13 + 0.9) * 0.9; g.uRond.value = clamp(1 - p * 2.6, 0, 1); if (p >= 1) { g.uLarge.value = g.uHaut.value = 1; } }); }

  // ---------- un tour complet
  async tour({ vitesse = 1, theme = 0, matiere = 'bonbon', finale = 'eclat', graine = 0, retard = 0, cases = 6 }) {
    const B = TEMPS / vitesse, g = this.g, G = this.gelee, gr = G.grilles, N = this.photo.N, nEt = gr.length - 1;
    if (retard > 0) await attendre(retard);                               // départ sur le temps de la musique
    const t0 = now(), jusqua = (b) => attendre(t0 + b * B - now()), reste = (b) => Math.max(1, t0 + b * B - now());
    this.theme(theme); this.poser(); G.matiere(matiere); this.phase = 'chute'; this.cases = cases;
    // 1. chute : une boule marbrée tombe, étirée, et s'écrase
    await tween(reste(1), (e) => { G.u.uY.value = 10 * (1 - e * e); g.uHaut.value = 1.7 + 0.5 * e; this.zoom = 0.8 * (1 - e); });
    G.u.uY.value = 0; this.secousse = 0.4; this.phase = 'gros'; this.emettre('surPose'); this.emettre('surCompte', 1, N * N);
    for (let k = 0; k < 46; k++) { const a = Math.random() * 6.283; this.goutte(Math.cos(a) * 3, 0.4, Math.sin(a) * 3, this.couleur(Math.cos(a) * 2.6, Math.sin(a) * 2.6), 4.2, 0.13); }
    G.choc(0, 0, 2.4, -0.5); G.choc(0, 0, 4.2, 0.25); this.etaler(B * 1.6);
    // 2. divisions : chaque slime se pince et se sépare, dans un ordre qui change à chaque fois
    let b = 2; const durees = gr.slice(1).map((_, i) => (i < 3 ? 1 : 0.5));   // tout tombe sur un temps ou un demi-temps
    const modes = [0, 1, 2, 3, 4, 5, 6].sort((x, y) => ((x * 7 + graine * 3.7) % 5.3) - ((y * 7 + graine * 3.7) % 5.3));
    await jusqua(b); this.phase = 'divise';
    for (let s = 0; s < nEt; s++) {
      const de = gr[s], vers = gr[s + 1], dur = durees[s] * B / 1000, mode = de === 1 ? 0 : modes[s % modes.length], marbre = [1, 0.72, 0.4, 0.15, 0, 0, 0], m0 = marbre[Math.min(s, 6)], m1 = marbre[Math.min(s + 1, 6)];
      g.tAvant.value = G.niv[s]; g.tApres.value = G.niv[s + 1]; g.uDe.value = de; g.uVers.value = vers; g.uMode.value = mode; g.uT.value = 0;
      const etal = de === 1 ? 0 : dur * lerp(0.42, 0.62, s / nEt), du = dur * (de === 1 ? 0.62 : 0.42); g.uEtal.value = etal; g.uDuree.value = du; g.uEcart.value = lerp(0.05, 0.1, s / nEt);
      this.emettre('surDivision', s, nEt, vers); let vu = 0; const tt = etal + du, k2 = (vers / de) ** 2 - 1; b += durees[s];
      await tween(reste(b), (e, p) => {
        const t = p * dur; g.uT.value = t; g.uMarbre.value = lerp(m0, m1, p); g.uVrille.value = lerp(4.2 * (1 - s / nEt) ** 1.6, 4.2 * (1 - (s + 1) / nEt) ** 1.6, p);
        const f = clamp((t - du * 0.6) / Math.max(0.001, tt - du * 0.6), 0, 1), n = Math.round(de * de + de * de * k2 * f);
        if (n !== vu) { const pas = Math.floor(f * Math.min(14, de * de)); if (pas !== this.pasVu) { this.pasVu = pas; this.emettre('surTic', s / nEt + f / nEt); for (let k = 0; k < (s < 3 ? 5 : 3); k++) { const x = alea(-3.4, 3.4), z = alea(-3.4, 3.4); this.goutte(x, 0.4, z, this.couleur(x, z), 1.7, lerp(0.1, 0.055, s / nEt)); } } vu = n; this.emettre('surCompte', n, N * N); }
      });
      this.emettre('surCompte', vers * vers, N * N); this.emettre('surFinPasse', s, nEt); this.secousse = Math.max(this.secousse, 0.1 + 0.02 * s); this.zoom = 0.35;
      const c = [[-2.6, 0], [2.6, 0], [0, -2.6], [0, 2.6]][s % 4]; G.choc(c[0], c[1], 2.6, -0.16); G.choc(0, 0, 4, 0.08);
    }
    g.uDe.value = g.uVers.value = N; g.tAvant.value = g.tApres.value = G.niv[nEt]; g.uT.value = 9; g.uMarbre.value = 0;
    // 3. fusion : les slimes se ressoudent, la photo apparaît nette dans la gelée, un reflet la balaie
    b = Math.ceil(b + 0.4); await jusqua(b); this.phase = 'revele'; this.emettre('surRevele'); this.zoom = -0.9; G.choc(0, 0, 3.4, 0.4); b += 1;
    // 4. la patte appuie deux fois, sur le temps (elle part un peu avant)
    const cote = graine % 2 ? 1 : -1; attendre(0.6 * B).then(() => this.caresser([[2.3 * cote, 0.5], [2.0 * cote, 2.3]], B));
    await tween(reste(b), (e, p) => { g.uFus.value = E.inOutSine(clamp(p * 1.5, 0, 1)); g.uPhoto.value = E.outCubic(clamp(p * 1.4 - 0.15, 0, 1)); G.u.uBalai.value = lerp(-7, 9, p); G.u.uEclat.value = lerp(1, 0.75, p); });
    g.uFus.value = g.uPhoto.value = 1; G.u.uBalai.value = -99;
    b += 2; await jusqua(b);
    // 5. finale
    this.phase = 'finale'; await this[finale](B, t0 + b * B); this.phase = 'vide'; G.montrer(false);
  }

  // A. ÉCLAT : la plaque gonfle, tremble, puis se déchire en une gerbe de grosses gouttes
  async eclat(B) {
    const g = this.g, G = this.gelee; this.emettre('surCharge', 'eclat');
    await tween(B, (e, p) => { const tr = Math.sin(p * 60) * 0.02 * p; g.uHaut.value = 1 + 1.5 * p * p + tr; g.uRond.value = p * 0.8; g.uLarge.value = 1 - 0.1 * Math.sin(p * Math.PI) + 0.06 * p + tr; });
    this.emettre('surExplosion', 'eclat'); this.secousse = 0.8; this.zoom = -1.4; this.gerbe(230, 8, 0.2); this.gerbe(26, 6, 0.42); this.surVitre(6); g.uTrouR.value = 1;
    await tween(B * 0.8, (e) => { g.uTrou.value = 0.05 + e; g.uHaut.value = lerp(2.4, 0.8, e); g.uLarge.value = lerp(1.06, 1.42, e); }, E.outCubic); G.montrer(false); await attendre(B * 0.2);
  }
  gerbe(n, force, r) { for (let k = 0; k < n; k++) { const x = alea(-3.4, 3.4), z = alea(-3.4, 3.4), d = Math.hypot(x, z) + 0.3, v = force * alea(0.4, 1.2); if (this.lg.length > NG - 24) break; this.lg.push({ x, y: 0.8, z, vx: (x / d) * v, vy: alea(5, 15), vz: (z / d) * v, r: r * alea(0.4, 1.7) , c: this.couleur(x, z), sol: 0 }); } }
  // B. TOURBILLON : la photo tourne sur elle-même, se ramasse en boule et saute hors de l'écran
  async tourbillon(B) {
    const g = this.g, G = this.gelee; this.emettre('surCharge', 'tourbillon');
    await tween(B * 1.6, (e, p) => { g.uTourne.value = 9 * p * p; g.uMarbre.value = p; g.uVrille.value = 4 * p; g.uPhoto.value = 1 - p * p; g.uRond.value = clamp(p * 2, 0, 1); g.uLarge.value = lerp(1, 0.36, E.inOutSine(p)); g.uHaut.value = 1 + 2.1 * p * p; if (Math.random() < 0.6) { const a = Math.random() * 6.283; this.goutte(Math.cos(a) * 3 * (1 - p), 0.6, Math.sin(a) * 3 * (1 - p), this.couleur(alea(-3, 3), alea(-3, 3)), 2.4, 0.09); } });
    await tween(B * 0.4, (e) => { g.uHaut.value = lerp(3.1, 1.2, e); g.uLarge.value = lerp(0.36, 0.55, e); }, E.outQuad);
    this.emettre('surExplosion', 'tourbillon'); this.secousse = 0.45; for (let k = 0; k < 70; k++) this.goutte(0, 0.5, 0, this.couleur(alea(-3, 3), alea(-3, 3)), 6, 0.13);
    await tween(B * 0.55, (e, p) => { G.u.uY.value = 24 * p * p; g.uHaut.value = 1.2 + 2 * Math.min(1, p * 4); g.uLarge.value = 0.4; }); G.montrer(false);
  }
  // C. BULLES : la plaque se recoupe en grosses bulles qui éclatent l'une après l'autre
  async bulles(B) {
    const g = this.g, G = this.gelee, n = this.cases; this.emettre('surCharge', 'bulles'); G.choc(0, 0, 3, 0.3); g.uPopG.value = n; g.uMode.value = [0, 2, 3, 6][Math.floor(Math.random() * 4)];
    g.uDe.value = g.uVers.value = n; g.uT.value = 9; g.uEcart.value = 0.05; await tween(B * 0.5, (e) => { g.uFus.value = 1 - e; }, E.outCubic);
    const ordre = this.ordrePop(g.uMode.value, n); let vu = 0;   // le « pop » part quand la bulle disparaît (0,16 après son tour dans le shader)
    await tween(B * 2, (e, p) => { g.uPop.value = 0.001 + p * 1.18;
      while (vu < ordre.length && ordre[vu].o + 0.15 <= g.uPop.value) { const c = ordre[vu++]; if (n < 6 || vu % 2 === 0) this.emettre('surBulle', vu / ordre.length); for (let q = 0; q < 6; q++) this.goutte(c.x, 0.6, c.z, this.couleur(c.x, c.z), 2.4, 0.13); this.secousse = Math.max(this.secousse, 0.12); } });
    this.emettre('surExplosion', 'bulles'); G.montrer(false); await attendre(B * 0.1);
  }
  ordrePop(mode, n) {   // les cases dans l'ordre où elles éclatent (mêmes formules que ordre() dans le shader)
    const l = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const cx = (x + 0.5) / n * 2 - 1, cy = (y + 0.5) / n * 2 - 1;
      const o = mode === 0 ? Math.hypot(cx, cy) / 1.42 : mode === 2 ? (cx + cy) * 0.25 + 0.5 : mode === 3 ? (((Math.atan2(cy, cx) / 6.2832 + 0.75) % 1) + 1) % 1 : (y * n + (y % 2 ? n - 1 - x : x)) / (n * n);
      l.push({ o, x: cx * W / 2, z: cy * W / 2 }); }
    return l.sort((a, b) => a.o - b.o);
  }
  // D. COULÉE : la photo fond, les couleurs se mélangent, la gelée coule et s'amincit
  async coulee(B) {
    const g = this.g, G = this.gelee; this.emettre('surCharge', 'coulee'); g.uTrouR.value = 0;
    await tween(B * 1.9, (e, p) => { g.uCoule.value = p * p; g.uTourne.value = 2.6 * p * p; g.uLarge.value = 1 + 0.38 * E.inOutSine(p); g.uHaut.value = 1 - 0.35 * p; g.uTrou.value = Math.max(0, p - 0.45) * 1.9; g.uMarbre.value = p; g.uVrille.value = p * 3; g.uPhoto.value = 1 - 0.8 * p * p;
      if (Math.random() < 0.7) { const a = Math.random() * 6.283; this.goutte(Math.cos(a) * 4, 0.3, Math.sin(a) * 4, this.couleur(Math.cos(a) * 3, Math.sin(a) * 3), 1.6, 0.12); } });
    this.emettre('surExplosion', 'coulee'); G.montrer(false);
  }

  // ---------- attente (personne dans la file) : un gros slime marbré respire, la patte joue avec
  attente(t) {
    if (this.phase !== 'attente') {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#ff6fb5'; x.fillRect(0, 0, 128, 128);
      ['#ff3f98', '#b36bff', '#ffd1ea', '#ff9ccb', '#7a5cff', '#fff0fa', '#ff5fa2', '#4fd8ff'].forEach((k, i) => { x.fillStyle = k; x.beginPath(); x.arc(20 + (i * 47) % 100, 14 + (i * 71) % 104, 24, 0, 7); x.fill(); });
      this.preparer(c, x.getImageData(0, 0, 128, 128).data, 128, [1, 2]); this.poser(); this.gelee.matiere('paillettes'); this.phase = 'attente'; this.g.uRond.value = 0; this.tPatte = t + 1500; this.etaler(900);
    }
    const g = this.g; g.uHaut.value += (1.05 + 0.1 * Math.sin(t / 620) - g.uHaut.value) * 0.1; g.uVrille.value = 4 + 1.5 * Math.sin(t / 5000);
    if (t > this.tPatte && !this.patte.visible) { this.tPatte = t + 3800; this.caresser([[(this.cotePatte = -(this.cotePatte || 1)) * alea(1, 2.4), alea(-1, 2)], [this.cotePatte * alea(1, 2.4), alea(-1, 2)]], 620); }
  }

  // ---------- image
  image(t) {
    const dt = Math.min(0.05, (t - (this.tPrec ?? t)) / 1000); this.tPrec = t;
    this.majGouttes(dt); this.gelee.calculer(t, dt);
    // caméra fixe : respiration, secousse et zoom bougent l'image entière (décor compris)
    this.secousse = Math.max(0, this.secousse - dt * 1.9); this.zoom += (0 - this.zoom) * Math.min(1, dt * 6);
    const sx = Math.sin(t / 13) * this.secousse * 15, sy = Math.cos(t / 11) * this.secousse * 17;
    const z = Math.max(1.018, 1.026 - this.zoom * 0.028 + Math.sin(t / 2400) * 0.004);   // toujours > 1 : jamais de bord vide
    const tr = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${z.toFixed(4)})`; if (tr !== this.trPrec) { this.canvas.style.transform = tr; this.trPrec = tr; }
    this.r.render(this.s, this.cam);
    if (this.mascotte && this.mascotte.visible && this.cadreMochi) {   // Mochi dans son cadre (fixe à l'écran : on compense le mouvement)
      const [cx, cy, cl, ch] = this.cadreMochi, X = 540 + (cx - 540 - sx) / z, Y = 960 + (cy - 960 - sy) / z, l = cl / z, h = ch / z;
      this.mascotte.rendre(this.r, t, Math.round(X), Math.round(1920 - Y - h), Math.round(l), Math.round(h));
    }
  }
  activerMascotte(oui) { if (oui && !this.mascotte) this.mascotte = new Mascotte(this.env); if (this.mascotte) this.mascotte.visible = !!oui; return this.mascotte; }
}
