// Scène 3D du Sabre Pixel (Three.js) : décor (image Blender), bloc (bloc.js), sabre (sabre.js), éclats, étincelles,
// traits de lumière. Un tour se joue comme un morceau de musique : B = un temps (128 BPM). Le bloc tombe, le sabre sort
// du fourreau, découpe en croix de plus en plus fin (1 → 4 → 16 …), la photo se révèle, les cubes se retournent en or,
// puis une des quatre finales. main.js s'occupe des textes et des sons (rappels : surPose, surDegaine, surCoupe, surTic,
// surCompte, surFinPasse, surRevele, surOr, surCharge, surTrait, surClic, surTranche, surExplosion).
import * as THREE from 'three';
import { now, tween, attendre, E, lerp } from './horloge.js';
import { Bloc, W, H } from './bloc.js';
import { Sabres, ACIERS, L } from './sabre.js';
import { Mascotte } from './mascotte.js';
import { Post } from './post.js';
import { PROFILS } from './profils.js';
import { Decor } from './decor.js';
import { Ambiance } from './ambiance.js';
import { cible, FORMES } from './formes.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const versSrgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const alea = (a, b) => a + Math.random() * (b - a);
export const TEMPS = 60000 / 128;        // un temps de la musique du jeu (128 BPM), en millisecondes
export const FINALES = ['iai', 'tempete', 'tranches', 'impact', 'forme'];
export { ACIERS };
export const THEMES = [
  { nom: 'DOJO', ciel: '#ffe9cf', sol: '#8a4a26', cle: '#fff0da', force: 3.0, amb: 0.75, env: 0.55, nuit: 0, ombre: 0.5 },
  { nom: 'SAKURA', ciel: '#fff0f6', sol: '#3f9a8a', cle: '#fff6f2', force: 3.0, amb: 0.85, env: 0.6, nuit: 0, ombre: 0.42 },
  { nom: 'NÉON', ciel: '#8fa4ff', sol: '#40104a', cle: '#e4e6ff', force: 2.1, amb: 0.75, env: 0.75, nuit: 1, ombre: 0.7 },
  { nom: 'BRAISE', ciel: '#ffc9a0', sol: '#6a1a08', cle: '#ffe2c8', force: 2.6, amb: 0.7, env: 0.65, nuit: 0.6, ombre: 0.65 },
  { nom: 'GLACE', ciel: '#eaf6ff', sol: '#3f78b8', cle: '#f6fbff', force: 2.9, amb: 0.85, env: 0.6, nuit: 0, ombre: 0.42 },
];
// la pierre dans laquelle la photo se change avant la finale (change à chaque tour)
export const PIERRES = [['#ffab1a', '#ffe98a'], ['#f01436', '#ff8a9a'], ['#1668ff', '#8ad4ff'], ['#0fc46a', '#b4ffcf'], ['#9a3dff', '#e6b8ff']];
// pierres qui ressortent sur chaque décor (la première sert à la grande fusion)
const ACCORDS = [[1, 2, 3], [1, 4, 0], [2, 4, 0], [3, 2, 0], [4, 0, 1]];
const NE = 620, NI = 520, NT = 160;      // éclats, étincelles, traits de lumière au plus

// studio photo : grande lumière douce en haut, deux bandes nettes (reflets qui glissent sur la lame et sur les cubes), sol sombre
function studio() {
  const s = new THREE.Scene(), b = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
  const g = new THREE.SphereGeometry(20, 32, 24), p = g.attributes.position, col = []; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 20, k = h > 0 ? 0.32 + 0.3 * h : 0.32 + 0.24 * h; col.push(k, k, k * 1.04); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, l, h, k, c] of [[-5.5, 11, -7.5, 3.2, 9, 5, '#ffffff'], [7, 12, -1, 2.2, 10, 4, '#fff2e0'], [0, 10, 10, 12, 4, 2.6, '#ffffff'], [-13, 4, 2, 3, 9, 4, '#e8f2ff'], [13, 3, 4, 3, 9, 4, '#ffe9d8']]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), b(c, k)); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(0.5); s.add(m); }
  return s;
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.setPixelRatio(1); this.r.setSize(1080, 1920, false); this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.0;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.s = new THREE.Scene();
    // point de vue de départ = celui de blender/construire_decors.py ; elle bouge ensuite un peu autour (majCamera)
    this.cam = new THREE.PerspectiveCamera(34, 1080 / 1920, 0.1, 200); this.cam.position.set(0, 24.6, 11.2); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld();
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(studio(), 0.01).texture; this.s.environment = this.env;
    this.amb = new THREE.HemisphereLight('#ffffff', '#665566', 0.8); this.s.add(this.amb);
    const c = this.cle = new THREE.DirectionalLight('#fff3e6', 3); c.position.set(-0.42, 0.80, 0.43).multiplyScalar(30); c.castShadow = true; c.shadow.mapSize.set(2048, 2048); c.shadow.bias = -0.0006; c.shadow.normalBias = 0.02; c.shadow.radius = 3; Object.assign(c.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 8, far: 50 }); this.s.add(c);
    // ombres portées sur l'image du décor : dessus du billot (y 0) et sol (y −0,62)
    this.ombres = [[8.3, 0.002], [40, -0.62]].map(([t, y]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(t, t).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5, depthWrite: false })); m.position.y = y; m.receiveShadow = true; m.renderOrder = y < 0 ? -2 : -1; this.s.add(m); return m; });
    this.secousse = 0; this.zoom = 0; this.rappels = {}; this.profil = 0; this.nImage = 0; this.phase = 'vide'; this.sombre = 1; this.sombreCible = 1;
    this.bloc = new Bloc(this.s); this.u = this.bloc.u; this.sabres = new Sabres(this.s, this.env, 4);
    this.post = new Post(this.r); this.decor = new Decor(this.s, this.cam); this.air = new Ambiance(this.s); this.temps = 1; this.tAir = 0;
    // caméra : az = tourne autour (rad), el = hauteur (rad, + = plus haut), d = distance (1 = départ), ro = roulis ; vueC = but, vue = maintenant
    this.vue = { az: 0, el: 0, d: 1, ro: 0, x: 0, z: 0 }; this.vueC = { ...this.vue }; this.vueV = 4;
    this.fonds(); this.particules();
  }
  on(nom, f) { this.rappels[nom] = f; }
  emettre(nom, ...a) { const f = this.rappels[nom]; if (f) f(...a); }
  get gpu() { try { const gl = this.r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'WebGL'; } catch { return 'WebGL'; } }

  // ---------- décors (blender/construire_decors.py)
  fonds() {
    this.s.background = new THREE.Color('#120a0c'); this.chargement = Promise.all(THEMES.map((_, i) => this.decor.charger(i))); this.theme(0);
  }
  theme(i) {
    const t = THEMES[this.iTheme = i % THEMES.length]; this.decor.choisir(this.iTheme); this.air.theme(this.iTheme);
    this.amb.color.set(t.ciel); this.amb.groundColor.set(t.sol); this.amb.intensity = t.amb; this.cle.color.set(t.cle); this.cle.intensity = t.force; this.s.environmentIntensity = t.env; this.u.uNuit.value = t.nuit; this.ombres.forEach((m) => { m.material.opacity = t.ombre; });
  }
  // la caméra vise un nouveau point de vue ; v = vivacité
  viser(o = {}, v = 4) { Object.assign(this.vueC, { az: 0, el: 0, d: 1, ro: 0, x: 0, z: 0 }, o); this.vueV = v; }
  majCamera(dt, t) {
    const V0 = this.vue, C = this.vueC, k = 1 - Math.exp(-dt * this.vueV); for (const n in V0) V0[n] += (C[n] - V0[n]) * k;
    const s = t / 1000, q = Math.min(1, this.secousse) ** 1.5, b = (f, p) => Math.sin(s * f + p) * 0.6 + Math.sin(s * f * 1.73 + p * 2.1) * 0.4;
    const az = V0.az + 0.020 * b(0.5, 0) + q * 0.012 * b(61, 1), el = 1.1434 + V0.el + 0.010 * b(0.37, 2), d = 27.03 * V0.d * (1 + this.zoom * 0.026) * (1 + 0.004 * b(0.6, 4)), x = V0.x + q * 0.34 * b(47, 5), z = V0.z + q * 0.40 * b(53, 6);
    this.cam.position.set(x + Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d); this.cam.up.set(0, 1, 0); this.cam.lookAt(x, 0, z); this.cam.rotateZ(V0.ro + q * 0.010 * b(43, 7)); this.cam.updateMatrixWorld();
  }
  // point 3D → fraction de l'écran (pour centrer l'onde de choc)
  ecran(x, y, z) { const v = V(x, y, z).project(this.cam); return [v.x / 2 + 0.5, v.y / 2 + 0.5]; }
  choc(force = 1, y = 1) { const [a, b] = this.ecran(0, y, 0); this.post.choc(a, b, force); this.post.u.uAberr.value = Math.max(this.post.u.uAberr.value, force); }
  acier(i) { this.sabres.acier(i); this.u.uLame.value.set(this.sabres.a.lueur); this.traits.material.uniforms.c.value.set(this.sabres.a.lueur); this.lueur = new THREE.Color(this.sabres.a.lueur); this.post.u.uLame.value.copy(this.lueur); this.iAcier = i; }
  // profil d'affichage (profils.js) : 0 = haute … 3 = éco
  qualite(n) {
    n = clamp(n, 0, PROFILS.length - 1); if (n === this.profil) return; this.profil = n; const p = PROFILS[n], c = this.cle; this.post.regler(p); this.bloc.regler(p); this.decor.finesse(p.decor);
    c.castShadow = p.ombre > 0; if (p.ombre && c.shadow.mapSize.x !== p.ombre) { c.shadow.mapSize.set(p.ombre, p.ombre); if (c.shadow.map) { c.shadow.map.dispose(); c.shadow.map = null; } }
    this.ombres.forEach((m) => { m.visible = p.ombre > 0; });
  }
  get maxCubes() { return PROFILS[this.profil].max; }
  // Chronomètre au démarrage : une image difficile (pierre taillée plein écran) au profil moyen, en attendant vraiment la carte graphique.
  // Prépare aussi textures et programmes, pour que rien ne se charge au milieu d'une découpe.
  mesurer() {
    const gl = this.r.getContext(), px = new Uint8Array(4), av = this.profil, N = 64, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#b07050'; g.fillRect(0, 0, N, N);
    this.decor.tex.forEach((t) => { if (t) this.r.initTexture(t); }); this.qualite(1); this.preparer(c, g.getImageData(0, 0, N, N).data, N, [1, 2, 4, 8, 16, 32, 64]); this.poser(); this.acier(0); const u = this.u; u.uDe.value = u.uVers.value = N; u.uTour.value = 1; u.uBalai.value = 0;
    const une = () => { this.post.scene(this.s, this.cam); this.post.finir(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, l = [];
    une(); const t0 = performance.now(); for (let i = 0; i < 9 && (i < 2 || performance.now() - t0 < 1500); i++) { const a = performance.now(); une(); l.push(performance.now() - a); }
    this.bloc.montrer(false); this.qualite(av); l.sort((a, b) => a - b); return l[l.length >> 1];
  }

  // ---------- éclats (petits cubes), étincelles (traits additifs), traits de lumière (lames d'énergie)
  particules() {
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); this.s.add(m); return m; };
    this.mEclats = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), NE);
    this.mEtinc = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), NI); this.mEtinc.renderOrder = 7;
    this.ec = []; this.et = []; this.tr = [];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const n of ['iA', 'iB', 'iP']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(NT * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.traits = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#a9dcff') } },
      vertexShader: `attribute vec3 iA, iB, iP; varying vec2 u; varying vec2 q; void main(){ u = position.xy; q = iP.yz; vec3 d = normalize(iB - iA), m = mix(iA, iB, u.x), v = normalize(cameraPosition - m), l = normalize(cross(d, v)); gl_Position = projectionMatrix * viewMatrix * vec4(m + l * u.y * iP.x, 1.0); }`,
      fragmentShader: `varying vec2 u; varying vec2 q; uniform vec3 c; void main(){ float t = q.y > 0.5 ? pow(u.x, 1.5) * smoothstep(1.0, 0.985, u.x) : smoothstep(0.0, 0.12, u.x) * smoothstep(1.0, 0.88, u.x); float y = abs(u.y) / max(0.05, q.y > 0.5 ? 0.25 + 0.75 * u.x : 1.0);
        float n = exp(-y * y * 70.0), h = exp(-y * 4.5) * 0.45; gl_FragColor = vec4((vec3(1.0) * n * 3.2 + c * h * 2.0) * t * q.x, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 }` }));
    this.traits.frustumCulled = false; this.traits.renderOrder = 8; this.s.add(this.traits);
    this.tmp = { m: new THREE.Matrix4(), p: V(0, 0, 0), q: new THREE.Quaternion(), s: V(1, 1, 1), d: V(0, 0, 0), h: V(1, 0, 0), e: new THREE.Euler() };
  }
  eclat(x, y, z, c, force = 3, t = 0.09) { if (this.ec.length > NE - 4) return; const a = Math.random() * 6.283, v = force * alea(0.3, 1.2); this.ec.push({ x, y, z, vx: Math.cos(a) * v, vy: alea(2.5, 5) + Math.random() * force, vz: Math.sin(a) * v, r: t * alea(0.5, 1.5), c, w: alea(-12, 12), a: Math.random() * 6, v: 0 }); }
  etincelle(x, y, z, dx, dz, force = 6) { if (this.et.length > NI - 4) return; const a = Math.random() * 6.283, v = alea(0.2, 0.7) * force; this.et.push({ x, y, z, vx: dx * force * alea(0.4, 1.2) + Math.cos(a) * v, vy: alea(1, 6), vz: dz * force * alea(0.4, 1.2) + Math.sin(a) * v, t: 0, d: alea(0.18, 0.5) * (Math.random() < 0.2 ? 2 : 1) }); }
  trait(A, B, { l = 0.22, ms = 260, tenue = 0, tete = 0, fin = 1 } = {}) { if (this.tr.length < NT) this.tr.push({ A, B, l, ms: ms / 1000, tenue: tenue / 1000, tete, t: 0, fin }); }
  couleur(x, z) { const { N, px } = this.photo, i = clamp(Math.floor((x / W + 0.5) * N), 0, N - 1), j = clamp(Math.floor((z / W + 0.5) * N), 0, N - 1), o = (j * N + i) * 3; return [px[o], px[o + 1], px[o + 2]]; }
  majParticules(dt) {
    const { m, p, q, s, d, h, e } = this.tmp;
    const envoi = (M, n) => { M.count = n; M.visible = n > 0; if (n) for (const [a, t] of [[M.instanceMatrix, 16], [M.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * t); a.needsUpdate = true; } };
    let n = 0; const met = (M, c, k = 1) => { m.compose(p, q, s); m.toArray(M.instanceMatrix.array, n * 16); const K = M.instanceColor.array; K[n * 3] = c[0] * k; K[n * 3 + 1] = c[1] * k; K[n * 3 + 2] = c[2] * k; n++; };
    this.ec = this.ec.filter((g) => { g.vy -= 26 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.a += g.w * dt; g.v += dt; const surBillot = Math.abs(g.x) < 4.15 && Math.abs(g.z) < 4.15, sol = (surBillot ? 0 : -0.62) + g.r / 2; if (g.y < sol && g.vy < 0) { g.y = sol; g.vy *= -0.38; g.vx *= 0.6; g.vz *= 0.6; g.w *= 0.4; } const f = clamp((1.5 - g.v) / 0.3, 0, 1); if (f <= 0) return false; p.set(g.x, g.y, g.z); q.setFromEuler(e.set(g.a, g.a * 0.7, 0)); s.setScalar(g.r * f); met(this.mEclats, g.c); return true; }); envoi(this.mEclats, n);
    n = 0; const c = this.lueur ? [this.lueur.r, this.lueur.g, this.lueur.b] : [1, 1, 1];
    this.et = this.et.filter((g) => { g.t += dt; if (g.t > g.d) return false; g.vy -= 16 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; if (g.y < 0.03 && g.vy < 0) { g.y = 0.03; g.vy *= -0.45; g.vx *= 0.7; g.vz *= 0.7; } d.set(g.vx, g.vy, g.vz); const v = d.length(); q.setFromUnitVectors(h, d.multiplyScalar(1 / (v || 1))); const k = 1 - g.t / g.d; p.set(g.x, g.y, g.z); s.set(0.06 + v * 0.035, 0.026, 0.026); met(this.mEtinc, [lerp(c[0], 1, 0.5), lerp(c[1], 1, 0.4), lerp(c[2], 1, 0.4)], k * 4.5); return true; }); envoi(this.mEtinc, n);
    const g = this.traits.geometry, A = g.attributes.iA.array, B = g.attributes.iB.array, P = g.attributes.iP.array; n = 0;
    this.tr = this.tr.filter((x) => { x.t += dt; const k = x.t < x.tenue ? 0 : (x.t - x.tenue) / x.ms; if (k >= 1) return false; A.set([x.A.x, x.A.y, x.A.z], n * 3); B.set([x.B.x, x.B.y, x.B.z], n * 3); P.set([x.l * (1 - 0.6 * k) * lerp(1, x.fin, clamp(x.t / 0.14, 0, 1)), (1 - k) ** 1.5 * 1.3, x.tete], n * 3); n++; return true; });
    for (const x of this.fronts || []) { if (n >= NT) break; A.set([x.A.x, x.A.y, x.A.z], n * 3); B.set([x.B.x, x.B.y, x.B.z], n * 3); P.set([x.l, 1.1, 1], n * 3); n++; }
    g.instanceCount = n; this.traits.visible = n > 0; if (n) for (const k of ['iA', 'iB', 'iP']) g.attributes[k].needsUpdate = true;
  }
  // le public tape l'écran ou commente : de petites entailles de lumière sur le bloc
  tapoter(n = 1) {
    if (!this.bloc.actif || this.phase === 'finale' || !this.photo) return; n = Math.min(4, n);
    if (this.phase === 'revele' || (this.phase !== 'or' && this.u.uVers.value >= 24)) { for (let k = 0; k < 7 * n; k++) { const c = Math.random() < 0.5 ? -1 : 1, d = alea(-W / 2, W / 2); this.etincelle(c * W / 2, H, d, c, alea(-0.4, 0.4), 5); } return; }   // le visage se devine déjà (24×24) ou la photo est nette : pas d'entaille sur un visage, seulement des étincelles sur les côtés
    for (let i = 0; i < n; i++) { const x = alea(-2.8, 2.8), z = alea(-2.8, 2.8), a = alea(0.4, 1.1) * (Math.random() < 0.5 ? 1 : -1), l = alea(0.7, 1.2), dx = Math.cos(a) * l, dz = Math.sin(a) * l; this.trait(V(x - dx, H + 0.1, z - dz), V(x + dx, H + 0.1, z + dz), { l: 0.16, ms: 240 }); for (let k = 0; k < 5; k++) this.etincelle(x, H + 0.1, z, dx * 0.4, dz * 0.4, 3); const c = this.couleur(x, z); for (let k = 0; k < 3; k++) this.eclat(x, H, z, c, 1.6, 0.08); }
  }

  // ---------- image du tour. source : canvas carré net ; couleurs : N×N×4 (sRGB) ; grilles : [1, 2, 4, …, N]
  preparer(source, couleurs, N, grilles) {
    const px = new Float32Array(N * N * 3); for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) px[i * 3 + k] = lin(couleurs[i * 4 + k]);
    this.photo = { N, px };
    const niv = grilles.map((g) => { const f = N / g, data = new Uint8Array(g * g * 4);
      for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { const s = [0, 0, 0]; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const o = ((y * f + j) * N + x * f + i) * 3; s[0] += px[o]; s[1] += px[o + 1]; s[2] += px[o + 2]; }
        const o = (y * g + x) * 4; for (let k = 0; k < 3; k++) data[o + k] = versSrgb(s[k] / (f * f)); data[o + 3] = 255; }
      return { g, data }; });
    this.bloc.photo(source, niv, N);
  }
  // photo cachée depuis la régie : on la remplace tout de suite, sans arrêter le tour
  remplacer(source, couleurs) {
    const u = this.u, B = this.bloc, gr = B.grilles.slice(), v = [u.uDe.value, u.uVers.value], n0 = u.uN.value; this.preparer(source, couleurs, this.photo.N, gr); B.mailler(n0);
    const n = (x) => B.niv[Math.max(0, gr.indexOf(x))]; u.tAvant.value = n(v[0]); u.tApres.value = n(v[1]);
  }
  poser() {   // valeurs de repos avant un tour
    Object.entries({ uDe: 1, uVers: 1, uA: 9, uB: 9, uDur: 0.2, uEcart: 0.055, uCalme: 1, uGlisse: 0, uEclat: 0, uHD: 0, uVague: 0, uTour: 0, uCubes: 0, uSaut: 0, uForme: 0, uTourne: 0, uMotif: 1, uBalai: -99, uHaut: H }).forEach(([k, v]) => { this.u[k].value = v; });
    this.u.uGraine.value = Math.random() * 20; this.u.uLigne.value.forEach((l) => l.set(0, 0, 0, 0)); this.sabres.ranger(); this.sabres.groupes.forEach((g) => { g.tr.material.uniforms.f.value = 1; }); this.sabres.fourreau.visible = false; this.fronts = []; this.sombreCible = 1; this.bloc.montrer(true);
  }

  // souffle coloré du sabre le long d'une coupe (la couleur dépend du sabre : c'est ce que le live débloque)
  energie(x, z, dx, dz, n = 1) { if (!this.iAcier) return; const c = this.lueur; for (let i = 0; i < n; i++) this.air.bouffee(x + alea(-0.3, 0.3), H + 0.1, z + alea(-0.3, 0.3), dx + alea(-1, 1), alea(0.5, 2), dz + alea(-1, 1), [c.r * 1.6 + 0.1, c.g * 1.6 + 0.1, c.b * 1.6 + 0.1], { t: 0.45, grossit: 2.2, d: 0.42, o: 0.30, lumiere: true });
    if (this.iAcier === 5 && Math.random() < 0.35) this.eclair(V(x, H + 0.2, z), V(x + alea(-3, 3), H + 0.2, z + alea(-3, 3))); }
  eclair(A, B) { let p = A; const n = 6; for (let i = 1; i <= n; i++) { const q = A.clone().lerp(B, i / n); if (i < n) q.add(V(alea(-0.4, 0.4), 0, alea(-0.4, 0.4))); this.trait(p, q, { l: 0.16, ms: 170 }); p = q; } }
  poussiere(n, r, v, o = 0.3) { const c = new THREE.Color(THEMES[this.iTheme].ciel); for (let k = 0; k < n; k++) { const a = (k + Math.random()) / n * 6.283, m = r / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); this.air.bouffee(Math.cos(a) * m, 0.2, Math.sin(a) * m, Math.cos(a) * v, 0.8, Math.sin(a) * v, [c.r * 0.8, c.g * 0.8, c.b * 0.8], { t: 0.6, grossit: 2.4, d: 0.75, o }); } }
  // l'explosion commence vite, passe au ralenti, puis repart : ms = durée réelle, lent = vitesse au plus lent
  async exploser(ms, { lent = 0.2, de = 0.14, a = 0.56, fin = 1.5 } = {}, f = null) {
    let te = 0.001, av = now(); const v = (p) => (p < de ? 1.15 : p < de + 0.08 ? lerp(1.15, lent, (p - de) / 0.08) : p < a ? lent : p < a + 0.16 ? lerp(lent, fin, ((p - a) / 0.16) ** 2) : fin);
    await tween(ms, (e, p) => { const n = now(); this.temps = v(p); te += (n - av) / 1000 * this.temps; av = n; this.u.uEclat.value = te; if (f) f(p, te); }); this.temps = 1;
  }

  // ---------- gestes du sabre
  // coupe droite : axe 0 = ligne x constante (la lame va d'avant en arrière), axe 1 = ligne z constante ; f = avancée 0..1 de la pointe
  poseCoupe(i, axe, ligne, sens, f) {
    const s = -W / 2 + W * (sens > 0 ? f : 1 - f), P = axe === 0 ? V(ligne, H * 0.8, s) : V(s, H * 0.8, ligne), dir = axe === 0 ? V(0, 0.42, sens) : V(sens, 0.42, 0); dir.negate();
    this.sabres.placer(i, P, dir, axe === 0 ? V(0.8, -0.62, 0) : V(0, -0.7, 0.75));
  }
  // dégainer / rengainer : sabre et fourreau en travers, au premier plan ; k = 0 dedans, 1 sorti
  poseFourreau(k, { y = 4.6, z = 2.6, x = 0 } = {}) {
    const dir = V(-1, -0.12, -0.34).normalize(), tr = V(0.34, -0.55, -1).normalize(), P = V(x + 2.6, y, z + 0.9);
    this.sabres.matrice(this.sabres.fourreau, P, dir, tr, 0); this.sabres.fourreau.visible = true;
    this.sabres.placer(0, P.clone().addScaledVector(dir, -k * (L * 1.02)), dir, tr, { s: 0, trace: k > 0.05 && k < 0.98 });
  }

  // ---------- un tour complet
  async tour({ forme = 'coeur', lettre = 'A', vitesse = 1, theme = 0, matiere = 'laque', finale = 'iai', graine = 0, retard = 0, acier = 0, gens = false }) {
    const B = TEMPS / vitesse, u = this.u, gr = this.bloc.grilles, N = this.photo.N, nEt = gr.length - 1, S = this.sabres;
    if (retard > 0) await attendre(retard);                               // départ sur le temps de la musique
    const t0 = now(), jusqua = (b) => attendre(t0 + b * B - now()), reste = (b) => Math.max(1, t0 + b * B - now());
    if (this.phase !== 'vide' || this.dejaVu) this.post.trancher(B * 1.15, graine % 2 ? 0.42 : -0.42); this.dejaVu = true; this.emettre('surBascule');
    this.theme(theme); this.acier(acier); this.poser(); this.air.cache = 0; this.viser({ el: -0.10, d: 0.97, az: graine % 2 ? 0.10 : -0.10 }, 9); this.bloc.matiere(matiere); this.phase = 'chute'; { const [a, c] = PIERRES[ACCORDS[this.iTheme][gens ? 0 : graine % 3]]; u.uOr.value.set(a); u.uOr2.value.set(c); }
    this.bloc.mailler(1);
    // 1. le bloc tombe sur le billot
    await tween(reste(1), (e) => { u.uSaut.value = 11 * (1 - e * e); this.zoom = 0.8 * (1 - e); });
    u.uSaut.value = 0; this.secousse = 0.75; this.phase = 'gros'; this.emettre('surPose'); this.poussiere(20, 3.9, 6, 0.34); this.choc(0.35, 0); this.air.u.uSouffle.value = 0.5; this.viser({ el: -0.05, d: 0.99, az: graine % 2 ? 0.05 : -0.05 }, 3); this.emettre('surCompte', 1, N * N);
    for (let k = 0; k < 60; k++) { const c = Math.random() < 0.5, a = alea(-W / 2, W / 2), b = (Math.random() < 0.5 ? -1 : 1) * W / 2; this.eclat(c ? a : b, 0.2, c ? b : a, this.couleur(c ? a * 0.9 : b * 0.9, c ? b * 0.9 : a * 0.9), 3.4, 0.12); }
    tween(B * 0.8, (e, p) => { u.uSaut.value = 0.35 * Math.abs(Math.sin(p * 6.283)) * (1 - p); });
    // 2. le sabre sort du fourreau
    this.emettre('surDegaine'); await tween(reste(2), (e, p) => { const a = E.outCubic(clamp(p / 0.35, 0, 1)), k = E.inCubic(clamp((p - 0.35) / 0.55, 0, 1)); this.poseFourreau(k, { x: lerp(-9, 0, a) + (p > 0.9 ? (p - 0.9) * 40 : 0) }); if (k > 0.05 && k < 0.95) for (let i = 0; i < 2; i++) this.etincelle(2.6 + alea(-0.2, 0.2), 4.7, 3.5, 0.8, 0, 5); });
    S.fourreau.visible = false; S.ranger(); S.couperTraces();
    this.viser({ el: -0.12, d: 0.95, az: graine % 2 ? -0.13 : 0.13, ro: graine % 2 ? 0.025 : -0.025 }, 6);
    // 3. découpe en croix : à chaque étape, une volée de coupes en x puis une en z
    let b = 2; const durees = gr.slice(1).map((_, i) => (i === 0 ? 2 : i < 3 ? 1 : 0.5)); this.phase = 'divise';
    for (let s = 0; s < nEt; s++) {
      const de = gr[s], vers = gr[s + 1], D = durees[s] * B / 1000, dur = D * 0.42, sa = (s + graine) % 2 ? 1 : -1, sb = (s + graine) % 3 ? 1 : -1, pas = W / vers, f = vers / de;
      const lignes = []; for (let k = 1; k < vers; k++) if (k % f) lignes.push(-W / 2 + k * pas);
      this.bloc.mailler(vers); Object.entries({ uDe: de, uVers: vers, uA: 0, uB: -9, uDur: dur, uSensA: sa, uSensB: sb, uCalme: 0, uEcart: vers > 24 ? 0.03 : 0.055 }).forEach(([k, v]) => { u[k].value = v; }); u.tAvant.value = this.bloc.niv[s]; u.tApres.value = this.bloc.niv[s + 1];
      // à partir de 32×32 le visage se devine : plus de lame au-dessus, seule une vague de lumière découpe
      const lames = vers > 24 ? [] : lignes.length <= 2 ? lignes : [lignes[Math.floor(lignes.length / 2)]], y = H + 0.06; let vuA = -1, vuB = -1; b += durees[s]; const m0 = u.uMotif.value, m1 = [0.9, 0.7, 0.45, 0.2, 0.06, 0, 0, 0][Math.min(s, 7)];
      this.emettre('surCoupe', s, nEt, 0, lignes.length); if (s) { const g = Math.max(0, 1 - s / 4.5), c = (s + graine) % 2 ? 1 : -1; this.viser({ az: c * (0.12 * g + 0.012), el: -0.11 * g, d: 0.95 + 0.05 * (1 - g), ro: -c * 0.022 * g }, 7); }
      let bFait = false;
      await tween(reste(b), (e, p) => {
        const t = p * D, tb = t - D * 0.5; u.uA.value = t; u.uB.value = tb; u.uCalme.value = clamp((p - 0.86) / 0.14, 0, 1); u.uMotif.value = lerp(m0, m1, p); this.fronts = [];
        if (!bFait && tb >= 0) { bFait = true; S.couperTraces(); this.emettre('surCompte', de * vers, N * N); this.emettre('surCoupe', s, nEt, 1, lignes.length); }
        for (const [axe, tt, sens] of [[0, t, sa], [1, tb, sb]]) {
          const q = tt / dur, vu = q > -0.18 && q < (axe ? 1.4 : 1.19);
          for (let i = 0; i < 2; i++) { const g = axe * 2 + i; if (vu && i < lames.length) this.poseCoupe(g, axe, lames[i], sens, q); else S.ranger(g); }
          if (q > 0 && q < 1.25) { const a = -W / 2 + W * clamp(sens > 0 ? q : 1 - q, 0, 1), z = -W / 2 + W * clamp(sens > 0 ? q - 0.55 : 1.55 - q, 0, 1);
            if (Math.abs(a - z) > 0.05) { const li = lignes.length > 24 ? lignes.filter((_, k) => k % 2 === 0) : lignes, l = clamp(0.34 / Math.sqrt(lignes.length), 0.07, 0.3); for (const x of li) this.fronts.push(axe === 0 ? { A: V(x, y, z), B: V(x, y, a), l } : { A: V(z, y, x), B: V(a, y, x), l }); }
            if (q < 1) { const n = lignes.length > 2 ? 5 : 4; for (let k = 0; k < n; k++) { const x = lignes[Math.floor(Math.random() * lignes.length)]; if (axe === 0) this.etincelle(x, y, a, 0, -sens * 0.5); else this.etincelle(a, y, x, -sens * 0.5, 0); if (k < 2) { const c = axe === 0 ? this.couleur(x, a) : this.couleur(a, x); this.eclat(axe === 0 ? x : a, H, axe === 0 ? a : x, c, 1.5, lerp(0.12, 0.07, s / nEt)); } } }
            const pt = Math.floor(clamp(q, 0, 1) * Math.min(7, de + 2)); if (axe === 0 ? pt !== vuA : pt !== vuB) { if (axe === 0) vuA = pt; else vuB = pt; if (s < 5) { if (axe === 0) this.energie(lames[0] ?? 0, a, 0, -sens * 2); else this.energie(a, lames[0] ?? 0, -sens * 2, 0); } this.emettre('surTic', s / nEt + 0.5 * axe / nEt + q * 0.4 / nEt); } }
        }
      });
      this.fronts = []; this.emettre('surCompte', vers * vers, N * N); this.emettre('surFinPasse', s, nEt); this.secousse = Math.max(this.secousse, 0.34 - 0.02 * s); this.zoom = 0.5; if (s < 3) this.poussiere(8, 3.9, 4, 0.2);
    }
    this.bloc.mailler(N); u.uDe.value = u.uVers.value = N; u.tAvant.value = u.tApres.value = this.bloc.niv[nEt]; u.uMotif.value = 0; S.ranger();
    // 4. révélation : une onde soulève les cubes et la photo devient nette ; un reflet la balaie
    b = Math.ceil(b + 0.4); await jusqua(b); this.phase = 'revele'; this.emettre('surRevele'); this.zoom = -0.6; this.secousse = 0.2; this.air.cache = 1; this.viser({ d: 1.0 }, 5); this.choc(0.3); this.post.u.uAberr.value = 0;
    for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283; const m = W / 2 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); this.etincelle(Math.cos(a) * m, H, Math.sin(a) * m, Math.cos(a), Math.sin(a), 9); }   // étincelles tout autour : jamais sur le visage
    b += 3; await tween(reste(b), (e, p) => { const t = p * 3 * B / 1000; u.uVague.value = t; u.uEcart.value = lerp(0.03, 0.003, clamp(p * 4, 0, 1)); u.uBalai.value = lerp(-9, 14, clamp((p - 0.3) / 0.55, 0, 1)); }); u.uHD.value = 1; u.uVague.value = 0; u.uBalai.value = -99;
    // 5. les cubes se retournent en vague : la photo devient un bloc d'or (c'est l'or que le sabre tranche, jamais un visage)
    this.phase = 'or'; this.emettre('surOr'); this.viser({ az: graine % 2 ? 0.09 : -0.09, el: -0.08, d: 0.95 }, 3); b += 1; await tween(reste(b), (e, p) => { u.uTour.value = p; u.uEcart.value = lerp(0.003, 0.03, p); }); this.air.cache = 0; u.uTour.value = 1; u.uBalai.value = -9;
    // 6. finale
    this.phase = 'finale'; if (finale === 'forme') this.bloc.forme(cible(forme, lettre, N)); await this[finale](B, t0 + b * B); this.phase = 'suite'; this.tSuite = 0; this.temps = 1; this.sombreCible = 1; S.ranger(); S.fourreau.visible = false; this.viser({}, 3);   // les derniers cubes finissent de voler pendant que le tour suivant arrive
  }
  // grande gerbe d'éclats d'or
  gerbe(n, force) { for (let k = 0; k < n; k++) { const x = alea(-3.5, 3.5), z = alea(-3.5, 3.5), v = alea(0.8, 1.2), o = Math.random() < 0.5 ? this.u.uOr.value : this.u.uOr2.value; this.eclat(x, H, z, [o.r * v, o.g * v, o.b * v], force, 0.13); } }

  // A. IAÏ : le noir tombe, des traits de lumière traversent le bloc, le sabre rentre au fourreau… clic : tout s'ouvre
  async iai(B) {
    const u = this.u, S = this.sabres, n = 6; this.sombreCible = 0.22; this.viser({ el: -0.13, d: 0.92, az: -0.14, ro: 0.03 }, 2.2); u.uMode.value = 0; this.emettre('surCharge', 'iai');
    const angles = [0.62, 2.35, 1.35, 0.1, 2.85, 1.85]; let vu = 0;
    await tween(B * 1.5, (e, p) => { u.uBalai.value = lerp(-9, 9, p); const i = Math.min(n - 1, Math.floor(p * n));
      while (vu <= i) { const a = angles[vu] + alea(-0.12, 0.12), d = alea(-1.5, 1.5), nx = Math.cos(a), nz = Math.sin(a), s = vu % 2 ? 1 : -1; u.uLigne.value[vu].set(nx, nz, d, s); const A = V(nx * d - nz * 9 * s, H + 0.1, nz * d + nx * 9 * s), C = V(nx * d + nz * 9 * s, H + 0.1, nz * d - nx * 9 * s); this.trait(A, C, { l: 0.42, fin: 0.24, ms: 420, tenue: B * (2.5 - 1.5 * vu / n) - 60 });
        S.couperTraces(); this.coup = { A, C, t: p }; this.emettre('surTrait', vu); this.secousse = Math.max(this.secousse, 0.2); vu++; }
      const c = this.coup, k = clamp((p - c.t) * n * 1.15, 0, 1), dir = c.A.clone().sub(c.C).normalize().multiplyScalar(-1); if (k < 1) S.placer(0, c.A.clone().lerp(c.C, k * 1.25).setY(H + 1.2 - k * 0.6), V(dir.x * 0.4 + dir.z * 0.85, -0.18, dir.z * 0.4 - dir.x * 0.85), V(dir.x, -0.5, dir.z)); });
    S.ranger(); S.couperTraces();
    await tween(B, (e, p) => { u.uBalai.value = lerp(-9, 9, p); this.poseFourreau(p < 0.25 ? 1 : 1 - E.inQuad(clamp((p - 0.25) / 0.75, 0, 1)), { y: 5.4, z: 2.2, x: lerp(7, 0, E.outCubic(clamp(p / 0.25, 0, 1))) }); });
    this.emettre('surClic'); this.secousse = 0.35; this.viser({ el: -0.02, d: 0.88, az: 0.05 }, 5); this.sombreCible = 1; for (let k = 0; k < 40; k++) this.etincelle(2.6, 5.5, 3.1, alea(-1, 1), alea(-1, 1), 6);
    await tween(B, (e, p) => { u.uGlisse.value = E.outCubic(p); }); u.uCubes.value = 1; S.fourreau.visible = false; S.ranger();
    this.emettre('surExplosion', 'iai'); this.boum(1, 150, 7); this.viser({ az: 0.22, el: -0.14, d: 0.94 }, 1.6); await this.exploser(B * 3, { lent: 0.16 });
  }
  // B. TEMPÊTE : le sabre tourne au-dessus du bloc, les cubes sont aspirés en spirale
  async tempete(B) {
    const u = this.u; u.uMode.value = 1; this.viser({ el: 0.05, d: 0.94, ro: 0.05 }, 2); this.emettre('surCharge', 'tempete'); let an = 0, av = now();
    const tourne = (v, y) => { const t = now(); an += v * (t - av) / 1000; av = t; const d = V(Math.cos(an), 0, Math.sin(an)); this.sabres.placer(0, V(0, y, 0), d, V(d.z * 0.8, -0.55, -d.x * 0.8), { s: 2.2 }); this.sabres.groupes[0].tr.material.uniforms.f.value = 0.4; };
    await tween(B, (e, p) => { u.uBalai.value = lerp(-9, 9, p); tourne(4 + 22 * p, lerp(8, 3.2, E.outCubic(p))); this.secousse = Math.max(this.secousse, 0.12 * p); });
    u.uCubes.value = 1; this.air.u.uSouffle.value = 1; this.viser({ el: 0.10, d: 0.86, ro: -0.09, az: 0.12 }, 1.2); this.emettre('surExplosion', 'tempete'); await tween(B * 2.8, (e, p) => { u.uEclat.value = 0.001 + p * 2.8 * B / 1000; tourne(26, 3.2 + 8 * p * p); if (Math.random() < 0.7) { const a = Math.random() * 6.283, o = u.uOr.value; this.air.bouffee(Math.cos(a) * 3.4, 0.8, Math.sin(a) * 3.4, -Math.sin(a) * 7, 2, Math.cos(a) * 7, [o.r * 1.3, o.g * 1.3, o.b * 1.3], { t: 0.7, d: 0.6, o: 0.22, lumiere: true }); } this.secousse = Math.max(this.secousse, 0.18); if (Math.random() < 0.8) { const a = Math.random() * 6.283; this.etincelle(Math.cos(a) * 3 * (1 - p), 1.5, Math.sin(a) * 3 * (1 - p), -Math.sin(a), Math.cos(a), 9); } });
  }
  // C. TRANCHES : huit coupes à la file, chaque tranche file sur le côté
  async tranches(B) {
    const u = this.u, S = this.sabres, n = 8, T = 4.4 * B; u.uMode.value = 2; u.uChute.value = B * 0.44 / 1000; this.viser({ el: -0.12, d: 0.93, z: -0.5 }, 3); this.emettre('surCharge', 'tranches'); let vu = 0;
    const N0 = B * 0.44, dep = N0 * 0.8; await tween(T, (e, p) => { u.uBalai.value = -9; const t = p * T, i = Math.min(n - 1, Math.floor(t / N0)), k = (t - i * N0) / N0, s = i % 2 ? 1 : -1, z = -W / 2 + W * (i + 1) / n;
      if (t < n * N0 && k < 0.95) this.poseCoupe(0, 1, z, s, k * 1.5 - 0.1); else S.ranger(); if (k < 0.1) S.couperTraces();
      while (vu <= i) { const zz = -W / 2 + W * (vu + 1) / n; this.trait(V(-W * 0.6, H + 0.1, zz), V(W * 0.6, H + 0.1, zz), { l: 0.28, ms: 300 }); this.emettre('surTranche', vu, n); this.secousse = Math.max(this.secousse, 0.4); this.viser({ el: -0.12, d: 0.93, az: (vu % 2 ? 1 : -1) * 0.07, ro: (vu % 2 ? -1 : 1) * 0.018, z: lerp(-0.6, 0.6, vu / n) }, 7); const o = u.uOr.value; for (let q = 0; q < 14; q++) this.eclat(alea(-3.5, 3.5), H, zz, [o.r, o.g, o.b], 2, 0.1); vu++; }
      if (t > dep) { u.uCubes.value = 1; u.uEclat.value = (t - dep) / 1000; } });
    this.emettre('surExplosion', 'tranches');
  }
  // D. IMPACT : le sabre se dresse et se plante au centre, onde de choc
  async impact(B) {
    const u = this.u, S = this.sabres; u.uMode.value = 3; this.emettre('surCharge', 'impact'); this.sombreCible = 0.3; this.viser({ el: -0.14, d: 0.97, az: 0.12 }, 3);
    const pose = (y, tr) => S.placer(0, V(0, y, 0), V(0.18, -1, 0.42), V(0.9, 0.1, 0.2), { trace: tr });
    await tween(B * 1, (e, p) => { u.uBalai.value = -9; const h = p < 0.75 ? lerp(12, 5.2, E.outCubic(p / 0.75)) : lerp(5.2, 0.3, E.inQuad((p - 0.75) / 0.25)); pose(h, true); });
    this.emettre('surExplosion', 'impact'); this.sombreCible = 1; u.uCubes.value = 1; this.boum(1.3, 170, 9); this.viser({ az: -0.24, el: -0.15, d: 0.90 }, 1.5);
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283 + 0.1; this.trait(V(Math.cos(a) * 0.4, H + 0.2, Math.sin(a) * 0.4), V(Math.cos(a) * 8, H + 0.6, Math.sin(a) * 8), { l: 0.24, ms: 380 }); }
    await this.exploser(B * 3.4, { lent: 0.13, de: 0.12 }, (p) => pose(p < 0.62 ? 0.3 : 0.3 + ((p - 0.62) / 0.38) ** 2 * 16, p > 0.66));
  }
  // E. MÉTAMORPHOSE : les cubes de la pierre s'envolent et sculptent une forme qui tourne, puis elle éclate au ralenti
  async forme(B) {
    const u = this.u, S = this.sabres, o = u.uOr.value; u.uMode.value = 4; this.emettre('surCharge', 'forme'); this.sombreCible = 0.42; this.viser({ d: 0.93, el: -0.04 }, 2); u.uCubes.value = 1; let vu = 0;
    const T = 6 * B; await tween(T, (e, p) => { const t = p * T / 1000; u.uForme.value = 0.001 + t * 0.95; u.uTourne.value = 0.55 * Math.sin((p - 0.42) * 7.2) * clamp((p - 0.12) * 5, 0, 1); u.uBalai.value = p > 0.5 ? lerp(-9, 9, (p - 0.5) * 2) : -99;
      if (p < 0.4 && Math.random() < 0.6) { const a = Math.random() * 6.283; this.air.bouffee(Math.cos(a) * 3, 1, Math.sin(a) * 3, -Math.sin(a) * 4, 3, Math.cos(a) * 4, [o.r * 1.4, o.g * 1.4, o.b * 1.4], { t: 0.6, d: 0.7, o: 0.18, lumiere: true }); }
      if (!vu && p > 0.44) { vu = 1; this.emettre('surForme'); this.choc(0.5, 2.7); this.secousse = 0.3; for (let k = 0; k < 60; k++) { const a = k / 60 * 6.283; this.etincelle(Math.cos(a) * 3.4, 3, Math.sin(a) * 3.4, Math.cos(a), Math.sin(a), 9); } }
      if (p > 0.86) { const k = (p - 0.86) / 0.14 * 1.45 - 0.2, s = 7; S.placer(0, V(-s + 2 * s * k, 5.4 - 1.0 * k, -2 + 3.4 * k), V(0.45, 0.1, -0.9), V(1, 0, 0.35)); } });
    S.ranger(); this.trait(V(-9, 4.6, -2.6), V(9, 3.8, 1.8), { l: 0.5, ms: 420 }); this.sombreCible = 1; this.emettre('surExplosion', 'forme'); this.boum(1.1, 120, 8, 2.7); this.viser({ az: 0.2, el: -0.12, d: 0.92 }, 1.5); await this.exploser(B * 3, { lent: 0.15 });
  }
  boum(force, n, v, y = 1) { this.secousse = Math.max(this.secousse, 0.9 * force); this.zoom = -1.2; this.gerbe(n, v); this.choc(force, y); this.post.u.uFlou.value = 0.8 * force; this.air.u.uSouffle.value = 1.2; this.poussiere(16, 3.6, 9, 0.26); const o = this.u.uOr2.value; for (let k = 0; k < 6; k++) this.air.bouffee(alea(-1, 1), y + 0.4, alea(-1, 1), alea(-3, 3), 2, alea(-3, 3), [o.r * 2, o.g * 2, o.b * 2], { t: 1.8, grossit: 1.6, d: 0.4, o: 0.35, lumiere: true }); }

  // ---------- attente (personne dans la file) : un bloc laqué, le sabre le coupe puis le temps recule et il se referme
  attente(t) {
    const u = this.u, S = this.sabres;
    if (this.phase !== 'attente') {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); ['#d81f2c', '#f2efe6', '#181420', '#ffb52e'].forEach((k, i) => { x.fillStyle = k; x.fillRect((i % 2) * 64, (i >> 1) * 64, 64, 64); });
      this.preparer(c, (() => { const d = document.createElement('canvas'); d.width = d.height = 32; d.getContext('2d').drawImage(c, 0, 0, 32, 32); return d.getContext('2d').getImageData(0, 0, 32, 32).data; })(), 32, [1, 2, 4, 32]); this.poser(); this.bloc.mailler(4); if (!this.lueur) this.acier(0); this.bloc.matiere('laque'); this.viser({}, 2); this.air.cache = 0; u.uOr.value.set('#ffab1a'); this.phase = 'attente'; this.tAtt = t;
      const v = [this.bloc.niv[1], this.bloc.niv[2]]; Object.entries({ uDe: 2, uVers: 4, uDur: 0.3, uCalme: 0, uSensA: 1, uSensB: 1 }).forEach(([k, z]) => { u[k].value = z; }); u.tAvant.value = v[0]; u.tApres.value = v[1];
    }
    const c = ((t - this.tAtt) / 1000) % 6, tt = c < 3 ? c - 0.8 : Math.max(-1, 2.2 - (c - 3) * 1.6); u.uA.value = tt; u.uB.value = tt - 0.45; u.uMotif.value = 1;
    for (const [axe, q] of [[0, tt / 0.3], [1, (tt - 0.45) / 0.3]]) for (let i = 0; i < 2; i++) { if (c < 3 && q > -0.2 && q < 1.3) this.poseCoupe(axe * 2 + i, axe, i ? W / 4 : -W / 4, 1, q); else S.ranger(axe * 2 + i); }
  }

  // ---------- image
  image(t) {
    const dt = Math.min(0.05, (t - (this.tPrec ?? t)) / 1000), dl = dt * this.temps; this.tPrec = t; this.tAir += dl;
    if (this.phase === 'suite') { this.tSuite += dt; this.u.uEclat.value += dt * 1.5; if (this.tSuite > 1.4) { this.phase = 'vide'; this.bloc.montrer(false); } }
    if (this.sabres.a.arc) { this.lueur.setHSL((t / 2600) % 1, 1, 0.62); this.u.uLame.value.copy(this.lueur); this.traits.material.uniforms.c.value.copy(this.lueur); this.sabres.groupes.forEach((x) => x.tr.material.uniforms.c.value.copy(this.lueur)); }
    this.u.uTemp.value = t / 1000; this.majParticules(dl); this.sabres.maj(t / 1000);
    this.air.eclat = (PROFILS[this.profil].lueur ? 1 : 0.3) * (this.iTheme === 1 || this.iTheme === 4 ? 0.5 : 1); this.sombre += (this.sombreCible - this.sombre) * Math.min(1, dt * 9); const th = THEMES[this.iTheme], k = 0.35 + 0.65 * this.sombre; this.decor.u.uK.value = this.sombre * (this.iTheme === 1 ? 0.84 : 1); this.decor.u.uTemps.value = t / 1000; this.cle.intensity = th.force * k; this.amb.intensity = th.amb * k; this.air.maj(dl, this.tAir, k);
    this.secousse = Math.max(0, this.secousse - dt * 1.9); this.zoom += (0 - this.zoom) * Math.min(1, dt * 6); this.majCamera(dt, t); this.post.maj(dt, t);
    if (this.muet) return;   // mode vidéo : image pas demandée
    this.nImage++; const o = this.r.shadowMap; o.autoUpdate = this.profil === 0; if (this.profil === 1 && this.nImage % 2) o.needsUpdate = true;   // moyenne : ombres une image sur deux
    this.contact(); this.post.scene(this.s, this.cam); this.post.finir(null);
    if (this.mascotte && this.mascotte.visible && this.cadreMochi) {   // Mochi dans son cadre
      const [X, Y, l, h] = this.cadreMochi; if (!this.imMochi) this.imMochi = this.post.cible(l, h, { depthBuffer: true, samples: 4 });
      if (this.profil < 1 || this.nImage % 2 === 0 || !this.mochiFait) { this.mochiFait = true; this.mascotte.rendre(this.r, t, this.imMochi); } this.post.coller(this.imMochi.texture, X, 1920 - Y - h, l, h);
    }
  }
  // sans ombres calculées : une ombre peinte sous le bloc, qui s'efface quand il vole ou explose
  contact() {
    if (!this.mContact) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(9px)'; g.fillStyle = '#000'; g.fillRect(22, 22, 84, 84); const m = this.mContact = new THREE.Mesh(new THREE.PlaneGeometry(W * 128 / 84, W * 128 / 84).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.position.set(0.28, 0.004, -0.22); m.renderOrder = -1; this.s.add(m); }
    const u = this.u, k = this.cle.castShadow || !this.bloc.actif ? 0 : clamp(1 - u.uSaut.value / 5, 0, 1) * clamp(1 - u.uEclat.value * 4, 0, 1) * clamp(1 - u.uForme.value * 1.6, 0, 1); this.mContact.visible = k > 0.01; this.mContact.material.opacity = k * 0.8 * THEMES[this.iTheme].ombre / 0.5;
  }
  activerMascotte(oui) { if (oui && !this.mascotte) this.mascotte = new Mascotte(this.env); if (this.mascotte) this.mascotte.visible = !!oui; return this.mascotte; }
}
