// Le village en 3D (modèles faits sous Blender, chargés en GLB) : caméra calée sur les repères du décor (scene.json),
// soleil bas et chaud + ambiance froide + brouillard léger, ombres douces portées par la guérite, les véhicules et le décor proche.
// Rendu (qualité normale) : ciel peint dans la scène (fondu vers l'aurore la nuit), image HDR antialiasée (MSAA 4×),
// halo des lumières (bloom sur les seules sources lumineuses), tone mapping « Neutral », étalonnage (ombres froides,
// hautes lumières chaudes, vignette douce). Qualité basse ou ordinateur lent : rendu direct, mêmes couleurs, sans halo.
// Animations : véhicules (arrivée, passage, demi-tour), barrière, gestes du Père Noël, renne, nuit magique, secousse.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { now, E, lerp, apres } from './horloge.js';

const V = (a) => new THREE.Vector3(...a);
// boîte aux arêtes arrondies (le glaçon) : une boîte subdivisée dont les sommets sont tirés vers une forme « savon »
function RoundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 6, 8, 6), p = g.attributes.position, v = new THREE.Vector3(), hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const c = new THREE.Vector3(Math.max(-hw, Math.min(hw, v.x)), Math.max(-hh, Math.min(hh, v.y)), Math.max(-hd, Math.min(hd, v.z)));
    const n = v.clone().sub(c); if (n.lengthSq() > 1e-9) v.copy(c).addScaledVector(n.normalize(), r); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
const TEINTES = ['#e2412f', '#2f9e8f', '#f08a24', '#3c6fd1', '#8e4fc4', '#e9b923'];
const PULLS = ['#c8324a', '#2c7bd6', '#3aa35b', '#7a4fd1', '#e0782a', '#2b9da3'];
const PEAUX = ['#f3c9a8', '#e0ac85', '#b97a52', '#8a5636'];
const BONNETS = ['#d62d30', '#2a5fd1', '#2e9e55', '#f2b632', '#ffffff', '#9b4fd1'];

// ciel : l'image de jour et celle de l'aurore, fondues ; l'aurore ondule doucement (temps de horloge.js : vidéo reproductible)
const CIEL = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
  fragmentShader: `uniform sampler2D jour, nuit; uniform float n, t; varying vec2 vUv;
    void main() {
      vec3 a = texture2D(jour, vUv).rgb;
      float haut = smoothstep(0.5, 0.75, vUv.y);
      vec2 o = vec2(sin(vUv.y * 34.0 + t * 0.5) * 0.004 + sin(vUv.x * 7.0 - t * 0.3) * 0.003, sin(vUv.x * 11.0 + t * 0.4) * 0.002) * haut;
      vec3 b = texture2D(nuit, vUv + o).rgb;
      b *= 1.0 + 0.14 * haut * sin(t * 0.7 + vUv.x * 5.0);
      gl_FragColor = vec4(mix(a, b, n), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
// fumée des cheminées : un nuage de points (une seule passe de dessin) ; chaque bouffée monte, dérive, grossit et s'efface
const FUMEE = {
  vertexShader: `attribute float phase, graine; uniform float t, taille; varying float vA;
    #include <fog_pars_vertex>
    void main() {
      float age = fract(t * 0.08 + phase);
      vec3 p = position + vec3(age * age * 6.0 + sin(age * 5.0 + graine * 6.28) * 0.5 * age, age * 10.0, sin(age * 3.0 + graine * 9.0) * 0.5 * age);
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_PointSize = taille * (0.5 + age * 2.6) / -mvPosition.z;
      vA = smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.5) * (0.7 + 0.3 * graine);
      #include <fog_vertex>
    }`,
  fragmentShader: `uniform vec3 couleur; uniform float opacite; varying float vA;
    #include <fog_pars_fragment>
    void main() {
      float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));
      gl_FragColor = vec4(couleur, a * a * vA * opacite);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};
// étalonnage final (espace écran) : ombres bleutées, hautes lumières dorées, saturation +, vignette, tramage anti-bandes fixe
const ETALONNAGE = {
  uniforms: { tDiffuse: { value: null }, nuit: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float nuit; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 froid = mix(vec3(-0.022, 0.002, 0.05), vec3(-0.03, -0.005, 0.07), nuit), chaud = vec3(0.03, 0.012, -0.022) * (1.0 - 0.6 * nuit);
      c += froid * (1.0 - smoothstep(0.08, 0.62, l)) + chaud * smoothstep(0.45, 1.0, l);
      c = mix(vec3(l), c, 1.1);
      vec2 d = vUv - vec2(0.5, 0.5);
      c *= mix(1.0 - mix(0.2, 0.36, nuit), 1.0, smoothstep(0.8, 0.36, length(d * vec2(1.05, 0.92))));
      float h = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0) + (h - 0.5) / 255.0, 1.0);
    }`,
};

export class Scene3D {
  constructor(canvas, { qualite = 1, capture = null } = {}) {
    this.canvas = canvas; this.qualite = qualite; this.capture = capture;
    this.post = qualite >= 1 && capture !== 'vehicule';   // rendu HDR + halo + étalonnage
    const transparent = capture === 'vehicule';              // seule la capture du véhicule seul garde un fond transparent
    const gl = canvas.getContext('webgl2', { antialias: !this.post, alpha: transparent, powerPreference: 'high-performance', preserveDrawingBuffer: !!capture });
    if (!gl) throw new Error('WebGL indisponible');
    this.r = new THREE.WebGLRenderer({ canvas, context: gl, antialias: !this.post, alpha: transparent });
    this.r.setPixelRatio(1); this.r.setClearColor(0x000000, transparent ? 0 : 1);
    this.r.shadowMap.enabled = qualite >= 1; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.0;
    this.info = { gpu: '' };
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); this.info.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch {}
    this.scene = new THREE.Scene();
    this.anims = []; this.nuitCible = 0; this.nuitVal = 0; this.secousseFin = 0; this.geste = null; this.prochainClin = now() + 2500; this.prochainCoucou = now() + 6000;
    this.vehicules = {}; this.vehicule = null; this.charbons = [];
  }

  async charger() {
    const j = this.j = await fetch('/assets/3d/scene.json').then((r) => r.json());
    const cam = this.camera = new THREE.PerspectiveCamera(j.camera.fov, 1080 / 1920, j.camera.pres, j.camera.loin);
    cam.position.copy(V(j.camera.position)); cam.lookAt(V(j.camera.cible)); this.camBase = cam.position.clone(); this.camQuat = cam.quaternion.clone();
    const L = j.lumiere, sc = this.scene;
    sc.fog = new THREE.Fog(new THREE.Color(L.brouillard), ...(L.brouillard_distances || [45, 210]));   // brume bleutée : les montagnes lointaines pâlissent
    // contraste chaud / froid : soleil bas et doré, ombres éclairées par le ciel bleu (l'ambiance compte moins qu'avant)
    this.L = { hemi: 1.1, soleil: 2.9, hemiNuit: 0.8, soleilNuit: 0.7 };
    this.hemi = new THREE.HemisphereLight(new THREE.Color(L.ciel), new THREE.Color(L.sol), this.L.hemi); sc.add(this.hemi);
    const sun = this.soleil = new THREE.DirectionalLight(new THREE.Color(L.couleur_soleil), this.L.soleil);
    const cible = new THREE.Vector3(0, 0, -24);
    sun.position.copy(cible).add(V(L.soleil).normalize().multiplyScalar(60)); sun.target.position.copy(cible); sc.add(sun, sun.target);
    if (this.r.shadowMap.enabled) {   // ombres douces sur toute la partie proche (guérite, véhicules, sapins, lampadaires, bornes)
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -24; c.right = 24; c.top = 24; c.bottom = -24; c.near = 20; c.far = 110;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
    }
    // reflets doux (vernis des carrosseries, des yeux) : studio générique très atténué, pas d'image extérieure
    const pm = new THREE.PMREMGenerator(this.r); this.envVernis = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();   // seulement sur les matériaux vernis (sinon tout le décor s'éclaircit)
    // lumière de contour : un liseré froid derrière le Père Noël et le visiteur les détache du décor (rendu « figurine »)
    const tetePN = V(j.pere_noel.tete), dos = tetePN.clone().sub(cam.position).setY(0).normalize();
    this.contour = new THREE.DirectionalLight('#d6e4ff', 2.2); this.contour.position.copy(tetePN).addScaledVector(dos, 14).add(new THREE.Vector3(-4, 9, 0));
    this.contour.target.position.copy(tetePN); sc.add(this.contour, this.contour.target);
    this.couleurs = { hemiCiel: new THREE.Color(L.ciel), hemiSol: new THREE.Color(L.sol), soleil: new THREE.Color(L.couleur_soleil), brouillard: new THREE.Color(L.brouillard),
      nuitCiel: new THREE.Color('#5b6fb8'), nuitSol: new THREE.Color('#2b3566'), nuitSoleil: new THREE.Color('#9fb4ff'), nuitBrouillard: new THREE.Color('#33407a'), fumee: new THREE.Color('#c3cbe0'), fumeeNuit: new THREE.Color('#8a93bd') };
    await this.preparerCiel();
    // lumières de nuit : lampadaires (flaques chaudes sur la neige) et lampe de la guérite (le visage reste lisible)
    this.lampes = (j.lampes || []).map((p) => { const l = new THREE.PointLight('#ffbf6b', 0, 11, 1.5); l.position.copy(V(p)).add(new THREE.Vector3(0, -0.3, 0)); sc.add(l); return l; });
    this.lampeGuerite = new THREE.PointLight('#ffd9a3', 0, 5, 1.4); this.lampeGuerite.position.copy(V(j.pere_noel.tete)).add(new THREE.Vector3(-0.3, -0.05, 1.5)); sc.add(this.lampeGuerite);   // devant le visage, sous le toit
    if (j.cheminees && j.cheminees.length) this.preparerFumees(j.cheminees);

    const loader = new GLTFLoader(), charge = (n) => loader.loadAsync(`/assets/3d/${n}.glb`).then((g) => g.scene);
    const [decor, guerite, barriere, pn, renne, ...vs] = await Promise.all(['decor', 'guerite', 'barriere', 'pere_noel', 'renne', 'vehicule_voiturette', 'vehicule_traineau', 'vehicule_motoneige'].map(charge));
    this.mats = new Map();
    const noter = (root) => root.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (!this.mats.has(m.name)) this.mats.set(m.name, []); this.mats.get(m.name).push(m); m.userData.eBase = m.emissiveIntensity ?? 1; } } });
    [decor, guerite, barriere, pn, renne, ...vs].forEach(noter);
    for (const [nom, ms] of this.mats) if (/carrosserie|pupille|blanc_oeil|^or$|^nez$/.test(nom)) for (const m of ms) { m.envMap = this.envVernis; m.envMapIntensity = /pupille|blanc_oeil/.test(nom) ? 0.6 : /carrosserie/.test(nom) ? 0.12 : 0.3; m.needsUpdate = true; }
    decor.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !/sol_neige|route|montagne/.test(o.name); } });
    guerite.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    barriere.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    sc.add(decor, guerite, barriere, pn, renne);
    this.decor = decor; this.guerite = guerite;
    // barrière : sens de levée trouvé en testant où va le bout du bras
    this.pivot = barriere.getObjectByName('pivot_barriere'); this.pivotRepos = this.pivot.rotation.z;
    const bout = barriere.getObjectByName('bras_10') || barriere.getObjectByName('crosse');
    this.pivot.rotation.z = this.pivotRepos - 1; this.pivot.updateMatrixWorld(true); const yA = bout.getWorldPosition(new THREE.Vector3()).y;
    this.pivot.rotation.z = this.pivotRepos; this.pivot.updateMatrixWorld(true); const y0 = bout.getWorldPosition(new THREE.Vector3()).y;
    this.leveSigne = yA > y0 ? -1 : 1; this.levee = 0;
    // Père Noël
    this.pn = { racine: pn.getObjectByName('pere_noel'), buste: pn.getObjectByName('buste'), tete: pn.getObjectByName('tete'), yeux: pn.getObjectByName('yeux'),
      bd: pn.getObjectByName('bras_d'), bg: pn.getObjectByName('bras_g'), abd: pn.getObjectByName('avant_bras_d'), sourcils: pn.getObjectByName('sourcils'),
      sg: pn.getObjectByName('sourcil_g'), sd: pn.getObjectByName('sourcil_d'), machoire: pn.getObjectByName('machoire'), bouche: pn.getObjectByName('bouche') };
    this.expr = { cible: 'neutre', w: { soupcon: 0, fache: 0, content: 0 } }; this.voix = null;
    this.pnRepos = {}; for (const [k, o] of Object.entries(this.pn)) if (o) this.pnRepos[k] = { r: o.rotation.clone(), p: o.position.clone(), s: o.scale.clone() };
    // renne (traverse le fond de temps en temps)
    this.renne = renne.getObjectByName('renne') || renne; this.renne.visible = false; this.renneAnim = null;
    this.pattes = [0, 1, 2, 3].map((i) => renne.getObjectByName('patte_' + i)).filter(Boolean);
    // véhicules : un exemplaire de chaque, cachés
    ['voiturette', 'traineau', 'motoneige'].forEach((n, i) => {
      const g = vs[i], v = g.getObjectByName('vehicule') || g; v.visible = false; sc.add(g);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material) o.material = o.material.clone(); } });
      const mats = {}; g.traverse((o) => { if (o.isMesh) mats[o.material.name] = (mats[o.material.name] || []).concat(o.material); });
      this.vehicules[n] = { racine: v, mats, bras: g.getObjectByName('bras_visiteur'), tete: g.getObjectByName('tete_visiteur'), visiteur: g.getObjectByName('visiteur'),
        bonnets: [0, 1, 2, 3].map((k) => g.getObjectByName('bonnet_' + k)), echarpes: [0, 1].map((k) => g.getObjectByName('echarpe_' + k)),
        roues: [], brasRepos: null };
      g.traverse((o) => { if (/^roue_[-\d.]+_[-\d.]+$/.test(o.name)) this.vehicules[n].roues.push(o); });
      const b = this.vehicules[n].bras; if (b) this.vehicules[n].brasRepos = b.rotation.clone();
    });
    this.enseigne();
    for (const m of this.mats.get('lanterne') || []) { m.color.set('#ffe3a3'); m.emissive = new THREE.Color('#ffc45e'); m.emissiveIntensity = m.userData.eBase = this.post ? 1.7 : 0.9; }
    // route
    const R = j.route; this.route = { D: V(R.depart), A: V(R.arret), S: V(R.sortie_admis), RR: V(R.demi_tour_retour) };
    this.hAncre = this.trouverAncre();
    if (this.capture) this.preparerCapture();
    if (this.post) this.preparerRendu();
    this.r.compile(sc, this.camera);
  }

  async preparerCiel() {
    const tl = new THREE.TextureLoader();
    const [jour, nuit] = await Promise.all(['ciel', 'ciel_aurore'].map((n) => tl.loadAsync(`/assets/3d/${n}.jpg`)));
    for (const t of [jour, nuit]) { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    const m = this.cielMat = new THREE.ShaderMaterial({ ...CIEL, uniforms: { jour: { value: jour }, nuit: { value: nuit }, n: { value: 0 }, t: { value: 0 } }, depthTest: false, depthWrite: false });
    const q = this.ciel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = -1000; this.scene.add(q);
  }

  preparerFumees(liste) {
    const N = 18, n = liste.length * N, pos = new Float32Array(n * 3), phase = new Float32Array(n), graine = new Float32Array(n);
    liste.forEach((p, i) => { for (let k = 0; k < N; k++) { const q = i * N + k; pos.set(p, q * 3); phase[q] = (k + 0.37 * i) / N % 1; graine[q] = ((q * 2654435761) >>> 0) / 4294967296; } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('phase', new THREE.BufferAttribute(phase, 1)); g.setAttribute('graine', new THREE.BufferAttribute(graine, 1));
    const m = this.fumeeMat = new THREE.ShaderMaterial({ ...FUMEE, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, taille: { value: 3600 }, couleur: { value: new THREE.Color('#eef0f7') }, opacite: { value: 0.6 } }]),
      transparent: true, depthWrite: false, fog: true });
    const pts = this.fumees = new THREE.Points(g, m); pts.frustumCulled = false; this.scene.add(pts);
  }

  preparerRendu() {   // HDR 16 bits + MSAA 4× → halo des lumières → tone mapping + sRGB → étalonnage
    const rt = new THREE.WebGLRenderTarget(1080, 1920, { type: THREE.HalfFloatType, samples: 4 });
    const c = this.comp = new EffectComposer(this.r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    c.addPass(this.halo = new UnrealBloomPass(new THREE.Vector2(540, 960), 0.5, 0.55, 1.0));   // seuil 1 : seules les sources lumineuses dépassent
    c.addPass(new OutputPass());
    c.addPass(this.etal = new ShaderPass(ETALONNAGE));
    if (this.taillePx) c.setSize(...this.taillePx);
  }
  alleger() {   // ordinateur trop lent : rendu direct (mêmes couleurs, sans halo ni étalonnage), ombres plus petites
    if (!this.post) return false;
    this.post = false; this.comp && this.comp.dispose(); this.comp = null;
    const s = this.soleil.shadow; s.mapSize.set(1024, 1024); if (s.map) { s.map.dispose(); s.map = null; }
    return true;
  }

  enseigne() {   // panneau de la guérite : texte peint au canevas
    const m = (this.mats.get('enseigne') || [])[0]; if (!m) return;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#2a4fb5'; x.fillRect(0, 0, 1024, 256); x.strokeStyle = '#ffd34d'; x.lineWidth = 10; x.strokeRect(14, 14, 996, 228);
    x.fillStyle = '#ffd34d'; x.font = '124px "Lilita One"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PÔLE NORD ★', 610, 138, 760);   // le début du panneau est caché par le boîtier de la barrière
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
    m.map = t; m.color.set('#ffffff'); m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = t; m.emissiveIntensity = 0.35; m.userData.eBase = 0.35; m.needsUpdate = true;
  }

  trouverAncre() {   // hauteur au-dessus du véhicule où se place la pastille du pseudo (y = 1006 px à l'arrêt)
    let a = 0.3, b = 4;
    for (let i = 0; i < 30; i++) { const h = (a + b) / 2, y = this.projeter(this.route.A.clone().add(new THREE.Vector3(0, h, 0))).y; if (y > 1006) a = h; else b = h; }
    return (a + b) / 2;
  }

  taille(w, h) {
    this.taillePx = [Math.round(w), Math.round(h)]; this.r.setSize(...this.taillePx, false); if (this.comp) this.comp.setSize(...this.taillePx);
    if (this.fumeeMat) this.fumeeMat.uniforms.taille.value = 1.55 * (1920 / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.taillePx[1] / 1920;   // 1,55 m de large au départ
  }

  projeter(v) {
    this.camera.updateMatrixWorld(); const p = v.clone().project(this.camera);
    return { x: (p.x + 1) / 2 * 1080, y: (1 - p.y) / 2 * 1920, z: p.z };
  }
  ancreVisiteur() {
    const v = this.vehicule; if (!v || !v.racine.visible) return null;
    const p = this.projeter(v.racine.position.clone().add(new THREE.Vector3(0, this.hAncre, 0)));
    const d0 = this.camera.position.distanceTo(this.route.A), d = this.camera.position.distanceTo(v.racine.position);
    return { x: p.x + 9 * d0 / d, y: p.y, echelle: d0 / d };
  }
  centreVehicule() { const v = this.vehicule; return v && v.racine.visible ? this.projeter(v.racine.position.clone().add(new THREE.Vector3(0, 1.1, 0))) : null; }

  animer(ms, fn, ease = E.lin) {
    return new Promise((ok) => this.anims.push({ t0: now(), ms, fn, ease, ok }));
  }

  // ---------- véhicule
  preparerVehicule(type, teinte = 0, variante = 0) {
    for (const v of Object.values(this.vehicules)) v.racine.visible = false;
    this.viderCharbon();
    const v = this.vehicules[type] || this.vehicules.voiturette; this.vehicule = v; v.gen = (v.gen || 0) + 1;   // une sortie encore en cours ne touche plus ce véhicule
    const col = (nom, c) => (v.mats[nom] || []).forEach((m) => m.color.set(c));
    col('carrosserie', TEINTES[teinte % 6]); col('pull', PULLS[(variante + teinte) % 6]); col('peau_visiteur', PEAUX[(variante >> 2) % 4]);
    col('bonnet', BONNETS[(teinte + variante) % 6]); col('echarpe', BONNETS[(teinte + variante + 3) % 6]);
    v.bonnets.forEach((b, i) => { if (b) b.visible = i === variante % 4; });
    v.echarpes.forEach((e, i) => { if (e) e.visible = i === (variante >> 2) % 2; });
    if (v.bras && v.brasRepos) v.bras.rotation.copy(v.brasRepos);
    if (v.tete) v.tete.rotation.set(0, 0, 0);
    return v;
  }
  placer(v, pos, dir) { v.racine.position.copy(pos); if (dir && dir.lengthSq() > 1e-8) v.racine.rotation.set(0, Math.atan2(dir.x, dir.z), 0); }
  tournerRoues(v, d) { for (const r of v.roues) r.rotateY(d / 0.3); }

  async arrivee(type, teinte, variante, ms = 1000) {
    const v = this.preparerVehicule(type, teinte, variante), { D, A } = this.route, dir = A.clone().sub(D);
    this.placer(v, D, dir); v.racine.visible = true;
    let avant = D.clone();
    await this.animer(ms, (p) => { const pos = D.clone().lerp(A, p); this.tournerRoues(v, pos.distanceTo(avant)); avant = pos; this.placer(v, pos, dir); }, E.outCubic);
    const g = v.gen, bras = v.bras, r0 = v.brasRepos;   // arrivé : le visiteur fait coucou
    if (bras && r0) this.animer(1100, (p) => { if (v.gen !== g) return; const e = Math.min(1, p / 0.2, (1 - p) / 0.25); bras.rotation.z = r0.z + 2.3 * e + Math.sin(p * 22) * 0.3 * e; });
  }
  async sortieAdmis(ms = 1000) {
    const v = this.vehicule; if (!v) return;
    const { A, S } = this.route, dir = S.clone().sub(A), g = v.gen; let avant = A.clone();
    const bras = v.bras, r0 = v.brasRepos;
    this.animer(500, (p) => { if (v.gen !== g) return; if (bras && r0) { bras.rotation.z = r0.z + 2.5 * p + Math.sin(p * 18) * 0.15 * p; } if (v.tete) v.tete.rotation.z = Math.sin(p * 12) * 0.12; }, E.outCubic);
    await this.animer(ms, (p) => { if (v.gen !== g) return; const pos = A.clone().lerp(S, p); this.tournerRoues(v, pos.distanceTo(avant)); avant = pos; this.placer(v, pos, dir); }, E.inCubic);
    if (v.gen === g) { v.racine.visible = false; this.viderCharbon(); }
  }
  async demiTour(msTour = 600, msDepart = 700) {
    const v = this.vehicule; if (!v) return;
    const { A, D, RR } = this.route, h = A.clone().sub(D).setY(0).normalize(), l = new THREE.Vector3(h.z, 0, -h.x), r = 1.05, C = A.clone().addScaledVector(l, -r), g = v.gen;
    if (v.tete) this.animer(900, (p) => { if (v.gen === g) v.tete.rotation.y = Math.sin(p * Math.PI * 4) * 0.35 * (1 - p); });
    let avant = A.clone();
    await this.animer(msTour, (p) => {
      if (v.gen !== g) return;
      const th = p * Math.PI, pos = C.clone().addScaledVector(l, r * Math.cos(th)).addScaledVector(h, r * Math.sin(th) * 0.55);
      const d = l.clone().multiplyScalar(-Math.sin(th)).addScaledVector(h, Math.cos(th) * 0.55);
      this.tournerRoues(v, pos.distanceTo(avant)); avant = pos; this.placer(v, pos, d);
    }, E.inOutSine);
    const P0 = v.racine.position.clone(), P1 = RR.clone().addScaledVector(l, -2 * r), dir = P1.clone().sub(P0);
    if (v.gen !== g) return;
    this.surDepart && this.surDepart();
    await this.animer(msDepart, (p) => { if (v.gen !== g) return; const pos = P0.clone().lerp(P1, p); this.tournerRoues(v, pos.distanceTo(avant)); avant = pos; this.placer(v, pos, dir); }, E.inCubic);
    if (v.gen === g) { v.racine.visible = false; this.viderCharbon(); }
  }
  cacherVehicule() { for (const v of Object.values(this.vehicules)) v.racine.visible = false; this.viderCharbon(); }

  charbon() {   // des morceaux de charbon tombent dans le véhicule refoulé
    const v = this.vehicule; if (!v) return;
    const geo = new THREE.DodecahedronGeometry(0.12, 0), mat = new THREE.MeshStandardMaterial({ color: '#202026', roughness: 0.9, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, mat), x = (Math.random() - 0.5) * 0.8, z = (Math.random() - 0.5) * 0.9 - 0.3, y0 = 3.8 + Math.random() * 1.2, yF = 1.05 + Math.random() * 0.15;
      m.position.set(x, y0, z); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); v.racine.add(m); this.charbons.push(m);
      const d = 380 + i * 50;
      apres(i * 60, () => this.animer(d, (p) => { m.position.y = lerp(y0, yF, p); m.rotation.x += 0.08; }, E.inQuad));
    }
  }
  glacon() {   // variante du refus : le visiteur se retrouve pris dans un gros glaçon (il repart avec)
    const v = this.vehicule; if (!v || !v.visiteur) return;
    const g = new THREE.Group(), geo = new RoundedBox(0.95, 1.3, 0.85, 0.12);
    const m = new THREE.MeshPhysicalMaterial({ color: '#bfe8ff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, envMap: this.envVernis, envMapIntensity: 0.9, emissive: '#5fb7ff', emissiveIntensity: 0.12, depthWrite: false });
    const bloc = new THREE.Mesh(geo, m); g.add(bloc);
    const aretes = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.93, 1.28, 0.83)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 })); g.add(aretes);
    for (let i = 0; i < 5; i++) {   // petits éclats de givre collés au bloc
      const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.06 + Math.random() * 0.05, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#bfe8ff', emissiveIntensity: 0.4, roughness: 0.3 }));
      e.position.set((Math.random() - 0.5) * 0.9, 0.65 - Math.random() * 0.2, -0.43); g.add(e);
    }
    g.position.set(0, 0.6, 0); g.scale.setScalar(0.01); v.visiteur.add(g); this.charbons.push(g);
    const gen = v.gen; this.animer(420, (p) => { if (v.gen === gen) g.scale.set(1, p, 1).multiplyScalar(Math.max(0.01, p)); }, E.outBack);
  }
  viderCharbon() { for (const m of this.charbons) m.parent && m.parent.remove(m); this.charbons = []; }

  // ---------- barrière
  barriere(levee, ms) {
    const de = this.levee, vers = levee ? 1 : 0; this.levee = vers;
    return this.animer(ms, (p) => { this.pivot.rotation.z = this.pivotRepos + this.leveSigne * lerp(de, vers, p) * (85 * Math.PI / 180); }, levee ? E.outBack : E.inQuad);
  }

  // ---------- Père Noël
  // expression du visage : neutre (repos), soupcon (il lit la raison), content (ADMIS), fache (REFOULÉ) ; fondu de 200 ms environ
  expression(nom) { this.expr.cible = nom in this.expr.w ? nom : 'neutre'; }
  // la bouche suit la voix : env = volume (0 à 1) toutes les 1000/60 ms, mesuré sur le fichier de voix ; sans fichier, un rythme de parole
  parler(env, ms) { this.voix = { t0: now(), env, ms: env ? env.length * 1000 / 60 : ms }; }
  ouvertureBouche(t) {
    const v = this.voix; if (!v) return 0; const dt = t - v.t0; if (dt < 0) return 0; if (dt > v.ms) { this.voix = null; return 0; }
    if (v.env) { const i = Math.floor(dt * 60 / 1000); return v.env[Math.min(v.env.length - 1, i)] || 0; }
    return Math.max(0, Math.sin(dt / 1000 * 2 * Math.PI * 4.2)) * (0.55 + 0.45 * Math.sin(dt / 1000 * 2.3));
  }
  jouerGeste(nom) { const d = { tampon: 900, pouce: 1700, non: 1900, danse: 3000, coucou: 1300, huss: 2600, allo: 2800 }[nom] || 1000; this.geste = { nom, t0: now(), ms: d }; this.prochainCoucou = now() + 9000; }
  poserPereNoel(t) {
    const P = this.pn, R = this.pnRepos; if (!P.buste) return;
    for (const [k, o] of Object.entries(P)) if (o && R[k]) { o.rotation.copy(R[k].r); o.position.copy(R[k].p); o.scale.copy(R[k].s); }
    const s = t / 1000;
    P.buste.scale.y = R.buste.s.y * (1 + 0.015 * Math.sin(s * 2 * Math.PI / 3)); P.buste.scale.x = R.buste.s.x * (1 - 0.006 * Math.sin(s * 2 * Math.PI / 3));
    P.tete.rotation.y += Math.sin(s * 0.7) * 0.08; P.tete.rotation.z += Math.sin(s * 0.53) * 0.03;
    // expressions (poids qui glissent vers la cible) : sourcils, yeux, tête
    const W = this.expr.w; for (const k of Object.keys(W)) W[k] += ((this.expr.cible === k ? 1 : 0) - W[k]) * 0.14;
    if (P.sg && P.sd) {
      P.sg.position.y += 0.022 * W.soupcon - 0.016 * W.fache + 0.018 * W.content; P.sg.rotation.z += 0.32 * W.soupcon - 0.42 * W.fache + 0.18 * W.content;
      P.sd.position.y += -0.012 * W.soupcon - 0.016 * W.fache + 0.018 * W.content; P.sd.rotation.z += 0.12 * W.soupcon + 0.42 * W.fache - 0.18 * W.content;
    }
    P.tete.rotation.z += 0.07 * W.soupcon - 0.03 * W.fache; P.tete.rotation.x += 0.06 * W.fache - 0.05 * W.content;
    const plisse = 1 - 0.35 * W.soupcon - 0.2 * W.fache - 0.3 * W.content;   // yeux plissés
    // la bouche et la mâchoire suivent la voix
    const o = Math.min(1, this.ouvertureBouche(t) * 1.25);
    this.bouche_o = (this.bouche_o || 0) + (o - (this.bouche_o || 0)) * 0.55;
    if (P.bouche) P.bouche.scale.y = R.bouche.s.y * (0.18 + 1.25 * this.bouche_o + 0.22 * W.content);
    if (P.machoire) P.machoire.position.y = R.machoire.p.y - 0.04 * this.bouche_o;
    // clignement
    if (t > this.prochainClin) { this.clin = t; this.prochainClin = t + 2000 + Math.random() * 3200; }
    if (P.yeux) P.yeux.scale.y = R.yeux.s.y * (this.clin && t - this.clin < 130 ? 0.12 : plisse);
    // coucou de temps en temps quand rien ne se passe
    if (!this.geste && t > this.prochainCoucou && !this.occupe) this.jouerGeste('coucou');
    const g = this.geste; if (!g) return;
    const p = (t - g.t0) / g.ms; if (p >= 1) { this.geste = null; return; }
    const env = Math.min(1, p / 0.12, (1 - p) / 0.15), q = (t - g.t0) / 1000;
    if (g.nom === 'tampon') {   // lève le tampon… et TCHAC
      let a; if (p < 0.45) a = E.outCubic(p / 0.45) * 2.4; else if (p < 0.52) a = lerp(2.4, 0.75, (p - 0.45) / 0.07); else a = 0.75 * (1 - E.inOutSine((p - 0.52) / 0.48));
      P.bd.rotation.x -= a; P.bd.rotation.z += 0.25 * Math.min(1, a); if (P.abd) P.abd.rotation.x -= 0.5 * Math.min(1, a / 2.4);
      if (P.sourcils) P.sourcils.position.y = R.sourcils.p.y - 0.012 * Math.min(1, a);
    } else if (g.nom === 'pouce' || g.nom === 'coucou') {   // bras levé qui salue
      P.bg.rotation.z -= 2.5 * env; P.bg.rotation.x -= 0.25 * env; P.bg.rotation.z += Math.sin(q * 13) * 0.28 * env;
      if (g.nom === 'pouce') { P.bd.rotation.x -= 1.5 * env; P.tete.rotation.z += 0.1 * env; }
    } else if (g.nom === 'non') {   // bras croisés, tête qui dit non
      P.bd.rotation.x -= 1.25 * env; P.bd.rotation.z -= 0.85 * env; P.bg.rotation.x -= 1.15 * env; P.bg.rotation.z += 0.85 * env;
      P.tete.rotation.y += Math.sin(q * 2 * Math.PI * 3.2) * 0.42 * env * Math.max(0, 1 - p * 1.2);
      if (P.sourcils) P.sourcils.position.y = R.sourcils.p.y - 0.018 * env;
    } else if (g.nom === 'danse') {
      P.buste.rotation.z += Math.sin(q * 2 * Math.PI * 2) * 0.2 * env; P.buste.position.y += Math.abs(Math.sin(q * 2 * Math.PI * 2)) * 0.07 * env;
      P.bd.rotation.z += (1.9 + Math.sin(q * 12) * 0.4) * env; P.bg.rotation.z -= (1.9 + Math.cos(q * 12) * 0.4) * env; P.tete.rotation.z += Math.sin(q * 2 * Math.PI * 2 + 1) * 0.15 * env;
    } else if (g.nom === 'huss') {   // poings levés au tempo de l'extrait (143 bpm, 0,418 s), la tête hoche fort
      const frappe = Math.max(0, 1 - ((q + 0.02) % 0.418) / 0.18);
      P.bd.rotation.z += (2.4 + frappe * 0.5) * env; P.bg.rotation.z -= (2.4 + frappe * 0.5) * env;
      P.buste.position.y += frappe * 0.06 * env; P.tete.rotation.x += frappe * 0.22 * env; P.buste.rotation.z += Math.sin(q * 2 * Math.PI * 1.8) * 0.12 * env;
    } else if (g.nom === 'allo') {   // la main contre l'oreille, la tête penchée, sourire
      P.bg.rotation.z -= 2.6 * env; P.bg.rotation.x -= 0.9 * env; P.tete.rotation.z -= 0.22 * env + Math.sin(q * 5) * 0.04 * env;
      if (P.sourcils) P.sourcils.position.y = R.sourcils.p.y + 0.014 * env;
    }
  }

  // ---------- renne, nuit, secousse
  passerRenne(ms = 5200) {
    if (this.renneAnim) return; const j = this.j.renne, a = V(j.depart), b = V(j.arrivee), dir = b.clone().sub(a);
    this.renne.visible = true; this.renne.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
    this.renneAnim = this.animer(ms, (p) => {
      this.renne.position.copy(a.clone().lerp(b, p)); this.renne.position.y = Math.abs(Math.sin(p * 40)) * 0.15;
      this.pattes.forEach((o, i) => { o.rotation.x = Math.sin(p * 80 + (i % 2) * Math.PI) * 0.6; });
    }).then(() => { this.renne.visible = false; this.renneAnim = null; });
  }
  nuit(on) { this.nuitCible = on ? 1 : 0; }
  // le visiteur à la barrière réagit aussi : il saute et lève le bras (huss), ou penche la tête, main à l'oreille (allo)
  feteVisiteur(nom, ms = 2600) {
    const v = this.vehicule; if (!v || !v.racine.visible || !v.visiteur) return;
    const g = v.gen, b = v.bras, r0 = v.brasRepos, y0 = v.visiteur.position.y, t0 = v.tete ? v.tete.rotation.clone() : null;
    this.animer(ms, (p) => {
      if (v.gen !== g) return; const e = Math.min(1, p / 0.1, (1 - p) / 0.15), q = p * ms / 1000;
      if (nom === 'huss') { const f = Math.max(0, 1 - ((q + 0.02) % 0.418) / 0.18); v.visiteur.position.y = y0 + f * 0.12 * e; if (b && r0) b.rotation.z = r0.z + (2.6 + f * 0.4) * e; if (t0) v.tete.rotation.x = t0.x + f * 0.2 * e; }
      else { if (b && r0) { b.rotation.z = r0.z + 2.2 * e; b.rotation.x = r0.x - 0.6 * e; } if (t0) v.tete.rotation.z = t0.z + 0.25 * e; v.visiteur.position.y = y0 + Math.abs(Math.sin(q * 6)) * 0.04 * e; }
    }).then(() => { if (v.gen !== g) return; v.visiteur.position.y = y0; if (b && r0) b.rotation.copy(r0); if (t0) v.tete.rotation.copy(t0); });
  }
  secousse(ms = 1200, force = 0.08) { this.secousseFin = now() + ms; this.secousseMs = ms; this.secousseForce = force; }

  // ---------- capture du décor fixe (secours sans WebGL)
  preparerCapture() {
    if (this.capture === 'decor') { this.pivot.visible = false; }
    if (this.capture === 'vehicule') {
      [this.decor, this.guerite, this.pivot.parent, this.pn.racine].forEach((o) => { if (o) o.visible = false; });
      const v = this.preparerVehicule('voiturette', 0, 1); this.placer(v, this.route.A, this.route.A.clone().sub(this.route.D)); v.racine.visible = true;
      this.scene.fog = null; this.ciel.visible = false; if (this.fumees) this.fumees.visible = false;
    }
  }

  // ---------- une image
  image() {
    const t = now();
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i], p = Math.min(1, (t - a.t0) / a.ms);
      a.fn(a.ease(p), p); if (p >= 1) { this.anims.splice(i, 1); a.ok(); }
    }
    if (!this.capture) this.poserPereNoel(t);
    // guirlande : les 4 couleurs s'allument à tour de rôle
    const tour = Math.floor(t / 260) % 4;
    for (let k = 0; k < 4; k++) for (const m of this.mats.get('guirlande_' + k) || []) m.emissiveIntensity = m.userData.eBase * (k === tour ? 1.6 : 0.45) * (1 + this.nuitVal * 0.25);
    // nuit magique : fondu des lumières
    const dt = Math.min(0.25, Math.max(0, (t - (this.tPrec ?? t)) / 1000)); this.tPrec = t;
    this.nuitVal += (this.nuitCible - this.nuitVal) * (1 - Math.exp(-dt / 0.55)); const n = this.nuitVal, C = this.couleurs;   // fondu d'environ 1,7 s, quelle que soit la cadence
    this.hemi.color.copy(C.hemiCiel).lerp(C.nuitCiel, n); this.hemi.groundColor.copy(C.hemiSol).lerp(C.nuitSol, n); this.hemi.intensity = lerp(this.L.hemi, this.L.hemiNuit, n);
    this.soleil.color.copy(C.soleil).lerp(C.nuitSoleil, n); this.soleil.intensity = lerp(this.L.soleil, this.L.soleilNuit, n);
    this.cielMat.uniforms.n.value = n; this.cielMat.uniforms.t.value = t / 1000;
    for (const l of this.lampes) l.intensity = lerp(0.6, 16, n);
    this.lampeGuerite.intensity = lerp(1.2, 3, n);
    if (this.fumeeMat) { const u = this.fumeeMat.uniforms; u.t.value = t / 1000; u.couleur.value.copy(this.couleurs.fumee).lerp(this.couleurs.fumeeNuit, n); u.opacite.value = lerp(0.75, 0.55, n); }
    this.scene.fog && this.scene.fog.color.copy(C.brouillard).lerp(C.nuitBrouillard, n);
    for (const nom of ['fenetre', 'lanterne', 'phare', 'ecran_texte']) for (const m of this.mats.get(nom) || []) m.emissiveIntensity = m.userData.eBase * (1 + n * (this.post ? 0.9 : 1.8));
    // secousse (avalanche)
    const cam = this.camera;
    if (t < this.secousseFin) { const f = this.secousseForce * (this.secousseFin - t) / this.secousseMs; cam.position.copy(this.camBase).add(new THREE.Vector3((Math.random() - 0.5) * f, (Math.random() - 0.5) * f, 0)); }
    else cam.position.copy(this.camBase);
    if (this.comp) { this.halo.strength = lerp(0.5, 0.7, n); this.etal.uniforms.nuit.value = n; this.comp.render(); }
    else this.r.render(this.scene, cam);
  }
}
