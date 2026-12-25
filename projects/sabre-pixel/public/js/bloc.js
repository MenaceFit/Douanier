// Le bloc découpé par le sabre : N × N colonnes à arêtes rondes, un seul maillage instancié, tout bouge dans la carte
// graphique (aucune écriture par image côté processeur). Tant qu'une ligne n'est pas coupée, les colonnes voisines se
// touchent exactement : on voit un bloc plein. Quand la lame passe (uA = coupes en x, uB = coupes en z), la ligne s'ouvre
// derrière elle, les morceaux s'écartent avec un ressort, basculent un peu, et prennent la couleur moyenne de leur zone.
import * as THREE from 'three';

export const W = 7.4, H = 1.05;              // côté et hauteur du bloc
export const MATIERES = { laque: 0, savon: 1, jade: 2, metal: 3, glace: 4, neon: 5, lave: 6, chocolat: 7 };
const REGLAGES = {                            // roughness, clearcoat, metalness, teinte mélangée, dose
  laque: [0.32, 1, 0], savon: [0.5, 0.25, 0], jade: [0.2, 1, 0], metal: [0.24, 0.6, 0.85], glace: [0.08, 1, 0.05], neon: [0.3, 1, 0], lave: [0.5, 0.35, 0], chocolat: [0.36, 0.55, 0],
};

const COMMUN = `
uniform float uN, uDe, uVers, uA, uB, uDur, uSensA, uSensB, uEcart, uFin, uCell, uHaut, uCalme;
#define W ${W.toFixed(3)}
float pasDe(){ return uN / uDe; } float pasVers(){ return uN / uVers; }
float reste(float a, float b){ return a - b * floor(a / b + 0.001); }
// temps écoulé (0 = la lame passe ici, 1 = une durée de coupe plus tard) sur une ligne neuve ; s = place le long de la ligne
float depuis(float s, float axe){ float t = axe < 0.5 ? uA : uB, sens = axe < 0.5 ? uSensA : uSensB; return t / uDur - (sens > 0.0 ? s : 1.0 - s); }
float ouvre(float L, float s, float axe){ if (L < 0.5 || L > uN - 0.5 || reste(L + 0.01, pasDe()) < 0.1) return 1.0; if (reste(L + 0.01, pasVers()) < 0.1) return smoothstep(0.0, 0.10, depuis(s, axe)); return 0.0; }
float neuf(float L, float s, float axe){ if (L < 0.5 || L > uN - 0.5 || reste(L + 0.01, pasDe()) < 0.1 || reste(L + 0.01, pasVers()) > 0.1) return 0.0; float d = depuis(s, axe); return d < 0.0 ? 0.0 : exp(-d * uDur * 7.0); }
`;
const SOMMET = `
attribute vec2 aCel; ${COMMUN}
uniform sampler2D tAvant, tApres; uniform vec4 uLigne[7]; uniform float uGlisse, uEclat, uTemp, uMode, uHD, uVague, uTour, uGraine, uCubes, uChute, uSaut, uForme, uTourne; uniform sampler2D tForme;
flat varying vec4 vBord; flat varying vec3 vPiece, vFine; flat varying vec2 vC; varying vec2 vPl; varying float vHaut, vY, vHDp, vOr, vVu; varying vec3 vPf;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uGraine) * 43758.5453); }
mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t); return mat3(c + a.x*a.x*(1.-c), a.y*a.x*(1.-c)+a.z*s, a.z*a.x*(1.-c)-a.y*s, a.x*a.y*(1.-c)-a.z*s, c + a.y*a.y*(1.-c), a.z*a.y*(1.-c)+a.x*s, a.x*a.z*(1.-c)+a.y*s, a.y*a.z*(1.-c)-a.x*s, c + a.z*a.z*(1.-c)); }
float ressort(float t){ return t <= 0.0 ? 0.0 : 1.0 - exp(-7.5 * t) * cos(17.0 * t); }
float rebond(float t){ return t <= 0.0 ? 0.0 : exp(-6.0 * t) * sin(min(t * 13.0, 12.566)); }
void former(out vec3 P, out vec3 Nn) {
  float sx = position.x, a = position.y, sz = position.z, c = W / uN; vec2 id = aCel, cc = (id + 0.5) / uN; vC = id; vPf = vec3(0.0);
  float pa = pasDe(), pb = pasVers();
  vec2 A = (floor(id / pa + 0.001) + 0.5) * pa * c - W * 0.5, B = (floor(id / pb + 0.001) + 0.5) * pb * c - W * 0.5;    // centres du morceau avant / après
  float Lx = id.x + (sx > 0.0 ? 1.0 : 0.0), Lz = id.y + (sz > 0.0 ? 1.0 : 0.0);
  float sX = (id.x + 0.5 + sx * 0.5) / uN, sZ = (id.y + 0.5 + sz * 0.5) / uN;
  float ox = ouvre(Lx, sZ, 0.0), oz = ouvre(Lz, sX, 1.0), r = min(0.055, c * 0.30), rx = r * ox, rz = r * oz;
  float th = clamp(a, 0.0, 1.0) * 1.5707963, q = 1.0 - sin(th), rc = abs(normal.x) > 0.5 ? rx : abs(normal.z) > 0.5 ? rz : 0.0;
  bool dessus = normal.y > 0.5; if (dessus) { q = 1.0; rc = 0.0; }
  vec3 p = vec3(Lx * c - W * 0.5 - sx * rx * q, uHaut - rc * (1.0 - cos(th)), Lz * c - W * 0.5 - sz * rz * q);
  if (a > 1.5 && rc > 0.0) p.y = 0.0;   // côté pas encore coupé : pas de mur (rien à cacher)
  vec3 n = dessus ? vec3(0.0, 1.0, 0.0) : normalize(normal * (sin(th) + 0.0001) + vec3(0.0, cos(th), 0.0)); if (a > 1.5) n = normal;
  vHaut = dessus ? 1.0 : 1.0 - min(a, 1.0); vPl = p.xz; vY = p.y;
  // --- découpe : chaque morceau s'ouvre quand la lame a fini de le traverser
  float ta = (depuis((A.y + (uSensA > 0.0 ? 0.35 : -0.35) * pa * c) / W + 0.5, 0.0)) * uDur, tb = (depuis((B.x + (uSensB > 0.0 ? 0.35 : -0.35) * pb * c) / W + 0.5, 1.0)) * uDur;
  float ea = mix(ressort(ta), 1.0, uCalme), eb = mix(ressort(tb), 1.0, uCalme), libre = 1.0 - uCalme, tp = pb * c;
  vec2 ec = A * uEcart + (B - A) * uEcart * vec2(ea, eb);
  float ba = rebond(ta) * libre, bb = rebond(tb) * libre, haut = 0.16 * pow(tp, 0.35);
  vec3 piv = vec3(B.x, 0.0, B.y); vec3 d = p - piv; float ia = clamp(0.16 / (0.6 + tp), 0.03, 0.2) * 1.3;
  mat3 R = rot(vec3(0.0, 0.0, 1.0), -sign(B.x - A.x) * ba * ia) * rot(vec3(1.0, 0.0, 0.0), sign(B.y - A.y) * bb * ia);
  if (pa != pb) { d = R * d; n = R * n; p = piv + d; p.y += haut * (max(0.0, ba) + max(0.0, bb)) + ia * tp * 0.4 * (abs(ba) + abs(bb)); }
  p.xz += ec; vec3 co = vec3(cc.x * W - W * 0.5 + ec.x, 0.0, cc.y * W - W * 0.5 + ec.y);   // centre de la colonne
  // le spectateur « tape » : petite onde
  float dc = length(co.xz);
  // --- révélation : une onde part du centre, chaque cube saute et prend son morceau de photo nette
  float tv = uVague - dc * 0.085; if (uVague > 0.0 && tv > 0.0) p.y += 0.55 * exp(-5.0 * tv) * sin(min(tv * 11.0, 3.1416));
  vHDp = uVague > 0.0 ? smoothstep(0.0, 0.16, tv) : uHD;
  // --- les cubes se retournent en vague (diagonale) : photo → or
  float tf = clamp(uTour * 1.75 - (cc.x + cc.y) * 0.375 - 0.02 * h1(id), 0.0, 1.0); vOr = step(0.5, tf); float cube = max(uCubes, sin(tf * 3.1416));
  float hc = mix(uHaut, min(uHaut, c * 1.15), cube); if (cube > 0.0 && p.y < uHaut * 0.98) p.y = max(p.y, uHaut - hc);
  if (tf > 0.0 && tf < 1.0) { float an = tf < 0.5 ? tf * 3.1416 : (tf - 1.0) * 3.1416; vec3 pc = vec3(co.x, uHaut - hc * 0.5, co.z); mat3 F = rot(normalize(vec3(1.0, 0.0, -1.0)), an); p = pc + F * (p - pc); n = F * n; p.y += sin(tf * 3.1416) * (0.35 + c * 1.2); }
  p.y += uSaut;
  // --- finales
  vec3 cen = vec3(co.x, uHaut - hc * 0.5 + uSaut, co.z); vec3 dep = vec3(0.0); vVu = 1.0; float hr = h1(id), hs = h1(id + 7.3);
  if (uGlisse > 0.0) { for (int i = 0; i < 7; i++) { vec4 L = uLigne[i]; if (L.w == 0.0) continue; float s = sign(dot(co.xz, L.xy) - L.z); dep.xz += s * L.xy * 0.17 * uGlisse + s * vec2(-L.y, L.x) * 0.3 * L.w * uGlisse; } }
  float te = -1.0; vec3 v = vec3(0.0); float g = 26.0;
  if (uForme > 0.0) {   // métamorphose : chaque cube s'envole en arc et prend sa place dans la forme, qui tourne face au spectateur
    vec4 F0 = texelFetch(tForme, ivec2(id), 0); float kf = clamp((uForme - 0.32 * hr - 0.045 * dc) / 0.62, 0.0, 1.0); kf = kf * kf * (3.0 - 2.0 * kf);
    float ct = cos(uTourne), st = sin(uTourne); mat3 T0 = mat3(ct, 0.0, -st, 0.0, 1.0, 0.0, st, 0.0, ct), V0 = mat3(1.0, 0.0, 0.0, 0.0, 0.414, -0.910, 0.0, 0.910, 0.414);
    vec3 of = V0 * (T0 * F0.xyz), C0 = vec3(0.0, 2.4, 0.55), but = C0 + of, arc = vec3(-co.z, 0.0, co.x) * 0.45 * sin(kf * 3.1416) + vec3(0.0, (1.2 + 2.6 * hs) * sin(kf * 3.1416), 0.0);
    vPf = vec3(F0.x, -F0.y, kf); vec3 l0 = (p - cen) * mix(1.0, min(1.0, F0.w / c * 0.97), kf); mat3 K0 = V0 * T0 * rot(normalize(vec3(-F0.y, F0.x, 0.001)), length(F0.xy) * 0.16 * step(0.0, F0.z)); vec3 lf = K0 * vec3(l0.x, -l0.z, l0.y), nf0 = K0 * vec3(n.x, -n.z, n.y); mat3 Kt = rot(normalize(vec3(hr - 0.5, 0.4, hs - 0.5)), (1.0 - kf) * 9.0 * step(0.001, kf));
    vec3 c1 = mix(cen, but, kf) + arc; p = c1 + (kf > 0.0 ? Kt * mix(l0, lf, step(0.001, kf)) : l0); n = kf > 0.0 ? Kt * nf0 : n; cen = c1;
    if (uEclat > 0.0 && uMode > 3.5) { te = uEclat - 0.05 * hr; v = normalize(of + vec3(0.0, 0.6, 0.0)) * (5.0 + 9.0 * hs) + vec3(0.0, 3.0, 0.0); g = 15.0; }
  }
  if (uEclat > 0.0 && uMode < 3.5) {
    vec2 dir = co.xz / (dc + 0.35);
    if (uMode < 0.5) { te = uEclat; v = vec3(dir.x * (3.0 + 7.0 * hr) + dep.x * 4.0, 7.0 + 9.0 * hs - dc * 0.6, dir.y * (3.0 + 7.0 * hr) + dep.z * 4.0); }                      // iaï : tout s'envole d'un coup
    else if (uMode > 2.5) { te = uEclat - dc * 0.055; v = vec3(dir.x * (2.0 + 8.0 * hr), 6.0 + 11.0 * hs, dir.y * (2.0 + 8.0 * hr)); }                                             // impact : onde de choc
    else if (uMode < 1.5) { te = uEclat - (dc * 0.075 + 0.05 * hr); }                                                                                                                                                                  // tempête
    else { float tr = floor(cc.y * 8.0); te = uEclat - tr * uChute - 0.02 * hr; v = vec3((mod(tr, 2.0) < 0.5 ? -1.0 : 1.0) * (9.0 + 3.0 * hr), 1.6 + 2.4 * hs, (hr - 0.5) * 1.6); g = 15.0; }      // tranches
  }
  if (te > 0.0) {
    vec3 ax = normalize(vec3(hr - 0.5, hs - 0.5, h1(id + 3.1) - 0.5)); mat3 K = rot(ax, te * (6.0 + 10.0 * hs)); vec3 l = p - cen; float k = 1.0;
    if (uMode > 0.5 && uMode < 1.5) { float an = te * te * 7.5 + te * 1.2, ra = mix(dc, 0.0, smoothstep(0.35, 1.05, te)) * (1.0 + 0.35 * sin(te * 3.0)); vec2 u = co.xz / (dc + 0.001); vec2 w = vec2(u.x * cos(an) - u.y * sin(an), u.x * sin(an) + u.y * cos(an)) * ra; dep = vec3(w.x - co.x, 9.0 * te * te * (0.5 + 0.5 * hs), w.y - co.z); k = 1.0 - smoothstep(0.8, 1.15, te); }
    else { dep += v * te - vec3(0.0, 0.5 * g * te * te, 0.0); k = 1.0 + 0.5 * uCubes * min(1.0, te * 3.0); if (cen.y + dep.y < 0.12 && uMode < 0.5) { } }
    p = cen + K * l * k; n = K * n; vVu = k > 0.01 ? 1.0 : 0.0;   // cube disparu : réduit à un point (pas de « discard », qui empêche la carte graphique d'éviter les pixels cachés)
  }
  p += dep; P = p; Nn = n;
  // --- couleur et bords du morceau (pour le biseau dessiné par pixel)
  float cb = clamp(mix(step(0.0, tb), 1.0, 0.0) * smoothstep(0.0, 0.05, tb), 0.0, 1.0);
  ivec2 ta2 = ivec2(floor(id / pa + 0.001)), tb2 = ivec2(floor(id / pb + 0.001)); vPiece = mix(texelFetch(tAvant, ta2, 0).rgb, texelFetch(tApres, tb2, 0).rgb, cb); vFine = vPiece;
  { float g = clamp((mix(pa, pb, cb) * 7.4 / uN - 0.6) / 3.0, 0.0, 1.0), l = dot(vPiece, vec3(0.2126, 0.7152, 0.0722)); vPiece = clamp(mix(vec3(l), vPiece, 1.0 + 0.8 * g) * (1.0 + 0.12 * g), 0.0, 1.0); }   // gros morceaux : la moyenne d'une photo est grise, on ravive
  float px = ta > 0.0 ? pb : pa, pz = tb > 0.0 ? pb : pa; vec2 g0 = floor(id / vec2(px, pz) + 0.001) * vec2(px, pz); vBord = vec4(g0, g0 + vec2(px, pz));
}`;

// Bruits et facettes calculés UNE fois au chargement (avant : jusqu'à 200 sinus par pixel et par image, le plus gros coût de la scène).
// tBruit : r = nuage à 4 octaves, g = bruit simple, période 8. tFac : cellules 8×8 → r, g, a = hasards de la facette, b = distance à l'arête.
function textures() {
  const h = (x, y, m) => { x = ((x % m) + m) % m; y = ((y % m) + m) % m; const v = Math.sin(x * 269.5 + y * 183.3 + m * 1.7) * 43758.5453; return v - Math.floor(v); };
  const br = (x, y, m) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (h(i, j, m) * (1 - f) + h(i + 1, j, m) * f) * (1 - g) + (h(i, j + 1, m) * (1 - f) + h(i + 1, j + 1, m) * f) * g; };
  const T = 256, a = new Uint8Array(T * T * 4), V = 512, b = new Uint8Array(V * V * 4);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const u = x / T * 8, v = y / T * 8, o = (y * T + x) * 4; let s = 0, k = 0.5; for (let i = 0; i < 4; i++) { const m = 8 << i; s += k * br(u * (1 << i), v * (1 << i), m); k *= 0.5; } a[o] = s * 255; a[o + 1] = br(u, v, 8) * 255; a[o + 3] = 255; }
  for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { const u = x / V * 8, v = y / V * 8, i = Math.floor(u), j = Math.floor(v), o = (y * V + x) * 4; let d1 = 9, d2 = 9, ci = 0, cj = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const X = i + p + h(i + p, j + q, 8) * 0.86 + 0.07 - u, Y = j + q + h(i + p + 3, j + q + 5, 8) * 0.86 + 0.07 - v, d = X * X + Y * Y; if (d < d1) { d2 = d1; d1 = d; ci = i + p; cj = j + q; } else if (d < d2) d2 = d; }
    b[o] = h(ci + 1, cj + 2, 8) * 255; b[o + 1] = h(ci + 4, cj + 1, 8) * 255; b[o + 2] = Math.min(1, Math.sqrt(d2) - Math.sqrt(d1)) * 255; b[o + 3] = h(ci + 6, cj + 3, 8) * 255; }
  return [[a, T], [b, V]].map(([d, n]) => { const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t; });
}

export class Bloc {
  constructor(scene) {
    this.scene = scene; const [tBruit, tFac] = textures(); this.pans = 3;
    const U = this.u = { uN: { value: 64 }, uDe: { value: 1 }, uVers: { value: 1 }, uA: { value: 9 }, uB: { value: 9 }, uDur: { value: 0.2 }, uSensA: { value: 1 }, uSensB: { value: 1 }, uEcart: { value: 0.06 }, uFin: { value: 0 }, uCell: { value: 1 }, uHaut: { value: H }, uCalme: { value: 1 },
      tAvant: { value: null }, tApres: { value: null }, tPhoto: { value: null }, uLigne: { value: Array.from({ length: 7 }, () => new THREE.Vector4()) }, uGlisse: { value: 0 }, uEclat: { value: 0 }, uTemp: { value: 0 }, uMode: { value: 0 }, uHD: { value: 0 }, uVague: { value: 0 }, uTour: { value: 0 }, uGraine: { value: 0 }, uCubes: { value: 0 }, uChute: { value: 0.1 }, uSaut: { value: 0 }, uForme: { value: 0 }, uTourne: { value: 0 }, tForme: { value: null },
      uLame: { value: new THREE.Color('#9fd8ff') }, uOr: { value: new THREE.Color('#ffb52e') }, uOr2: { value: new THREE.Color('#ffe27a') }, uMat: { value: 0 }, uMotif: { value: 1 }, uBalai: { value: -99 }, uNuit: { value: 0 }, tBruit: { value: tBruit }, tFac: { value: tFac } };
    // trois matières au même dessin : vernie (deux couches de reflets), légère (une seule, un peu plus lisse pour garder l'éclat), simple (un faux reflet)
    this.vernie = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }); this.legere = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }); this.simple = new THREE.MeshLambertMaterial({ color: '#ffffff' }); this.simple.defines = { SIMPLE: '' }; this.mat = this.vernie;
    this.vernie.onBeforeCompile = this.legere.onBeforeCompile = this.simple.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SOMMET)
        .replace('#include <beginnormal_vertex>', 'vec3 P_, N_; former(P_, N_); vec3 objectNormal = N_;').replace('#include <begin_vertex>', 'vec3 transformed = P_;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        ${COMMUN} uniform sampler2D tPhoto; uniform vec3 uLame, uOr, uOr2; uniform float uHD, uTemp, uEclat, uForme; uniform float uMat, uMotif, uBalai, uNuit, uGraine;
        flat varying vec4 vBord; flat varying vec3 vPiece, vFine; flat varying vec2 vC; varying vec2 vPl; varying float vHaut, vY, vHDp, vOr, vVu; varying vec3 vPf;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(269.5, 183.3))) * 43758.5453); }
        uniform sampler2D tBruit, tFac; float bruit(vec2 p){ return texture2D(tBruit, p * 0.125).g; } float fbm(vec2 p){ return texture2D(tBruit, p * 0.125).r; }
        float veine(vec2 p){ vec2 q = p + 1.4 * vec2(fbm(p * 0.9), fbm(p * 0.9 + 5.2)); return 1.0 - smoothstep(0.0, 0.05, abs(fbm(q * 0.9) - 0.48)); }
        float gLueur, gBord, gFac; vec3 gBiseau, gTaille;
        vec4 facette(vec2 p){ return texture2D(tFac, p * 0.125); }`)
        .replace('#include <color_fragment>', `
        vec2 pl = clamp(vPl, vec2(-W * 0.5), vec2(W * 0.5)), uv0 = pl / W + 0.5; float c0 = W / uN; vec4 bd = vBord * c0 - W * 0.5;
        float s0x = uv0.y, s0z = uv0.x, haut = step(0.35, vHaut);
        vec4 o = vec4(1.0), nf = vec4(0.0);
        if (uDe != uVers) { o = vec4(ouvre(vBord.x, s0x, 0.0), ouvre(vBord.y, s0z, 1.0), ouvre(vBord.z, s0x, 0.0), ouvre(vBord.w, s0z, 1.0));
        nf = vec4(neuf(vBord.x, s0x, 0.0), neuf(vBord.y, s0z, 1.0), neuf(vBord.z, s0x, 0.0), neuf(vBord.w, s0z, 1.0)); }
        float tm = (vBord.z - vBord.x) * c0, R = clamp(tm * 0.17, 0.02, 0.17); vec4 di = vec4(pl.x - bd.x, pl.y - bd.y, bd.z - pl.x, bd.w - pl.y);
        vec4 pr = clamp(1.0 - di / R, 0.0, 1.0); pr *= pr * o; gBiseau = vec3(pr.z - pr.x, 0.0, pr.w - pr.y) * haut * (1.0 - vOr * 0.6) * (1.0 - vHDp * 0.45) * (1.0 - 0.8 * vPf.z); gTaille = vec3(0.0);
        gBord = max(max(pr.x, pr.y), max(pr.z, pr.w));
        vec4 lu = exp(-di / (R * 1.1 + 0.02)) * nf; gLueur = max(max(lu.x, lu.y), max(lu.z, lu.w)) * mix(0.75, 1.0, haut);
        vec3 ph = texture2D(tPhoto, uv0).rgb, col = mix(vPiece, ph, vHDp * haut);
        float mt = uMotif * (1.0 - vHDp), fo = 0.0; vec3 em = vec3(0.0); vec2 q0 = pl * 0.8 + uGraine;
        if (mt > 0.01) {
          if (uMat < 0.5) { float w = veine(q0 * 0.9) * mt; col = mix(col, uOr * 1.1, w * 0.9); em += uOr * w * 0.12; }            // laque : veines d'or
          else if (uMat < 1.5) { float w = fbm(q0 * vec2(1.0, 2.2) + 2.0 * fbm(q0 * 1.6)); col = mix(col, vec3(1.0), smoothstep(0.42, 0.62, w) * 0.42 * mt); }                                                      // savon : volutes laiteuses
          else if (uMat < 2.5) { float w = fbm(q0 * 1.4 + 1.5 * fbm(q0 * 2.0)); col *= mix(1.0, 0.62 + 0.85 * w, mt); em += col * 0.12 * mt; }                                                                                        // jade : nuages dans la pierre
          else if (uMat < 3.5) { float w = bruit(vec2(pl.x * 2.0, pl.y * 90.0)) + 0.5 * bruit(vec2(pl.x * 4.0, pl.y * 210.0)); col *= mix(1.0, 0.8 + 0.28 * w, mt); }                                             // métal brossé
          else if (uMat < 4.5) { float w = veine(q0 * 1.1 + 3.0); col = mix(col, vec3(0.92, 0.98, 1.0), (0.18 + 0.55 * w) * mt); }                                                                                                                   // glace : fissures
          else if (uMat < 5.5) { }
          else if (uMat < 6.5) { float w = veine(q0 * 1.0 + 8.0); col = mix(col, col * 0.34, mt * 0.9) * (1.0 - w * mt); em += vec3(1.0, 0.13, 0.005) * w * 1.1 * mt; }                                                                    // lave : croûte sombre, veines vives
          else { float w = fbm(q0 * vec2(0.9, 1.6) + 1.6 * fbm(q0 * 1.2)); col = mix(col, mix(vec3(0.115, 0.036, 0.013), vec3(0.33, 0.125, 0.045), smoothstep(0.3, 0.7, w)), mt * 0.88); }   // chocolat : tourbillons noir et lait
        }
        if (uMat > 4.5 && uMat < 5.5) { em += col * gBord * 1.1; col *= mix(1.0, 0.72, (1.0 - gBord) * (1.0 - vHDp)); }                                                                                                                                    // néon : arêtes allumées
        { float gl = clamp(1.0 - ((pl.x - bd.x) * 0.8 + (pl.y - bd.y)) / (tm * 0.95), 0.0, 1.0); em += vec3(1.0) * gl * gl * 0.10 * haut * (1.0 - vHDp) * (1.0 - vOr); }   // reflet doux en haut à gauche de chaque morceau
        float coeur = (1.0 - haut) * smoothstep(0.0, 0.9, 1.0 - vY / uHaut); col *= 1.0 - 0.45 * coeur;
        if (vOr > 0.5) {   // pierre taillée : grandes facettes, couche profonde qui glisse avec la caméra, arêtes claires, cubes qui scintillent
          vec2 pg = mix(pl, vPf.xy, step(0.5, vPf.z)), q1 = pg * 0.62 + uGraine, pr0 = (cameraPosition.xz - vec2(0.0, 11.2)) * 0.10; vec4 f1 = facette(q1), f2 = facette(pg * 1.25 + pr0 + uGraine * 1.7); float s1 = f1.a, s2 = f2.a;
          gTaille = vec3(f1.r - 0.5, 0.0, f1.g - 0.5) * 0.95; float ar = exp(-f1.z * 16.0), k2 = s2 * s2;
          col = mix(uOr * uOr * 0.18, uOr, s1 * s1); col = mix(col, uOr2, 0.6 * k2 * k2 * s1); em += uOr * (0.04 + 0.42 * k2 * s1) + uOr2 * (ar * 0.55 + 0.12 * exp(-f2.z * 22.0));
          float sc = h2(vC + 3.0), cl = pow(max(0.0, sin(uTemp * (2.0 + 3.0 * sc) + sc * 90.0)), 24.0); em += uOr2 * step(0.90, sc) * cl * 2.6 + uOr2 * 2.2 * step(0.86, sc) * exp(-pow((pg.x + pg.y * 0.6 - uBalai) / 0.9, 2.0)); em += uOr * min(1.0, uForme) * 0.12; }
        vec2 pb = mix(pl, vPf.xy, step(0.5, vPf.z)); float ba = exp(-pow((pb.x + pb.y * 0.6 - uBalai) / 0.42, 2.0)) * mix(haut, 1.0, vPf.z); em += vec3(1.0) * ba * (vOr > 0.5 ? 0.55 : 0.30);
        em += mix(uLame, vec3(1.0), gLueur * gLueur * 0.6) * gLueur * 3.4 * clamp(tm * 0.75, 0.10, 1.0) * (1.0 - 0.7 * smoothstep(20.0, 40.0, uVers)); em += vPiece * uNuit * 0.16 * (1.0 - vOr); em += ph * vHDp * haut * (1.0 - vOr) * 0.14;
        diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.42, vHDp * (1.0 - vOr)); if (vOr > 0.5) roughnessFactor = 0.13;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.0, vHDp); if (vOr > 0.5) metalnessFactor = 0.3;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBiseau * 0.85 + (vOr > 0.5 ? gTaille + vec3(h2(vC + 1.0) - 0.5, 0.0, h2(vC + 2.0) - 0.5) * 0.10 : vec3(0.0)), 0.0)).xyz);')
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += em;
        #ifdef SIMPLE
          { vec3 rf = reflect(-normalize(vViewPosition), normal); float sp = max(0.0, dot(rf, normalize(vec3(-0.45, 0.62, 0.64)))); sp *= sp; sp *= sp; totalEmissiveRadiance += vec3(0.05 + 0.30 * sp * sp * sp) * (0.35 + diffuseColor.rgb); }
        #endif`);
    };
    const pr = this.profondeur = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    pr.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SOMMET).replace('#include <begin_vertex>', 'vec3 P_, N_; former(P_, N_); vec3 transformed = P_;'); };
    this.geo = new Map(); this.mesh = null; this.niv = []; this.grilles = [1];
  }
  // une colonne : dessus + 4 côtés (biseau en K pans + mur) ; position = (signe x, angle du biseau 0..1 ou 2 = pied, signe z)
  geometrie(N) {
    if (this.geo.has(N)) return this.geo.get(N);
    const K = Math.min(this.pans, N <= 64 ? 3 : N <= 128 ? 2 : 1), p = [], n = [], ix = [];
    const s = (x, a, z, nx, ny, nz) => { p.push(x, a, z); n.push(nx, ny, nz); return p.length / 3 - 1; };
    const [a, b, c, d] = [s(-1, 0, -1, 0, 1, 0), s(-1, 0, 1, 0, 1, 0), s(1, 0, 1, 0, 1, 0), s(1, 0, -1, 0, 1, 0)]; ix.push(a, b, c, a, c, d);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const bout = (e, k) => (nx ? s(nx, k, e, nx, 0, 0) : s(e, k, nz, 0, 0, nz)), sens = nx ? -nx : nz; let av = null;
      for (let k = 0; k <= K + 2; k++) { const v = k <= K ? k / K : k === K + 1 ? 1 : 2, l = [bout(-1, v), bout(1, v)]; if (av && k !== K + 1) { if (sens > 0) ix.push(av[0], l[0], l[1], av[0], l[1], av[1]); else ix.push(av[0], l[1], l[0], av[0], av[1], l[1]); } av = l; }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
    const cel = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { cel[i * 2] = i % N; cel[i * 2 + 1] = Math.floor(i / N); }
    g.setAttribute('aCel', new THREE.InstancedBufferAttribute(cel, 2)); g.instanceCount = N * N; this.geo.set(N, g); return g;
  }
  regler(p) {   // profil d'affichage : matière et finesse des biseaux
    this.mat = this[p.matiere]; if (this.mesh) this.mesh.material = this.mat;
    if (this.pans !== p.pans) { this.pans = p.pans; const av = this.mesh && this.mesh.geometry; this.geo.forEach((g) => { if (g !== av) g.dispose(); }); this.geo.clear(); if (av) { this.mesh.geometry = this.geometrie(this.u.uN.value); av.dispose(); } }
  }
  // tant que le bloc n'est coupé qu'en n × n morceaux, n × n colonnes suffisent (chaque morceau est rigide) : 4, 16, 64… au lieu de 4 096 et plus
  mailler(n) { if (this.u.uN.value === n) return; this.u.uN.value = n; this.mesh.geometry = this.geometrie(n); }
  matiere(nom) { const [r, c, m] = REGLAGES[nom] || REGLAGES.laque; this.vernie.roughness = r; this.vernie.clearcoat = c; this.legere.roughness = r * (1 - 0.45 * c); this.vernie.metalness = this.legere.metalness = m; this.u.uMat.value = MATIERES[nom] ?? 0; }
  // source : canvas carré net ; niveaux : [{ g, data }] couleurs moyennes par grille
  photo(source, niveaux, N) {
    this.niv.forEach((t) => t.dispose()); if (this.u.tPhoto.value) this.u.tPhoto.value.dispose();
    this.niv = niveaux.map(({ g, data }) => { const t = new THREE.DataTexture(data, g, g); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }); this.grilles = niveaux.map((x) => x.g);
    const p = new THREE.CanvasTexture(source); p.flipY = false; p.colorSpace = THREE.SRGBColorSpace; p.anisotropy = 4; this.u.tPhoto.value = p;
    this.u.uN.value = N; this.u.tAvant.value = this.u.tApres.value = this.niv[0];
    const g = this.geometrie(N);
    if (!this.mesh) { this.mesh = new THREE.Mesh(g, this.mat); this.vernie.shadowSide = this.legere.shadowSide = this.simple.shadowSide = THREE.FrontSide; this.mesh.customDepthMaterial = this.profondeur; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.scene.add(this.mesh); } else this.mesh.geometry = g;
  }
  forme(t) { if (this.u.tForme.value) this.u.tForme.value.dispose(); this.u.tForme.value = t; }
  montrer(o) { if (this.mesh) this.mesh.visible = o; } get actif() { return !!(this.mesh && this.mesh.visible); }
}
