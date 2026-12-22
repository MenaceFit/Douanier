// Le sabre : katana 3D modélisé par programme (modèle original). Lame courbe à arête, ligne de trempe, garde ajourée,
// poignée tressée, fourreau laqué, traînée de lumière. Sept aciers, débloqués par le nombre de découpes du live.
// Repère local : la lame va de x = 0 (garde) à x = L (pointe) ; le tranchant regarde vers −y.
import * as THREE from 'three';

export const L = 6.6;
export const ACIERS = [
  { nom: 'ACIER', lame: '#dfe8f2', trempe: '#ffffff', lueur: '#a9dcff', tresse: '#b8141f', or: '#ffbf45', fourreau: '#15131c' },
  { nom: 'JADE', lame: '#7fe0b4', trempe: '#e6fff2', lueur: '#3dffa8', tresse: '#0c5a40', or: '#ffd76a', fourreau: '#0b3b2c' },
  { nom: 'RUBIS', lame: '#ff6a78', trempe: '#ffe3e6', lueur: '#ff3a55', tresse: '#1a1014', or: '#ffbf45', fourreau: '#6d0a18' },
  { nom: 'OR', lame: '#ffc23d', trempe: '#fff4c4', lueur: '#ffd23c', tresse: '#1c1620', or: '#fff0b0', fourreau: '#7a1020' },
  { nom: 'GLACE', lame: '#9fe2ff', trempe: '#ffffff', lueur: '#5fd4ff', tresse: '#1d4fa8', or: '#e8f4ff', fourreau: '#0d2f6b' },
  { nom: 'AMÉTHYSTE', lame: '#b98aff', trempe: '#f3e8ff', lueur: '#b45cff', tresse: '#2a0f52', or: '#ffd76a', fourreau: '#1c0b3a' },
  { nom: 'ARC-EN-CIEL', lame: '#ffffff', trempe: '#ffffff', lueur: '#ffffff', tresse: '#101018', or: '#ffe28a', fourreau: '#101018', arc: true },
];
const courbe = (x) => 0.42 * (x / L) ** 2;                       // la pointe remonte vers le dos
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function geoLame() {   // section à cinq pans : tranchant, arête, dos ; pans plats (reflets nets)
  const n = 44, p = [], uv = [], sec = (x) => {
    const k = x / L, w = 0.5 * (1 - 0.22 * k), e = 0.13 * (1 - 0.35 * k), pt = Math.max(0, (x - (L - 0.62)) / 0.62), c = courbe(x), dos = c + w * 0.5, tr = c - w * 0.5 + (w * 0.985) * pt ** 1.7, ar = c + w * 0.12 + (w * 0.36) * pt ** 1.4, f = 1 - 0.9 * pt ** 2;
    return [V(x, tr, 0), V(x, ar, e * 0.5 * f), V(x, dos, e * 0.3 * f), V(x, dos, -e * 0.3 * f), V(x, ar, -e * 0.5 * f)];
  }, vv = [0, 0.62, 1, 1, 0.62];
  for (let i = 0; i < n; i++) { const xa = L * i / n, xb = L * (i + 1) / n, A = sec(xa), B = sec(xb);
    for (let j = 0; j < 5; j++) { const k = (j + 1) % 5; for (const [q, x, v] of [[A[j], xa, vv[j]], [B[j], xb, vv[j]], [B[k], xb, vv[k]], [A[j], xa, vv[j]], [B[k], xb, vv[k]], [A[k], xa, vv[k]]]) { p.push(q.x, q.y, q.z); uv.push(x / L, v); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
function texLame(a) {   // tranchant clair, ligne de trempe ondulée
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d');
  if (a.arc) { const d = g.createLinearGradient(0, 0, 1024, 0); ['#ff5a6e', '#ffb13d', '#ffe95a', '#5dff9a', '#57d6ff', '#8a7bff', '#ff6fd8'].forEach((k, i) => d.addColorStop(i / 6, k)); g.fillStyle = d; } else g.fillStyle = a.lame;
  g.fillRect(0, 0, 1024, 64); const v = g.createLinearGradient(0, 0, 0, 64); v.addColorStop(0, 'rgba(0,0,0,.42)'); v.addColorStop(0.36, 'rgba(0,0,0,.12)'); v.addColorStop(0.4, 'rgba(255,255,255,.25)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, 1024, 64);
  for (const [dy, al] of [[-5, 0.35], [0, 1]]) { g.globalAlpha = al; g.fillStyle = a.trempe; g.beginPath(); g.moveTo(0, 64); for (let x = 0; x <= 1024; x += 4) g.lineTo(x, 46 + dy + 4 * Math.sin(x / 17) + 3 * Math.sin(x / 7.3 + 1)); g.lineTo(1024, 64); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function geoGarde() {
  const s = new THREE.Shape(), R = 0.62; for (let i = 0; i <= 64; i++) { const a = i / 64 * 6.2832, r = R * (1 + 0.07 * Math.cos(a * 4)); (i ? s.lineTo : s.moveTo).call(s, r * Math.cos(a), r * Math.sin(a) * 1.05); }
  for (let k = 0; k < 4; k++) { const h = new THREE.Path(), a = k * 1.5708 + 0.785; h.absellipse(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.13, 0.085, 0, 6.2832, true, a + 1.57); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 24 }); g.rotateY(Math.PI / 2); g.translate(-0.06, 0, 0); return g;
}
function tresse(sens, r) {   // ruban plat enroulé en hélice autour de la poignée
  const n = 150, tours = 7, p = [], ix = [], x0 = -0.2, x1 = -2.12, la = 0.075;
  for (let i = 0; i <= n; i++) { const k = i / n, a = sens * k * tours * 6.2832, x = x0 + (x1 - x0) * k; for (const d of [-la, la]) { const rr = r * (1 + 0.05 * Math.abs(Math.cos(a))); p.push(x + d, Math.cos(a) * rr * 1.25, Math.sin(a) * rr); } if (i) { const o = i * 2; ix.push(o - 2, o - 1, o, o - 1, o + 1, o); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const TR = 26;   // points de la traînée

export class Sabres {
  constructor(scene, env, n = 4) {
    this.scene = scene; this.groupes = []; this.iAcier = -1; this.tex = new Map();
    const P = (o) => new THREE.MeshPhysicalMaterial({ envMap: env, ...o });
    this.mLame = P({ color: '#fff', metalness: 0.75, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, envMapIntensity: 1.7 });
    this.mOr = P({ color: '#ffbf45', metalness: 1, roughness: 0.25, envMapIntensity: 1.6 }); this.mTresse = P({ color: '#b8141f', roughness: 0.6, sheen: 0.6, side: THREE.DoubleSide }); this.mPeau = P({ color: '#fff6e6', roughness: 0.55 }); this.mFourreau = P({ color: '#15131c', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    // le fil et la ligne de trempe sont faits de lumière : ils dépassent 1 et rayonnent (post.js) ; un éclat court le long de la lame
    this.uLame = { uL: { value: new THREE.Color('#a9dcff') }, uF: { value: 1 }, uTe: { value: 0 }, uArc: { value: 0 } };
    this.mLame.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uLame); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uL; uniform float uF, uTe, uArc;').replace('#include <emissivemap_fragment>', `
      { float v = vMapUv.y, x = vMapUv.x; vec3 l = mix(uL, 0.55 + 0.45 * cos(6.283 * (x * 1.2 - uTe * 0.6 + vec3(0.0, 0.33, 0.67))), uArc); float e = fract(uTe * 0.55); totalEmissiveRadiance += l * (pow(1.0 - v, 5.0) * 2.6 + 0.35 * exp(-pow((v - 0.3) / 0.09, 2.0)) + 1.5 * exp(-pow((x - e * 1.6 + 0.3) / 0.05, 2.0))) * uF; }`); };
    const gl = geoLame(), gg = geoGarde(), gp = new THREE.CapsuleGeometry(0.185, 1.95, 8, 24).rotateZ(Math.PI / 2).scale(1, 1.25, 1).translate(-1.16, 0, 0), t1 = tresse(1, 0.215), t2 = tresse(-1, 0.225), po = new THREE.CapsuleGeometry(0.215, 0.12, 8, 24).rotateZ(Math.PI / 2).scale(1, 1.25, 1).translate(-2.2, 0, 0), ha = new THREE.BoxGeometry(0.2, 0.5, 0.17).translate(0.12, 0, 0);
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(), add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); };
      add(gl, this.mLame); add(gg, this.mOr); add(ha, this.mOr); add(gp, this.mPeau); add(t1, this.mTresse); add(t2, this.mTresse); add(po, this.mOr);
      g.matrixAutoUpdate = false; g.visible = false; scene.add(g);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR * 6), 3).setUsage(THREE.DynamicDrawUsage)); const uv = new Float32Array(TR * 4), ix = []; for (let k = 0; k < TR; k++) { uv.set([k / (TR - 1), 0, k / (TR - 1), 1], k * 4); if (k) { const o = k * 2; ix.push(o - 2, o - 1, o, o - 1, o + 1, o); } } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
      const mt = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#a9dcff') }, f: { value: 1 } },
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float f; void main(){ float a = pow(1.0 - u.x, 1.6) * (0.22 + 0.7 * pow(u.y, 4.0) + 1.1 * smoothstep(0.93, 1.0, u.y)); a *= 0.75 + 0.25 * sin(u.y * 60.0); gl_FragColor = vec4(mix(c, vec3(1.0), 0.45 * u.y * u.y * (1.0 - u.x)) * a * f * 1.7, 1.0); }' });
      const tr = new THREE.Mesh(geo, mt); tr.frustumCulled = false; tr.visible = false; tr.renderOrder = 6; scene.add(tr);
      this.groupes.push({ g, tr, pts: [], pose: null });
    }
    // fourreau : même courbe que la lame, embouts dorés, cordon
    const f = this.fourreau = new THREE.Group(), n2 = 48, prof = [], ix = [], seg = 24, p = [];
    for (let i = 0; i <= n2; i++) { const x = 0.05 + (L + 0.12) * i / n2, r = 0.33 * (1 - 0.15 * i / n2) * (i > n2 - 3 ? Math.sqrt(Math.max(0.02, (n2 - i) / 3)) : 1); prof.push(r); for (let k = 0; k <= seg; k++) { const a = k / seg * 6.2832; p.push(x, courbe(Math.min(L, x)) + Math.cos(a) * r, Math.sin(a) * r * 0.62); } if (i) for (let k = 0; k < seg; k++) { const o = i * (seg + 1) + k, q = o - seg - 1; ix.push(q, o, q + 1, o, o + 1, q + 1); } }
    const gf = new THREE.BufferGeometry(); gf.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gf.setIndex(ix); gf.computeVertexNormals(); this.mFourreau.side = THREE.DoubleSide; const mf = new THREE.Mesh(gf, this.mFourreau); mf.castShadow = true; f.add(mf);
    for (const [x, w] of [[0.12, 0.1], [1.5, 0.07], [1.75, 0.07], [L - 0.25, 0.12]]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.32, w * 0.8, 12, 40).rotateY(Math.PI / 2).scale(1.4, 1.05, 0.7), this.mOr); b.position.set(x, courbe(x), 0); b.castShadow = true; f.add(b); }
    f.matrixAutoUpdate = false; f.visible = false; scene.add(f);
    this.acier(0);
  }
  acier(i) {
    i = Math.max(0, Math.min(ACIERS.length - 1, i | 0)); if (i === this.iAcier) return; this.iAcier = i; const a = this.a = ACIERS[i];
    if (!this.tex.has(i)) this.tex.set(i, texLame(a)); this.mLame.map = this.tex.get(i); this.mLame.needsUpdate = true; this.mLame.emissive.set(a.lueur); this.mLame.emissiveIntensity = i ? 0.16 : 0.1;
    this.uLame.uL.value.set(a.lueur); this.uLame.uArc.value = a.arc ? 1 : 0; this.uLame.uF.value = i ? 1.15 : 0.8; this.mTresse.color.set(a.tresse); this.mOr.color.set(a.or); this.mFourreau.color.set(a.fourreau); this.groupes.forEach((x) => x.tr.material.uniforms.c.value.set(a.lueur));
  }
  // place un objet : le point local (s, 0, 0) arrive en P ; dir = garde → pointe ; tranchant = direction que regarde le fil
  matrice(o, P, dir, tranchant, s, k = 1) {
    const X = dir.clone().normalize(), Y = tranchant.clone().negate().addScaledVector(X, tranchant.dot(X)).normalize(), Z = X.clone().cross(Y);
    o.matrix.makeBasis(X, Y, Z).scale(V(k, k, k)); o.matrix.setPosition(P.x - X.x * s * k - Y.x * courbe(s) * k, P.y - X.y * s * k - Y.y * courbe(s) * k, P.z - X.z * s * k - Y.z * courbe(s) * k); o.matrixWorldNeedsUpdate = true;
  }
  placer(i, P, dir, tranchant, { s = L, trace = true, k = 1 } = {}) {
    const b = this.groupes[i]; this.matrice(b.g, P, dir, tranchant, s, k); b.g.visible = true; b.trace = trace;
  }
  ranger(i = -1) { this.groupes.forEach((b, j) => { if (i < 0 || i === j) { b.g.visible = false; b.trace = false; } }); }
  couperTraces() { this.groupes.forEach((b) => { b.pts.length = 0; }); }
  maj(t = 0) { this.uLame.uTe.value = t;
   // traînées : bande entre le milieu de la lame et la pointe, sur les dernières images
    for (const b of this.groupes) {
      if (b.g.visible && b.trace) { const m = b.g.matrix; b.pts.unshift([V(L * 0.3, courbe(L * 0.3), 0).applyMatrix4(m), V(L * 0.985, courbe(L), 0).applyMatrix4(m)]); if (b.pts.length > 14) b.pts.pop(); } else if (b.pts.length) { b.pts.pop(); b.pts.pop(); }
      const n = b.pts.length; b.tr.visible = n > 2; if (n <= 2) continue;
      const a = b.tr.geometry.attributes.position.array; for (let k = 0; k < TR; k++) { const x = k / (TR - 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i; for (let e = 0; e < 2; e++) { const p = b.pts[i][e], q = b.pts[i + 1][e], o = k * 6 + e * 3; a[o] = p.x + (q.x - p.x) * f; a[o + 1] = p.y + (q.y - p.y) * f; a[o + 2] = p.z + (q.z - p.z) * f; } } b.tr.geometry.attributes.position.needsUpdate = true;
    }
  }
}
