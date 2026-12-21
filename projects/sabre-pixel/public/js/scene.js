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

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const versSrgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const alea = (a, b) => a + Math.random() * (b - a);
export const TEMPS = 60000 / 128;        // un temps de la musique du jeu (128 BPM), en millisecondes
export const FINALES = ['iai', 'tempete', 'tranches', 'impact'];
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
const NE = 620, NI = 420, NT = 160;      // éclats, étincelles, traits de lumière au plus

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
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(1); this.r.setSize(1080, 1920, false); this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.0;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.s = new THREE.Scene();
    // même caméra que blender/construire_decors.py : ne pas la bouger (le décor est une image)
    this.cam = new THREE.PerspectiveCamera(34, 1080 / 1920, 0.1, 200); this.cam.position.set(0, 24.6, 11.2); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld();
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(studio(), 0.01).texture; this.s.environment = this.env;
    this.amb = new THREE.HemisphereLight('#ffffff', '#665566', 0.8); this.s.add(this.amb);
    const c = this.cle = new THREE.DirectionalLight('#fff3e6', 3); c.position.set(-0.42, 0.80, 0.43).multiplyScalar(30); c.castShadow = true; c.shadow.mapSize.set(2048, 2048); c.shadow.bias = -0.0006; c.shadow.normalBias = 0.02; c.shadow.radius = 3; Object.assign(c.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 8, far: 50 }); this.s.add(c);
    // ombres portées sur l'image du décor : dessus du billot (y 0) et sol (y −0,62)
    this.ombres = [[8.3, 0.002], [40, -0.62]].map(([t, y]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(t, t).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5, depthWrite: false })); m.position.y = y; m.receiveShadow = true; m.renderOrder = y < 0 ? -2 : -1; this.s.add(m); return m; });
    this.secousse = 0; this.zoom = 0; this.rappels = {}; this.niveau = 2; this.phase = 'vide'; this.sombre = 1; this.sombreCible = 1;
    this.bloc = new Bloc(this.s); this.u = this.bloc.u; this.sabres = new Sabres(this.s, this.env, 4);
    this.fonds(); this.particules();
  }
  on(nom, f) { this.rappels[nom] = f; }
  emettre(nom, ...a) { const f = this.rappels[nom]; if (f) f(...a); }
  get gpu() { try { const gl = this.r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'WebGL'; } catch { return 'WebGL'; } }

  // ---------- décors (blender/construire_decors.py)
  fonds() {
    const ch = new THREE.TextureLoader(); this.fondsTex = THEMES.map(() => null);
    this.chargement = Promise.all(THEMES.map((_, i) => new Promise((ok) => ch.load(`/assets/fonds/decor_${i}.jpg`, (x) => { x.colorSpace = THREE.SRGBColorSpace; this.fondsTex[i] = x; if (this.iTheme === i) this.s.background = x; ok(); }, undefined, () => ok()))));
    this.theme(0);
  }
  theme(i) {
    const t = THEMES[this.iTheme = i % THEMES.length]; this.s.background = this.fondsTex[this.iTheme] || new THREE.Color('#3a1c12');
    this.amb.color.set(t.ciel); this.amb.groundColor.set(t.sol); this.amb.intensity = t.amb; this.cle.color.set(t.cle); this.cle.intensity = t.force; this.s.environmentIntensity = t.env; this.u.uNuit.value = t.nuit; this.ombres.forEach((m) => { m.material.opacity = t.ombre; });
  }
  acier(i) { this.sabres.acier(i); this.u.uLame.value.set(this.sabres.a.lueur); this.traits.material.uniforms.c.value.set(this.sabres.a.lueur); this.lueur = new THREE.Color(this.sabres.a.lueur); }
  // qualité : 2 = complète, 1 = ombres allégées, 0 = sans ombres portées
  qualite(n) { n = clamp(n, 0, 2); if (n === this.niveau) return; this.niveau = n; this.cle.castShadow = n > 0; const t = n === 2 ? 2048 : 1024; if (this.cle.shadow.mapSize.x !== t) { this.cle.shadow.mapSize.set(t, t); if (this.cle.shadow.map) { this.cle.shadow.map.dispose(); this.cle.shadow.map = null; } } }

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
        float n = exp(-y * y * 70.0), h = exp(-y * 4.5) * 0.45; gl_FragColor = vec4((vec3(1.0) * n + c * h) * t * q.x, 1.0); }` }));
    this.traits.frustumCulled = false; this.traits.renderOrder = 8; this.s.add(this.traits);
    this.tmp = { m: new THREE.Matrix4(), p: V(0, 0, 0), q: new THREE.Quaternion(), s: V(1, 1, 1), d: V(0, 0, 0), h: V(1, 0, 0), e: new THREE.Euler() };
  }
  eclat(x, y, z, c, force = 3, t = 0.09) { if (this.ec.length > NE - 4) return; const a = Math.random() * 6.283, v = force * alea(0.3, 1.2); this.ec.push({ x, y, z, vx: Math.cos(a) * v, vy: alea(2.5, 5) + Math.random() * force, vz: Math.sin(a) * v, r: t * alea(0.5, 1.5), c, w: alea(-12, 12), a: Math.random() * 6, v: 0 }); }
  etincelle(x, y, z, dx, dz, force = 6) { if (this.et.length > NI - 4) return; const a = Math.random() * 6.283, v = alea(0.2, 0.7) * force; this.et.push({ x, y, z, vx: dx * force * alea(0.4, 1.2) + Math.cos(a) * v, vy: alea(1, 6), vz: dz * force * alea(0.4, 1.2) + Math.sin(a) * v, t: 0, d: alea(0.18, 0.5) }); }
  trait(A, B, { l = 0.22, ms = 260, tenue = 0, tete = 0, fin = 1 } = {}) { if (this.tr.length < NT) this.tr.push({ A, B, l, ms: ms / 1000, tenue: tenue / 1000, tete, t: 0, fin }); }
  couleur(x, z) { const { N, px } = this.photo, i = clamp(Math.floor((x / W + 0.5) * N), 0, N - 1), j = clamp(Math.floor((z / W + 0.5) * N), 0, N - 1), o = (j * N + i) * 3; return [px[o], px[o + 1], px[o + 2]]; }
  majParticules(dt) {
    const { m, p, q, s, d, h, e } = this.tmp;
    const envoi = (M, n) => { M.count = n; M.visible = n > 0; if (n) for (const [a, t] of [[M.instanceMatrix, 16], [M.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * t); a.needsUpdate = true; } };
    let n = 0; const met = (M, c, k = 1) => { m.compose(p, q, s); m.toArray(M.instanceMatrix.array, n * 16); const K = M.instanceColor.array; K[n * 3] = c[0] * k; K[n * 3 + 1] = c[1] * k; K[n * 3 + 2] = c[2] * k; n++; };
    this.ec = this.ec.filter((g) => { g.vy -= 26 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.a += g.w * dt; g.v += dt; const surBillot = Math.abs(g.x) < 4.15 && Math.abs(g.z) < 4.15, sol = (surBillot ? 0 : -0.62) + g.r / 2; if (g.y < sol && g.vy < 0) { g.y = sol; g.vy *= -0.38; g.vx *= 0.6; g.vz *= 0.6; g.w *= 0.4; } const f = clamp((1.5 - g.v) / 0.3, 0, 1); if (f <= 0) return false; p.set(g.x, g.y, g.z); q.setFromEuler(e.set(g.a, g.a * 0.7, 0)); s.setScalar(g.r * f); met(this.mEclats, g.c); return true; }); envoi(this.mEclats, n);
    n = 0; const c = this.lueur ? [this.lueur.r, this.lueur.g, this.lueur.b] : [1, 1, 1];
    this.et = this.et.filter((g) => { g.t += dt; if (g.t > g.d) return false; g.vy -= 14 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; d.set(g.vx, g.vy, g.vz); const v = d.length(); q.setFromUnitVectors(h, d.multiplyScalar(1 / (v || 1))); const k = 1 - g.t / g.d; p.set(g.x, g.y, g.z); s.set(0.06 + v * 0.035, 0.026, 0.026); met(this.mEtinc, [lerp(c[0], 1, 0.5), lerp(c[1], 1, 0.4), lerp(c[2], 1, 0.4)], k * 1.6); return true; }); envoi(this.mEtinc, n);
    const g = this.traits.geometry, A = g.attributes.iA.array, B = g.attributes.iB.array, P = g.attributes.iP.array; n = 0;
    this.tr = this.tr.filter((x) => { x.t += dt; const k = x.t < x.tenue ? 0 : (x.t - x.tenue) / x.ms; if (k >= 1) return false; A.set([x.A.x, x.A.y, x.A.z], n * 3); B.set([x.B.x, x.B.y, x.B.z], n * 3); P.set([x.l * (1 - 0.6 * k) * lerp(1, x.fin, clamp(x.t / 0.14, 0, 1)), (1 - k) ** 1.5 * 1.3, x.tete], n * 3); n++; return true; });
    for (const x of this.fronts || []) { if (n >= NT) break; A.set([x.A.x, x.A.y, x.A.z], n * 3); B.set([x.B.x, x.B.y, x.B.z], n * 3); P.set([x.l, 1.1, 1], n * 3); n++; }
    g.instanceCount = n; this.traits.visible = n > 0; if (n) for (const k of ['iA', 'iB', 'iP']) g.attributes[k].needsUpdate = true;
  }
  // le public tape l'écran ou commente : de petites entailles de lumière sur le bloc
  tapoter(n = 1) {
    if (!this.bloc.actif || this.phase === 'finale' || !this.photo) return; n = Math.min(4, n);
    if (this.phase === 'revele') { for (let k = 0; k < 7 * n; k++) { const c = Math.random() < 0.5 ? -1 : 1, d = alea(-W / 2, W / 2); this.etincelle(c * W / 2, H, d, c, alea(-0.4, 0.4), 5); } return; }   // la photo est nette : pas d'entaille sur un visage, seulement des étincelles sur les côtés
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
    const u = this.u, B = this.bloc, gr = B.grilles.slice(), v = [u.uDe.value, u.uVers.value]; this.preparer(source, couleurs, this.photo.N, gr);
    const n = (x) => B.niv[Math.max(0, gr.indexOf(x))]; u.tAvant.value = n(v[0]); u.tApres.value = n(v[1]);
  }
  poser() {   // valeurs de repos avant un tour
    Object.entries({ uDe: 1, uVers: 1, uA: 9, uB: 9, uDur: 0.2, uEcart: 0.055, uCalme: 1, uGlisse: 0, uEclat: 0, uHD: 0, uVague: 0, uTour: 0, uCubes: 0, uSaut: 0, uMotif: 1, uBalai: -99, uHaut: H }).forEach(([k, v]) => { this.u[k].value = v; });
    this.u.uGraine.value = Math.random() * 20; this.u.uLigne.value.forEach((l) => l.set(0, 0, 0, 0)); this.sabres.ranger(); this.sabres.groupes.forEach((g) => { g.tr.material.uniforms.f.value = 1; }); this.sabres.fourreau.visible = false; this.fronts = []; this.sombreCible = 1; this.bloc.montrer(true);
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
  async tour({ vitesse = 1, theme = 0, matiere = 'laque', finale = 'iai', graine = 0, retard = 0, acier = 0 }) {
    const B = TEMPS / vitesse, u = this.u, gr = this.bloc.grilles, N = this.photo.N, nEt = gr.length - 1, S = this.sabres;
    if (retard > 0) await attendre(retard);                               // départ sur le temps de la musique
    const t0 = now(), jusqua = (b) => attendre(t0 + b * B - now()), reste = (b) => Math.max(1, t0 + b * B - now());
    this.theme(theme); this.acier(acier); this.poser(); this.bloc.matiere(matiere); this.phase = 'chute'; { const [a, c] = PIERRES[(graine + 0) % PIERRES.length]; u.uOr.value.set(a); u.uOr2.value.set(c); }
    // 1. le bloc tombe sur le billot
    await tween(reste(1), (e) => { u.uSaut.value = 11 * (1 - e * e); this.zoom = 0.8 * (1 - e); });
    u.uSaut.value = 0; this.secousse = 0.55; this.phase = 'gros'; this.emettre('surPose'); this.emettre('surCompte', 1, N * N);
    for (let k = 0; k < 60; k++) { const c = Math.random() < 0.5, a = alea(-W / 2, W / 2), b = (Math.random() < 0.5 ? -1 : 1) * W / 2; this.eclat(c ? a : b, 0.2, c ? b : a, this.couleur(c ? a * 0.9 : b * 0.9, c ? b * 0.9 : a * 0.9), 3.4, 0.12); }
    tween(B * 0.8, (e, p) => { u.uSaut.value = 0.35 * Math.abs(Math.sin(p * 6.283)) * (1 - p); });
    // 2. le sabre sort du fourreau
    this.emettre('surDegaine'); await tween(reste(2), (e, p) => { const a = E.outCubic(clamp(p / 0.35, 0, 1)), k = E.inCubic(clamp((p - 0.35) / 0.55, 0, 1)); this.poseFourreau(k, { x: lerp(-9, 0, a) + (p > 0.9 ? (p - 0.9) * 40 : 0) }); if (k > 0.05 && k < 0.95) for (let i = 0; i < 2; i++) this.etincelle(2.6 + alea(-0.2, 0.2), 4.7, 3.5, 0.8, 0, 5); });
    S.fourreau.visible = false; S.ranger(); S.couperTraces();
    // 3. découpe en croix : à chaque étape, une volée de coupes en x puis une en z
    let b = 2; const durees = gr.slice(1).map((_, i) => (i === 0 ? 2 : i < 3 ? 1 : 0.5)); this.phase = 'divise';
    for (let s = 0; s < nEt; s++) {
      const de = gr[s], vers = gr[s + 1], D = durees[s] * B / 1000, dur = D * 0.42, sa = (s + graine) % 2 ? 1 : -1, sb = (s + graine) % 3 ? 1 : -1, pas = W / vers, f = vers / de;
      const lignes = []; for (let k = 1; k < vers; k++) if (k % f) lignes.push(-W / 2 + k * pas);
      Object.entries({ uDe: de, uVers: vers, uA: 0, uB: -9, uDur: dur, uSensA: sa, uSensB: sb, uCalme: 0, uEcart: vers > 24 ? 0.03 : 0.055 }).forEach(([k, v]) => { u[k].value = v; }); u.tAvant.value = this.bloc.niv[s]; u.tApres.value = this.bloc.niv[s + 1];
      // à partir de 32×32 le visage se devine : plus de lame au-dessus, seule une vague de lumière découpe
      const lames = vers > 24 ? [] : lignes.length <= 2 ? lignes : [lignes[Math.floor(lignes.length / 2)]], y = H + 0.06; let vuA = -1, vuB = -1; b += durees[s]; const m0 = u.uMotif.value, m1 = [0.9, 0.7, 0.45, 0.2, 0.06, 0, 0, 0][Math.min(s, 7)];
      this.emettre('surCoupe', s, nEt, 0, lignes.length);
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
            const pt = Math.floor(clamp(q, 0, 1) * Math.min(7, de + 2)); if (axe === 0 ? pt !== vuA : pt !== vuB) { if (axe === 0) vuA = pt; else vuB = pt; this.emettre('surTic', s / nEt + 0.5 * axe / nEt + q * 0.4 / nEt); } }
        }
      });
      this.fronts = []; this.emettre('surCompte', vers * vers, N * N); this.emettre('surFinPasse', s, nEt); this.secousse = Math.max(this.secousse, 0.16 + 0.02 * s); this.zoom = 0.4;
    }
    u.uDe.value = u.uVers.value = N; u.tAvant.value = u.tApres.value = this.bloc.niv[nEt]; u.uMotif.value = 0; S.ranger();
    // 4. révélation : une onde soulève les cubes et la photo devient nette ; un reflet la balaie
    b = Math.ceil(b + 0.4); await jusqua(b); this.phase = 'revele'; this.emettre('surRevele'); this.zoom = -0.9; this.secousse = 0.25;
    for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283; const m = W / 2 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); this.etincelle(Math.cos(a) * m, H, Math.sin(a) * m, Math.cos(a), Math.sin(a), 9); }   // étincelles tout autour : jamais sur le visage
    b += 3; await tween(reste(b), (e, p) => { const t = p * 3 * B / 1000; u.uVague.value = t; u.uBalai.value = lerp(-9, 14, clamp((p - 0.3) / 0.55, 0, 1)); }); u.uHD.value = 1; u.uVague.value = 0; u.uBalai.value = -99;
    // 5. les cubes se retournent en vague : la photo devient un bloc d'or (c'est l'or que le sabre tranche, jamais un visage)
    this.phase = 'or'; this.emettre('surOr'); b += 1; await tween(reste(b), (e, p) => { u.uTour.value = p; }); u.uTour.value = 1; u.uBalai.value = -9;
    // 6. finale
    this.phase = 'finale'; await this[finale](B, t0 + b * B); this.phase = 'vide'; this.sombreCible = 1; this.bloc.montrer(false); S.ranger(); S.fourreau.visible = false;
  }
  // grande gerbe d'éclats d'or
  gerbe(n, force) { for (let k = 0; k < n; k++) { const x = alea(-3.5, 3.5), z = alea(-3.5, 3.5), v = alea(0.8, 1.2), o = Math.random() < 0.5 ? this.u.uOr.value : this.u.uOr2.value; this.eclat(x, H, z, [o.r * v, o.g * v, o.b * v], force, 0.13); } }

  // A. IAÏ : le noir tombe, des traits de lumière traversent le bloc, le sabre rentre au fourreau… clic : tout s'ouvre
  async iai(B) {
    const u = this.u, S = this.sabres, n = 6; this.sombreCible = 0.28; u.uMode.value = 0; this.emettre('surCharge', 'iai');
    const angles = [0.62, 2.35, 1.35, 0.1, 2.85, 1.85]; let vu = 0;
    await tween(B * 1.5, (e, p) => { u.uBalai.value = lerp(-9, 9, p); const i = Math.min(n - 1, Math.floor(p * n));
      while (vu <= i) { const a = angles[vu] + alea(-0.12, 0.12), d = alea(-1.5, 1.5), nx = Math.cos(a), nz = Math.sin(a), s = vu % 2 ? 1 : -1; u.uLigne.value[vu].set(nx, nz, d, s); const A = V(nx * d - nz * 9 * s, H + 0.1, nz * d + nx * 9 * s), C = V(nx * d + nz * 9 * s, H + 0.1, nz * d - nx * 9 * s); this.trait(A, C, { l: 0.42, fin: 0.24, ms: 420, tenue: B * (2.5 - 1.5 * vu / n) - 60 });
        S.couperTraces(); this.coup = { A, C, t: p }; this.emettre('surTrait', vu); this.secousse = Math.max(this.secousse, 0.2); vu++; }
      const c = this.coup, k = clamp((p - c.t) * n * 1.15, 0, 1), dir = c.A.clone().sub(c.C).normalize().multiplyScalar(-1); if (k < 1) S.placer(0, c.A.clone().lerp(c.C, k * 1.25).setY(H + 1.2 - k * 0.6), V(dir.x * 0.4 + dir.z * 0.85, -0.18, dir.z * 0.4 - dir.x * 0.85), V(dir.x, -0.5, dir.z)); });
    S.ranger(); S.couperTraces();
    await tween(B, (e, p) => { u.uBalai.value = lerp(-9, 9, p); this.poseFourreau(p < 0.25 ? 1 : 1 - E.inQuad(clamp((p - 0.25) / 0.75, 0, 1)), { y: 5.4, z: 2.2, x: lerp(7, 0, E.outCubic(clamp(p / 0.25, 0, 1))) }); });
    this.emettre('surClic'); this.secousse = 0.35; this.sombreCible = 1; for (let k = 0; k < 40; k++) this.etincelle(2.6, 5.5, 3.1, alea(-1, 1), alea(-1, 1), 6);
    await tween(B, (e, p) => { u.uGlisse.value = E.outCubic(p); }); u.uCubes.value = 1; S.fourreau.visible = false; S.ranger();
    this.emettre('surExplosion', 'iai'); this.secousse = 0.8; this.zoom = -1.4; this.gerbe(150, 7); await tween(B * 2, (e, p) => { u.uEclat.value = 0.001 + p * 2 * B / 1000; });
  }
  // B. TEMPÊTE : le sabre tourne au-dessus du bloc, les cubes sont aspirés en spirale
  async tempete(B) {
    const u = this.u; u.uMode.value = 1; this.emettre('surCharge', 'tempete'); let an = 0, av = now();
    const tourne = (v, y) => { const t = now(); an += v * (t - av) / 1000; av = t; const d = V(Math.cos(an), 0, Math.sin(an)); this.sabres.placer(0, V(0, y, 0), d, V(d.z * 0.8, -0.55, -d.x * 0.8), { s: 2.2 }); this.sabres.groupes[0].tr.material.uniforms.f.value = 0.4; };
    await tween(B, (e, p) => { u.uBalai.value = lerp(-9, 9, p); tourne(4 + 22 * p, lerp(8, 3.2, E.outCubic(p))); this.secousse = Math.max(this.secousse, 0.12 * p); });
    u.uCubes.value = 1; this.emettre('surExplosion', 'tempete'); await tween(B * 2.8, (e, p) => { u.uEclat.value = 0.001 + p * 2.8 * B / 1000; tourne(26, 3.2 + 8 * p * p); this.secousse = Math.max(this.secousse, 0.18); if (Math.random() < 0.8) { const a = Math.random() * 6.283; this.etincelle(Math.cos(a) * 3 * (1 - p), 1.5, Math.sin(a) * 3 * (1 - p), -Math.sin(a), Math.cos(a), 9); } });
  }
  // C. TRANCHES : huit coupes à la file, chaque tranche file sur le côté
  async tranches(B) {
    const u = this.u, S = this.sabres, n = 8, T = 4.4 * B; u.uMode.value = 2; u.uChute.value = B * 0.44 / 1000; this.emettre('surCharge', 'tranches'); let vu = 0;
    const N0 = B * 0.44, dep = N0 * 0.8; await tween(T, (e, p) => { u.uBalai.value = -9; const t = p * T, i = Math.min(n - 1, Math.floor(t / N0)), k = (t - i * N0) / N0, s = i % 2 ? 1 : -1, z = -W / 2 + W * (i + 1) / n;
      if (t < n * N0 && k < 0.95) this.poseCoupe(0, 1, z, s, k * 1.5 - 0.1); else S.ranger(); if (k < 0.1) S.couperTraces();
      while (vu <= i) { const zz = -W / 2 + W * (vu + 1) / n; this.trait(V(-W * 0.6, H + 0.1, zz), V(W * 0.6, H + 0.1, zz), { l: 0.28, ms: 300 }); this.emettre('surTranche', vu, n); this.secousse = Math.max(this.secousse, 0.2); const o = u.uOr.value; for (let q = 0; q < 14; q++) this.eclat(alea(-3.5, 3.5), H, zz, [o.r, o.g, o.b], 2, 0.1); vu++; }
      if (t > dep) { u.uCubes.value = 1; u.uEclat.value = (t - dep) / 1000; } });
    this.emettre('surExplosion', 'tranches');
  }
  // D. IMPACT : le sabre se dresse et se plante au centre, onde de choc
  async impact(B) {
    const u = this.u, S = this.sabres; u.uMode.value = 3; this.emettre('surCharge', 'impact'); this.sombreCible = 0.45;
    const pose = (y, tr) => S.placer(0, V(0, y, 0), V(0.18, -1, 0.42), V(0.9, 0.1, 0.2), { trace: tr });
    await tween(B * 1, (e, p) => { u.uBalai.value = -9; const h = p < 0.75 ? lerp(12, 5.2, E.outCubic(p / 0.75)) : lerp(5.2, 0.3, E.inQuad((p - 0.75) / 0.25)); pose(h, true); });
    this.emettre('surExplosion', 'impact'); this.sombreCible = 1; this.secousse = 1; this.zoom = -1.8; u.uCubes.value = 1; this.gerbe(170, 9);
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283 + 0.1; this.trait(V(Math.cos(a) * 0.4, H + 0.2, Math.sin(a) * 0.4), V(Math.cos(a) * 8, H + 0.6, Math.sin(a) * 8), { l: 0.24, ms: 380 }); }
    await tween(B * 2.4, (e, p) => { u.uEclat.value = 0.001 + p * 2.4 * B / 1000; pose(p < 0.5 ? 0.3 : 0.3 + ((p - 0.5) * 2) ** 2 * 16, p > 0.55); });
  }

  // ---------- attente (personne dans la file) : un bloc laqué, le sabre le coupe puis le temps recule et il se referme
  attente(t) {
    const u = this.u, S = this.sabres;
    if (this.phase !== 'attente') {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); ['#d81f2c', '#f2efe6', '#181420', '#ffb52e'].forEach((k, i) => { x.fillStyle = k; x.fillRect((i % 2) * 64, (i >> 1) * 64, 64, 64); });
      this.preparer(c, (() => { const d = document.createElement('canvas'); d.width = d.height = 32; d.getContext('2d').drawImage(c, 0, 0, 32, 32); return d.getContext('2d').getImageData(0, 0, 32, 32).data; })(), 32, [1, 2, 4, 32]); this.poser(); if (!this.lueur) this.acier(0); this.bloc.matiere('laque'); u.uOr.value.set('#ffab1a'); this.phase = 'attente'; this.tAtt = t;
      const v = [this.bloc.niv[1], this.bloc.niv[2]]; Object.entries({ uDe: 2, uVers: 4, uDur: 0.3, uCalme: 0, uSensA: 1, uSensB: 1 }).forEach(([k, z]) => { u[k].value = z; }); u.tAvant.value = v[0]; u.tApres.value = v[1];
    }
    const c = ((t - this.tAtt) / 1000) % 6, tt = c < 3 ? c - 0.8 : Math.max(-1, 2.2 - (c - 3) * 1.6); u.uA.value = tt; u.uB.value = tt - 0.45; u.uMotif.value = 1;
    for (const [axe, q] of [[0, tt / 0.3], [1, (tt - 0.45) / 0.3]]) for (let i = 0; i < 2; i++) { if (c < 3 && q > -0.2 && q < 1.3) this.poseCoupe(axe * 2 + i, axe, i ? W / 4 : -W / 4, 1, q); else S.ranger(axe * 2 + i); }
  }

  // ---------- image
  image(t) {
    const dt = Math.min(0.05, (t - (this.tPrec ?? t)) / 1000); this.tPrec = t;
    this.majParticules(dt); this.sabres.maj();
    this.sombre += (this.sombreCible - this.sombre) * Math.min(1, dt * 11); const th = THEMES[this.iTheme]; this.s.backgroundIntensity = this.sombre; this.cle.intensity = th.force * (0.35 + 0.65 * this.sombre); this.amb.intensity = th.amb * (0.35 + 0.65 * this.sombre);
    // caméra fixe : respiration, secousse et zoom bougent l'image entière (décor compris)
    this.secousse = Math.max(0, this.secousse - dt * 1.9); this.zoom += (0 - this.zoom) * Math.min(1, dt * 6);
    const sx = Math.sin(t / 13) * this.secousse * 15, sy = Math.cos(t / 11) * this.secousse * 17;
    const z = Math.max(1.018, 1.026 - this.zoom * 0.028 + Math.sin(t / 2400) * 0.004);   // toujours > 1 : jamais de bord vide
    const tr = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${z.toFixed(4)})`; if (tr !== this.trPrec) { this.canvas.style.transform = tr; this.trPrec = tr; }
    this.r.render(this.s, this.cam);
    if (this.mascotte && this.mascotte.visible && this.cadreMochi) {   // Mochi dans son cadre (fixe à l'écran : on compense le mouvement)
      const [cx, cy, cl, ch] = this.cadreMochi, X = 540 + (cx - 540 - sx) / z, Y = 960 + (cy - 960 - sy) / z, l = cl / z, h = ch / z;
      const o = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.mascotte.rendre(this.r, t, Math.round(X), Math.round(1920 - Y - h), Math.round(l), Math.round(h)); this.r.shadowMap.autoUpdate = o;
    }
  }
  activerMascotte(oui) { if (oui && !this.mascotte) this.mascotte = new Mascotte(this.env); if (this.mascotte) this.mascotte.visible = !!oui; return this.mascotte; }
}
