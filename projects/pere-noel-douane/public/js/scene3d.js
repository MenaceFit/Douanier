// Le village en 3D (modèles faits sous Blender, chargés en GLB) : caméra calée sur les repères du décor (scene.json),
// lumière chaude + ambiance froide + brouillard léger, ombres seulement pour la guérite et les véhicules.
// Animations : véhicules (arrivée, passage, demi-tour), barrière, gestes du Père Noël, renne, nuit magique, secousse.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { now, E, lerp, apres } from './horloge.js';

const V = (a) => new THREE.Vector3(...a);
const TEINTES = ['#e2412f', '#2f9e8f', '#f08a24', '#3c6fd1', '#8e4fc4', '#e9b923'];
const PULLS = ['#c8324a', '#2c7bd6', '#3aa35b', '#7a4fd1', '#e0782a', '#2b9da3'];
const PEAUX = ['#f3c9a8', '#e0ac85', '#b97a52', '#8a5636'];
const BONNETS = ['#d62d30', '#2a5fd1', '#2e9e55', '#f2b632', '#ffffff', '#9b4fd1'];

export class Scene3D {
  constructor(canvas, { qualite = 1, capture = null } = {}) {
    this.canvas = canvas; this.qualite = qualite; this.capture = capture;
    const gl = canvas.getContext('webgl2', { antialias: qualite >= 1, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!capture });
    if (!gl) throw new Error('WebGL indisponible');
    this.r = new THREE.WebGLRenderer({ canvas, context: gl, antialias: qualite >= 1, alpha: true });
    this.r.setPixelRatio(1); this.r.setClearColor(0x000000, 0);
    this.r.shadowMap.enabled = qualite >= 1; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NoToneMapping;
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
    sc.fog = new THREE.Fog(new THREE.Color(L.brouillard), 45, 210);
    this.hemi = new THREE.HemisphereLight(new THREE.Color(L.ciel), new THREE.Color(L.sol), 1.55); sc.add(this.hemi);
    const sun = this.soleil = new THREE.DirectionalLight(new THREE.Color(L.couleur_soleil), 2.1);
    const cible = new THREE.Vector3(0.5, 0, -14);
    sun.position.copy(cible).add(V(L.soleil).normalize().multiplyScalar(30)); sun.target.position.copy(cible); sc.add(sun, sun.target);
    if (this.r.shadowMap.enabled) {
      sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; c.near = 5; c.far = 60;
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    }
    this.couleurs = { hemiCiel: new THREE.Color(L.ciel), hemiSol: new THREE.Color(L.sol), soleil: new THREE.Color(L.couleur_soleil), brouillard: new THREE.Color(L.brouillard),
      nuitCiel: new THREE.Color('#5b6fb8'), nuitSol: new THREE.Color('#2b3566'), nuitSoleil: new THREE.Color('#9fb4ff'), nuitBrouillard: new THREE.Color('#33407a') };

    const loader = new GLTFLoader(), charge = (n) => loader.loadAsync(`/assets/3d/${n}.glb`).then((g) => g.scene);
    const [decor, guerite, barriere, pn, renne, ...vs] = await Promise.all(['decor', 'guerite', 'barriere', 'pere_noel', 'renne', 'vehicule_voiturette', 'vehicule_traineau', 'vehicule_motoneige'].map(charge));
    this.mats = new Map();
    const noter = (root) => root.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (!this.mats.has(m.name)) this.mats.set(m.name, []); this.mats.get(m.name).push(m); m.userData.eBase = m.emissiveIntensity ?? 1; } } });
    [decor, guerite, barriere, pn, renne, ...vs].forEach(noter);
    decor.traverse((o) => { if (o.isMesh && /sol_neige|route/.test(o.name)) o.receiveShadow = true; });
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
    for (const m of this.mats.get('lanterne') || []) { m.color.set('#ffe3a3'); m.emissive = new THREE.Color('#ffc45e'); m.emissiveIntensity = m.userData.eBase = 0.9; }
    // route
    const R = j.route; this.route = { D: V(R.depart), A: V(R.arret), S: V(R.sortie_admis), RR: V(R.demi_tour_retour) };
    this.hAncre = this.trouverAncre();
    if (this.capture) this.preparerCapture();
    this.r.compile(sc, this.camera);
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

  taille(w, h) { this.r.setSize(Math.round(w), Math.round(h), false); }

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
  jouerGeste(nom) { const d = { tampon: 900, pouce: 1700, non: 1900, danse: 3000, coucou: 1300 }[nom] || 1000; this.geste = { nom, t0: now(), ms: d }; this.prochainCoucou = now() + 9000; }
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
  secousse(ms = 1200, force = 0.08) { this.secousseFin = now() + ms; this.secousseMs = ms; this.secousseForce = force; }

  // ---------- capture du décor fixe (secours sans WebGL)
  preparerCapture() {
    if (this.capture === 'decor') { this.pivot.visible = false; }
    if (this.capture === 'vehicule') {
      [this.decor, this.guerite, this.pivot.parent, this.pn.racine].forEach((o) => { if (o) o.visible = false; });
      const v = this.preparerVehicule('voiturette', 0, 1); this.placer(v, this.route.A, this.route.A.clone().sub(this.route.D)); v.racine.visible = true;
      this.scene.fog = null;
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
    for (let k = 0; k < 4; k++) for (const m of this.mats.get('guirlande_' + k) || []) m.emissiveIntensity = m.userData.eBase * (k === tour ? 1.6 : 0.45) * (1 + this.nuitVal * 0.6);
    // nuit magique : fondu des lumières
    this.nuitVal += (this.nuitCible - this.nuitVal) * 0.03; const n = this.nuitVal, C = this.couleurs;
    this.hemi.color.copy(C.hemiCiel).lerp(C.nuitCiel, n); this.hemi.groundColor.copy(C.hemiSol).lerp(C.nuitSol, n); this.hemi.intensity = lerp(1.55, 0.95, n);
    this.soleil.color.copy(C.soleil).lerp(C.nuitSoleil, n); this.soleil.intensity = lerp(2.1, 0.55, n);
    this.scene.fog && this.scene.fog.color.copy(C.brouillard).lerp(C.nuitBrouillard, n);
    for (const nom of ['fenetre', 'lanterne', 'phare', 'ecran_texte']) for (const m of this.mats.get(nom) || []) m.emissiveIntensity = m.userData.eBase * (1 + n * 1.8);
    // secousse (avalanche)
    const cam = this.camera;
    if (t < this.secousseFin) { const f = this.secousseForce * (this.secousseFin - t) / this.secousseMs; cam.position.copy(this.camBase).add(new THREE.Vector3((Math.random() - 0.5) * f, (Math.random() - 0.5) * f, 0)); }
    else cam.position.copy(this.camBase);
    this.r.render(this.scene, cam);
  }
}
