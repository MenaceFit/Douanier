// La gelée : une vraie matière gluante, calculée par la carte graphique.
//  1. ONDES   : petite simulation (membrane élastique amortie) ; chaque doigt, goutte ou choc y laisse une onde.
//  2. RELIEF  : carte vue de dessus, RVB = couleur, A = hauteur. C'est ici que les slimes se pincent et se divisent.
//  3. SURFACE : grille déplacée par le relief, éclairée comme de la gelée (vernis, lumière dans la matière, ombres).
//  4. OMBRE   : ombre douce et lueur colorée posées sur le plateau.
// Le coût ne dépend pas du nombre de slimes : 4 ou 40 000 slimes = le même travail pour la carte graphique.
import * as THREE from 'three';

export const W = 7.4;                    // côté du slime au repos (unités 3D)
export const D = 11.2;                   // côté de la zone calculée (le slime peut déborder)
const NP = 12;                           // chocs traités par image au plus

const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ---------- éclairage commun (surface et gouttes)
export const LUMIERE = /* glsl */`
  uniform vec3 uCiel, uSol, uCle; uniform float uNuit;
  const vec3 L = normalize(vec3(-0.42, 0.80, 0.43));
  float cadre(vec2 q, vec2 c, vec2 h, float f){ vec2 d = abs(q - c) - h; return smoothstep(f, -f, max(d.x, d.y)); }
  // studio photo imaginaire reflété par le vernis : fenêtre à croisillons, réglette, grand dégradé
  vec3 studio(vec3 r, float flou){
    vec3 c = mix(uSol, uCiel, smoothstep(-0.25, 0.95, r.y));
    if (r.y > 0.04) {
      vec2 q = r.xz / r.y;
      float f = 0.05 + flou, fen = cadre(q, vec2(-0.95, -0.75), vec2(0.42, 0.5), f);
      fen *= 1.0 - 0.75 * (1.0 - smoothstep(0.02, 0.05 + flou, abs(q.x + 0.95))) * (1.0 - flou);
      fen *= 1.0 - 0.75 * (1.0 - smoothstep(0.02, 0.05 + flou, abs(q.y + 0.75))) * (1.0 - flou);
      c += uCle * fen * 13.0;
      c += mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.25, 0.75), uNuit) * cadre(q, vec2(1.35, -0.5), vec2(0.13, 0.9), f) * 7.0;
      c += mix(vec3(1.0, 0.93, 0.85), vec3(0.2, 0.85, 1.0), uNuit) * cadre(q, vec2(0.1, 1.9), vec2(1.1, 0.22), f * 2.0) * 3.0;
    }
    return c;
  }
  vec3 epaule(vec3 c){ return mix(c, 0.78 + 0.22 * (1.0 - exp(-(c - 0.78) / 0.22)), step(0.78, c)); }   // hautes lumières adoucies, couleurs intactes
  vec3 srgb(vec3 c){ c = clamp(epaule(max(c, 0.0)), 0.0, 1.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float fresnel(float nv, float f0){ return f0 + (1.0 - f0) * pow(1.0 - nv, 5.0); }
`;
const BRUIT = /* glsl */`
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 7.1)); }
  float bruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

const ONDES_F = /* glsl */`
  varying vec2 vUv; uniform sampler2D tO; uniform float uPas, uDt; uniform vec4 uChoc[${NP}];
  void main(){
    vec2 s = texture2D(tO, vUv).xy; float e = uPas;
    float l = texture2D(tO, vUv + vec2(e, 0)).x + texture2D(tO, vUv - vec2(e, 0)).x + texture2D(tO, vUv + vec2(0, e)).x + texture2D(tO, vUv - vec2(0, e)).x - 4.0 * s.x;
    // membrane élastique : propagation + rappel vers le repos + amortissement
    s.y += (l * 0.24 - s.x * 0.012) * uDt; s.y *= pow(0.955, uDt); s.x += s.y * uDt;
    vec2 p = (vUv - 0.5) * ${D.toFixed(1)};
    for (int i = 0; i < ${NP}; i++) { vec4 c = uChoc[i]; if (c.z > 0.0) { vec2 d = (p - c.xy) / c.z; s.y += c.w * exp(-dot(d, d)); } }
    gl_FragColor = vec4(clamp(s, -1.5, 1.5), 0.0, 1.0);
  }`;

const RELIEF_F = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D tPhoto, tAvant, tApres, tO;
  uniform float uDe, uVers, uT, uEtal, uDuree, uMode, uGraine, uTemps;
  uniform float uFus, uPhoto, uMarbre, uVrille, uFlou, uRond, uLarge, uHaut, uTourne, uTrou, uTrouR, uPop, uPopG, uCoule, uEcart;
  ${BRUIT}
  const float W = ${W.toFixed(1)}, D = ${D.toFixed(1)};
  // un slime : dôme aux coins ronds. l = position dans la case (-1..1), s = côté de la case, n = 2 rond … 4 carré arrondi
  float dome(vec2 l, float s, float ecart, float n){
    vec2 a = abs(l) / (1.0 - ecart); float r = pow(pow(a.x, n) + pow(a.y, n), 1.0 / n);
    return 0.45 * pow(s, 0.6) * pow(max(0.0, 1.0 - pow(r, 3.2)), 0.46);
  }
  // ordre dans lequel les cases se divisent (0 = première, 1 = dernière)
  float ordre(vec2 c, vec2 id, float g){
    float r = length(c) / 1.42;
    if (uMode < 0.5) return r;                                                         // du centre vers les bords
    if (uMode < 1.5) return c.x * 0.5 + 0.5;                                           // de gauche à droite
    if (uMode < 2.5) return (c.x + c.y) * 0.25 + 0.5;                                  // en diagonale
    if (uMode < 3.5) return fract(atan(c.y, c.x) / 6.2832 + 0.75);                     // en éventail
    if (uMode < 4.5) return h21(id + uGraine);                                         // au hasard
    if (uMode < 5.5) return 1.0 - r;                                                   // des bords vers le centre
    float x = mod(id.y, 2.0) < 0.5 ? id.x : g - 1.0 - id.x; return (id.y * g + x) / (g * g);   // en serpent
  }
  void main(){
    vec2 p = (vUv - 0.5) * D;
    float onde = texture2D(tO, vUv).x;
    // déformation d'ensemble : largeur, tourbillon, bords vivants
    vec2 q = p / uLarge; float rq = length(q);
    if (abs(uTourne) > 0.001) { float a = uTourne * exp(-rq * 0.45), ca = cos(a), sa = sin(a); q = mat2(ca, sa, -sa, ca) * q; }
    float vivant = 0.055 * (1.0 - smoothstep(1.0, 12.0, uVers)) + uCoule * 0.55;
    q += vivant * vec2(sin(q.y * 1.7 + uGraine + uTemps * 1.3) + 0.6 * sin(q.y * 3.9 - uTemps * 1.9), sin(q.x * 1.9 - uGraine * 1.7 + uTemps * 1.1) + 0.6 * sin(q.x * 3.3 + uTemps * 2.1));
    vec2 t = q / W + 0.5;                                    // 0..1 dans la photo
    if (t.x < -0.08 || t.x > 1.08 || t.y < -0.08 || t.y > 1.08) { gl_FragColor = vec4(textureLod(tPhoto, vec2(0.5), 9.0).rgb, 0.0); return; }
    vec2 tc = clamp(t, 0.0001, 0.9999);
    float dehors = step(0.0, t.x) * step(t.x, 1.0) * step(0.0, t.y) * step(t.y, 1.0);
    // cases avant / après
    vec2 A = tc * uDe, idA = floor(A), lA = (fract(A) * 2.0 - 1.0), B = tc * uVers, idB = floor(B), lB = (fract(B) * 2.0 - 1.0);
    float sA = W / uDe, sB = W / uVers;
    float d = ordre((idA + 0.5) / uDe * 2.0 - 1.0, idA, uDe), av = (uT - d * uEtal) / uDuree;   // avancement de la division de CETTE case
    float k = clamp(av, 0.0, 1.0), tau = max(0.0, av - 1.0);
    // la matière s'étire, se pince… et des filaments tiennent encore un instant (bruit le long du pli)
    float fil = bruit(p * (2.2 / max(0.35, sB)) + uGraine) ;
    float pince = smoothstep(0.0, 1.0, clamp(k * 1.55 - 0.55 * fil, 0.0, 1.0));
    float rebond = exp(-3.2 * tau) * cos(tau * 9.0) * step(1.0, av);
    float nA = mix(uDe < 1.5 ? 3.6 : 3.4, 2.0, uRond), nB = 3.2;
    float eA = uDe < 1.5 ? 0.0 : uEcart, eB = uEcart + 0.13 * max(0.0, rebond) * smoothstep(0.0, 0.4, sB);
    float hA = dome(lA, sA, eA, nA) * (1.0 + 0.42 * sin(3.1416 * k) * step(av, 1.0));
    float hB = dome(lB, sB, eB, nB) * (1.0 + 0.55 * rebond);
    float h = mix(hA, hB, pince);
    // fusion : les slimes se ressoudent en une seule plaque de gelée
    float plaque = dome(t * 2.0 - 1.0, W, 0.0, mix(4.6, 2.0, uRond)) * 0.62; h = mix(h, plaque, uFus) * dehors;
    // couleur : marbrures (photo tordue) → moyenne de la case → photo nette
    vec3 cA = texture2D(tAvant, (idA + 0.5) / uDe).rgb, cB = texture2D(tApres, (idB + 0.5) / uVers).rgb, c = mix(cA, cB, k);
    if (uMarbre > 0.001) {
      vec2 m = tc - 0.5; float rm = length(m), a = uVrille * exp(-rm * 2.2) + 0.5 * sin(m.x * 7.0 + uGraine) * uVrille * 0.25, ca = cos(a), sa = sin(a);
      m = mat2(ca, sa, -sa, ca) * m; m += 0.05 * uVrille * 0.3 * vec2(sin(m.y * 13.0 + uTemps * 0.6 + uGraine), cos(m.x * 11.0 - uTemps * 0.5));
      vec3 mb = textureLod(tPhoto, clamp(m + 0.5, 0.01, 0.99), uFlou).rgb; float lu = dot(mb, vec3(0.3, 0.6, 0.1));
      mb = max(vec3(0.0), mix(vec3(lu), mb, 1.35)); c = mix(c, mb, uMarbre);
    }
    c = mix(c, textureLod(tPhoto, tc, 0.0).rgb, uPhoto);
    // finales : cases qui éclatent une à une / déchirure par trous / coulée qui s'amincit
    if (uPop > 0.0) { vec2 P = tc * uPopG, iP = floor(P); float ap = (uPop - 1.0 * ordre((iP + 0.5) / uPopG * 2.0 - 1.0, iP, uPopG)) / 0.16;
      h *= ap < 0.0 ? 1.0 : ap < 1.0 ? 1.0 + 0.9 * sin(ap * 3.1416) * (1.0 - ap) : 0.0; }
    if (uTrou > 0.0) { float n = 0.55 * bruit(p * 1.1 + uGraine) + 0.3 * bruit(p * 2.7 - uGraine) + uTrouR * 0.45 * (1.0 - rq / 5.2) + (1.0 - uTrouR) * 0.45 * (rq / 5.2);
      h *= smoothstep(0.0, 0.16, n - uTrou * 1.4 + 0.12); }
    h *= uHaut * max(0.34, 1.0 + 1.3 * onde);   // un doigt creuse la gelée mais ne la perce jamais
    gl_FragColor = vec4(c, max(0.0, h));
  }`;

const SURFACE_V = /* glsl */`
  uniform sampler2D tR; uniform float uY, uBas, uVers; varying vec2 vR; varying vec3 vP; varying float vH;
  void main(){ vR = vec2(uv.x, 1.0 - uv.y); float h = textureLod(tR, vR, uVers < 12.0 ? 2.2 : uVers < 40.0 ? 1.5 : 0.7).a; vH = h;   // hauteur un peu lissée : bords nets, sans dents de scie
    vec3 p = vec3(position.x, (uBas > 0.5 ? -0.8 * h : h) + uY, position.z);   // uBas : dessous de la boule quand elle est en l'air
     vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const SURFACE_F = /* glsl */`
  uniform sampler2D tR; uniform float uTexel, uY, uBas, uEclat, uBalai, uTemps, uPhoto, uVers, uQual;
  uniform float uPail, uNacre, uMetal, uBulles, uGalaxie, uNeon, uGivre;
  varying vec2 vR; varying vec3 vP; varying float vH;
  ${LUMIERE} ${BRUIT}
  const float D = ${D.toFixed(1)};
  float H(vec2 u){ return texture2D(tR, u).a; }
  void main(){
    vec4 R = texture2D(tR, vR); float h = R.a, bordA = clamp((h - 0.02) / max(1e-4, fwidth(h)) + 0.5, 0.0, 1.0); if (bordA < 0.05) discard;
    float e = uTexel, k = 1.0 / (2.0 * e * D);
    vec3 n = normalize(vec3((H(vR - vec2(e, 0)) - H(vR + vec2(e, 0))) * k, 1.0, (H(vR - vec2(0, e)) - H(vR + vec2(0, e))) * k));
    if (uBas > 0.5) n = normalize(vec3(n.x, -0.35, n.z));
    vec3 V = normalize(cameraPosition - vP); float nv = clamp(dot(n, V), 0.0, 1.0);
    vec3 a = R.rgb; vec2 p = vP.xz;
    // --- matières
    if (uGalaxie > 0.0) { float neb = bruit(p * 0.9 + 3.0) * 0.6 + bruit(p * 2.1) * 0.4; vec3 g = mix(vec3(0.05, 0.02, 0.16), mix(vec3(0.55, 0.05, 0.6), vec3(0.03, 0.3, 0.75), bruit(p * 0.6 + 9.0)), neb);
      a = mix(a, g * 0.7 + a * a * 0.55, uGalaxie * mix(0.85, 0.14, uPhoto)); }
    if (uNacre > 0.0) { vec3 ir = 0.5 + 0.5 * cos(6.2832 * (nv * 1.1 + p.x * 0.06 + p.y * 0.04 + vec3(0.0, 0.33, 0.67))); a = mix(a, a * 0.72 + ir * 0.42, uNacre * mix(0.75, 0.32, uPhoto)); }
    if (uGivre > 0.0) { float cr = bruit(p * 9.0) * bruit(p * 21.0); a = mix(a, vec3(0.86, 0.95, 1.0), uGivre * (0.18 + 0.55 * smoothstep(0.3, 0.7, cr)) * mix(1.0, 0.45, uPhoto)); }
    // --- lumière dans la matière
    float nl = dot(n, L), dif = clamp((nl + 0.45) / 1.45, 0.0, 1.0);
    float om = 1.0;                                               // ombre portée du slime sur lui-même
    if (uQual > 0.5) { vec2 pas = -vec2(L.x, L.z) / L.y / D; float occ = 0.0; for (int i = 1; i <= 7; i++) { float t = float(i) * 0.11; occ = max(occ, (H(vR - pas * t) - h - t) / (0.12 + t * 0.5)); } om = 1.0 - 0.55 * clamp(occ, 0.0, 1.0); }
    float creux = textureLod(tR, vR, 4.0).a - h, ao = clamp(1.0 - creux * 1.5, 0.35, 1.0);
    vec3 vif = pow(max(a, 0.0), vec3(0.72)) * 1.08;                 // la lumière qui traverse la gelée est plus claire et plus saturée
    float mince = exp(-h * 2.6), trans = pow(clamp(dot(V, -reflect(-L, n)) * 0.5 + 0.5, 0.0, 1.0), 2.0);
    vec3 c = a * (0.26 + 0.86 * dif * om) * ao;
    c = mix(c, vif * (0.55 + 0.5 * dif), 0.34 * mince + 0.16 * (1.0 - nv));
    c += vif * trans * 0.10;
    // bulles d'air prises dans la gelée (décalées selon la profondeur)
    if (uBulles > 0.0) for (int i = 0; i < 2; i++) { float ec = i == 0 ? 1.5 : 3.1; vec2 q = (p - V.xz / V.y * (0.25 + 0.15 * float(i))) * ec + vec2(0.0, uTemps * 0.05); vec2 id = floor(q), o = h22(id + float(i) * 31.0) * 0.6 + 0.2; float r = 0.10 + 0.16 * h21(id + 5.0), dd = length(fract(q) - o) / r;
      if (dd < 1.0 && h21(id + 17.0) > 0.35) { float bord = smoothstep(0.6, 1.0, dd); c = mix(c, vif * 1.25, 0.35 * uBulles * bord); vec2 z = (fract(q) - o) / r - vec2(-0.35, -0.35); c += uBulles * 0.8 * smoothstep(0.28, 0.0, length(z)); } }
    // --- vernis
    vec3 r = reflect(-V, n); float F = fresnel(nv, 0.045);
    vec3 env = studio(r, uGivre * 0.5);
    vec3 metal = a * (0.25 + env * 0.55) + a * a * 0.35; c = mix(c, metal, uMetal * mix(0.9, 0.5, uPhoto));
    c += env * F * uEclat * (1.0 - uMetal * 0.6);
    // paillettes : facettes au hasard qui s'allument quand la surface bouge
    float pl = uPail + uGalaxie * 0.75; if (pl > 0.0) for (int i = 0; i < 2; i++) { float ec = i == 0 ? 13.0 : 24.0; vec2 q = (p - V.xz / V.y * 0.08 * float(i)) * ec, id = floor(q); vec2 o = h22(id + float(i) * 13.0);
      float rr = length(fract(q) - 0.25 - o * 0.5); vec3 fn = normalize(n + vec3(o.x - 0.5, 0.0, o.y - 0.5) * 1.5); float s = pow(max(0.0, dot(reflect(-V, fn), normalize(vec3(-0.4, 0.8, -0.35 + 0.25 * sin(uTemps * 1.6 + o.x * 40.0))))), 26.0);
      vec3 teinte = mix(vec3(1.0, 0.97, 0.88), 0.55 + 0.45 * cos(6.2832 * (o.x + vec3(0.0, 0.33, 0.67))), 0.55); c += teinte * s * smoothstep(0.3, 0.12, rr) * step(0.45, h21(id + 3.7)) * pl * 2.4 * mix(1.0, 0.6, uPhoto); }
    if (uNeon > 0.0) { c = mix(c, c * 0.55 + vif * vif * 1.25, uNeon * 0.8); c += vif * pow(1.0 - nv, 2.0) * 1.6 * uNeon; }
    // reflet de révélation qui balaie la plaque
    float b = (p.x + p.y * 0.55) - uBalai; c += vec3(1.0, 0.97, 0.9) * 0.75 * exp(-b * b * 3.5);
    gl_FragColor = vec4(srgb(c), bordA);
  }`;

const OMBRE_F = /* glsl */`
  varying vec2 vUv; uniform sampler2D tR; uniform float uY, uForce, uLueur;
  const float D = ${D.toFixed(1)};
  ${LUMIERE}
  void main(){
    vec2 u = vUv; vec2 pas = -vec2(L.x, L.z) / L.y / D; float s = 0.0;
    for (int i = 0; i < 9; i++) { float t = 0.06 + float(i) * 0.15; s = max(s, clamp((textureLod(tR, u - pas * (t + uY), 1.0 + float(i) * 0.35 + uY * 0.6).a + 0.02 - t * 0.9) * 3.0, 0.0, 1.0) * (1.0 - float(i) * 0.06)); }
    float ao = clamp(textureLod(tR, u, 5.0).a * 1.5, 0.0, 1.0) / (1.0 + uY), a = clamp(max(s * 0.72 / (1.0 + uY * 0.25), ao * 0.55), 0.0, 1.0) * uForce;
    vec4 b = textureLod(tR, u - pas * (0.5 + uY), 5.0); vec3 lueur = pow(max(b.rgb, 0.0), vec3(0.8)) * clamp(b.a * 1.6, 0.0, 1.0) * uLueur / (1.0 + uY * 0.6);   // lumière teintée qui a traversé le slime
    float bord = smoothstep(0.5, 0.42, max(abs(u.x - 0.5), abs(u.y - 0.5))); a *= bord; lueur *= bord;
    gl_FragColor = vec4(lueur * a * 0.55, a * 0.8);
  }`;

export const MATIERES = {
  bonbon: {}, paillettes: { uPail: 1 }, nacre: { uNacre: 1 }, metal: { uMetal: 1 }, bulles: { uBulles: 1 },
  galaxie: { uGalaxie: 1 }, neon: { uNeon: 1, uPail: 0.25 }, givre: { uGivre: 1, uPail: 0.5 },
};
const CLES_MAT = ['uPail', 'uNacre', 'uMetal', 'uBulles', 'uGalaxie', 'uNeon', 'uGivre'];
const NIVEAUX = [{ relief: 512, grille: 160, ondes: 128 }, { relief: 768, grille: 224, ondes: 192 }, { relief: 1024, grille: 288, ondes: 256 }];

export class Gelee {
  constructor(r, scene) {
    this.r = r; this.chocs = []; this.iO = 0; this.reste = 0; this.actif = false;
    const noir = this.noir = new THREE.DataTexture(new Uint8Array([200, 90, 150, 255]), 1, 1); noir.needsUpdate = true;
    const v = (x) => ({ value: x });
    this.lum = { uCiel: v(new THREE.Color(0.55, 0.5, 0.6)), uSol: v(new THREE.Color(0.35, 0.2, 0.3)), uCle: v(new THREE.Color(1, 0.97, 0.94)), uNuit: v(0) };
    this.uO = { tO: v(null), uPas: v(0), uDt: v(1), uChoc: v(Array.from({ length: NP }, () => new THREE.Vector4())) };
    // relief : tout ce que la mise en scène anime est ici (g.uFus.value = …)
    this.g = { tPhoto: v(noir), tAvant: v(noir), tApres: v(noir), tO: v(null), uDe: v(1), uVers: v(1), uT: v(0), uEtal: v(0.5), uDuree: v(0.5), uMode: v(0), uGraine: v(1), uTemps: v(0),
      uFus: v(0), uPhoto: v(0), uMarbre: v(1), uVrille: v(4), uFlou: v(3), uRond: v(0), uLarge: v(1), uHaut: v(1), uTourne: v(0), uTrou: v(0), uTrouR: v(1), uPop: v(0), uPopG: v(8), uCoule: v(0), uEcart: v(0.07) };
    this.u = { tR: v(null), uTexel: v(0), uY: v(0), uBas: v(0), uEclat: v(1), uBalai: v(-99), uTemps: this.g.uTemps, uPhoto: this.g.uPhoto, uVers: this.g.uVers, uQual: v(1), ...this.lum };
    for (const c of CLES_MAT) this.u[c] = v(0);
    this.uB = { tR: this.u.tR, uY: this.u.uY, uForce: v(0.75), uLueur: v(1), ...this.lum };
    this.camP = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sceneP = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sceneP.add(this.quad);
    const passe = (f, u) => new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.mO = passe(ONDES_F, this.uO); this.mR = passe(RELIEF_F, this.g);
    this.mS = new THREE.ShaderMaterial({ vertexShader: SURFACE_V, fragmentShader: SURFACE_F, uniforms: this.u, toneMapped: false, side: THREE.DoubleSide, alphaToCoverage: true });
    const om = new THREE.PlaneGeometry(D, D); om.rotateX(-Math.PI / 2);
    this.ombre = new THREE.Mesh(om, new THREE.ShaderMaterial({ uniforms: this.uB, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: OMBRE_F }));
    this.ombre.position.y = 0.012; this.ombre.renderOrder = 1; scene.add(this.ombre);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mS); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
    this.dessous = new THREE.Mesh(this.mesh.geometry, this.mS.clone()); this.dessous.material.uniforms = { ...this.u, uBas: v(1) };
    this.dessous.frustumCulled = false; this.dessous.renderOrder = 2; scene.add(this.dessous);
    this.niveau(2); this.montrer(false);
  }
  niveau(n) {
    const N = NIVEAUX[n]; this.cfg = N;
    for (const t of [this.rR, ...(this.rO || [])]) if (t) t.dispose();
    this.rR = new THREE.WebGLRenderTarget(N.relief, N.relief, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    this.rO = [0, 1].map(() => new THREE.WebGLRenderTarget(N.ondes, N.ondes, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }));
    this.vierge = true; this.uO.uPas.value = 1 / N.ondes; this.u.tR.value = this.rR.texture; this.u.uTexel.value = 1 / N.relief; this.u.uQual.value = n;
    const g = new THREE.PlaneGeometry(D, D, N.grille, N.grille); g.rotateX(-Math.PI / 2); this.mesh.geometry.dispose(); this.mesh.geometry = this.dessous.geometry = g;
  }
  montrer(oui) { this.actif = oui; this.mesh.visible = this.ombre.visible = oui; if (!oui) this.dessous.visible = false; }
  matiere(nom) { const m = MATIERES[nom] || {}; for (const c of CLES_MAT) this.u[c].value = m[c] || 0; }
  // photo du tour : image nette (avec niveaux de flou) et moyenne exacte de chaque case à chaque étape
  photo(canvas, grilles) {
    if (this.tex) this.tex.forEach((t) => t.dispose());
    const ph = new THREE.CanvasTexture(canvas); ph.colorSpace = THREE.SRGBColorSpace; ph.generateMipmaps = true; ph.minFilter = THREE.LinearMipmapLinearFilter; ph.flipY = false; ph.anisotropy = 4;
    this.g.uFlou.value = Math.max(0, Math.log2(canvas.width / 14));   // marbrures : assez floues pour ne montrer que des couleurs, jamais un visage tordu
    this.niv = grilles.map(({ g, data }) => { const t = new THREE.DataTexture(data, g, g, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; });
    this.tex = [ph, ...this.niv]; this.g.tPhoto.value = ph; this.grilles = grilles.map((x) => x.g);
    this.g.tAvant.value = this.g.tApres.value = this.niv[0]; this.g.uDe.value = this.g.uVers.value = 1; this.g.uT.value = 0;
  }
  // un choc : doigt (force < 0 : creuse), goutte, atterrissage ; r = rayon
  choc(x, z, r, force) { if (this.chocs.length < 40) this.chocs.push([x, z, r, force]); }
  passe(mat, cible) { this.quad.material = mat; this.r.setRenderTarget(cible); this.r.render(this.sceneP, this.camP); }
  calculer(t, dt) {
    if (!this.actif) return;
    this.dessous.visible = this.u.uY.value > 0.02;
    this.g.uTemps.value = (t / 1000) % 1000;
    const ac = this.r.autoClear; this.r.autoClear = false;
    if (this.vierge) { const c = this.r.getClearColor(new THREE.Color()), al = this.r.getClearAlpha(); this.r.setClearColor(0, 0); for (const o of this.rO) { this.r.setRenderTarget(o); this.r.clear(); } this.r.setClearColor(c, al); this.vierge = false; }
    // la simulation avance par pas fixes (60 par seconde, ×2), quelle que soit la cadence d'image
    this.reste = Math.min(6, this.reste + dt * 120); let n = Math.floor(this.reste); this.reste -= n; if (!n && this.chocs.length) n = 1;
    for (let i = 0; i < n; i++) {
      const l = this.uO.uChoc.value; for (let k = 0; k < NP; k++) { const c = this.chocs.shift(); c ? l[k].set(c[0], c[1], c[2], c[3]) : l[k].set(0, 0, 0, 0); }
      this.uO.tO.value = this.rO[this.iO].texture; this.iO = 1 - this.iO; this.passe(this.mO, this.rO[this.iO]);
    }
    this.g.tO.value = this.rO[this.iO].texture; if (!this.sansRelief) this.passe(this.mR, this.rR);
    this.r.setRenderTarget(null); this.r.autoClear = ac;
  }
  calme() { this.vierge = true; this.chocs.length = 0; }
}
