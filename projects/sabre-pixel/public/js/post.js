// Finition de l'image, dans la carte graphique : la scène est dessinée en lumière réelle (HDR), puis
//  - lueur : tout ce qui dépasse 1 (lame, coupes, étincelles, néons, lave) rayonne autour de lui ;
//  - onde de choc, flou de vitesse, légère séparation des couleurs sur les impacts ;
//  - bascule : l'image du tour précédent est tranchée en diagonale et ses deux moitiés glissent hors de l'écran.
// Taille, lissage et lueur : voir profils.js. Sans lueur (éco), une seule passe reste : couleurs, vignette et transition tranchée.
import * as THREE from 'three';
import { PROFILS } from './profils.js';

const L = 1080, HT = 1920;
const PLEIN = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Post {
  constructor(r) {
    this.r = r; this.s = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.s.add(this.quad);
    const M = (frag, uniforms, plus = {}) => new THREE.ShaderMaterial({ vertexShader: PLEIN, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...plus });
    this.mSeuil = M(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0); float w = 0.0;
      for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0); vec3 s = min(texture2D(t, u + d * px).rgb, vec3(24.0)); float m = max(s.r, max(s.g, s.b)), k = max(0.0, m - 1.0); k = k * k / (k + 0.35) / max(m, 0.001); float p = 1.0 / (1.0 + m * 0.25); c += s * k * p; w += p; }
      gl_FragColor = vec4(c / w, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2(1 / L, 1 / HT) } });
    this.mBas = M(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, u).rgb * 4.0; c += texture2D(t, u + px * vec2(-1., -1.)).rgb + texture2D(t, u + px * vec2(1., -1.)).rgb + texture2D(t, u + px * vec2(-1., 1.)).rgb + texture2D(t, u + px * vec2(1., 1.)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mHaut = M(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = vec3(0.0);
      c += texture2D(t, u + px * vec2(-2., 0.)).rgb + texture2D(t, u + px * vec2(2., 0.)).rgb + texture2D(t, u + px * vec2(0., -2.)).rgb + texture2D(t, u + px * vec2(0., 2.)).rgb;
      c += 2.0 * (texture2D(t, u + px * vec2(-1., 1.)).rgb + texture2D(t, u + px * vec2(1., 1.)).rgb + texture2D(t, u + px * vec2(-1., -1.)).rgb + texture2D(t, u + px * vec2(1., -1.)).rgb); gl_FragColor = vec4(c / 12.0 * k, 1.0); }`,
    { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.u = { t: { value: null }, tL: { value: null }, tF: { value: null }, kL: { value: 0.9 }, uOnde: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, uFlou: { value: 0 }, uAberr: { value: 0 }, uCoupe: { value: -1 }, uDroite: { value: new THREE.Vector3(1, 0, 0) }, uLame: { value: new THREE.Color('#a9dcff') }, uTemps: { value: 0 }, uVig: { value: 0.3 } };
    this.mFin = M(`varying vec2 u; uniform sampler2D t, tL, tF; uniform float kL, uFlou, uAberr, uCoupe, uTemps, uVig; uniform vec4 uOnde; uniform vec3 uDroite, uLame;
      vec3 neutre(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24, n = 1.0 - d * d / (p + d - 0.76); c *= n / p; float g = 1.0 - 1.0 / (0.15 * (p - n) + 1.0); return mix(c, vec3(n), g); }
      vec3 srgb(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec2 v = u, asp = vec2(${(L / HT).toFixed(4)}, 1.0), d = (u - uOnde.xy) * asp; float r = length(d);
        if (uOnde.w > 0.0) { float a = (r - uOnde.z) / 0.055; v -= normalize(d + 1e-5) / asp * exp(-a * a) * a * uOnde.w * 0.045; }
        vec2 c0 = v - 0.5; vec3 c;
        float ab = uAberr * dot(c0, c0) * 0.05;
        if (uFlou > 0.002) { c = vec3(0.0); for (int i = 0; i < 8; i++) { float k = 1.0 - uFlou * 0.10 * (float(i) / 7.0); vec2 w = 0.5 + c0 * k; c += vec3(texture2D(t, w + c0 * ab).r, texture2D(t, w).g, texture2D(t, w - c0 * ab).b); } c /= 8.0; }
        else c = vec3(texture2D(t, v + c0 * ab).r, texture2D(t, v).g, texture2D(t, v - c0 * ab).b);
        c += texture2D(tL, v).rgb * kL;
        c = neutre(c); vec2 q = (u - 0.5) * vec2(0.9, 1.0); c *= 1.0 - uVig * smoothstep(0.16, 0.62, dot(q, q) * 1.9);
        vec3 s = srgb(c);
        if (uCoupe >= 0.0) {   // l'image d'avant, tranchée : deux moitiés qui s'écartent, bord incandescent
          vec2 n = uDroite.xy, tg = vec2(-n.y, n.x); float e = uCoupe * uCoupe * (3.0 - 2.0 * uCoupe), ouv = e * 1.15, gl = e * 0.35; vec2 p = (u - 0.5) * asp;
          for (int i = 0; i < 2; i++) { float sg = i == 0 ? 1.0 : -1.0; vec2 po = p - sg * (n * ouv + tg * gl); float cote = (dot(po, n) - uDroite.z) * sg; vec2 w = po / asp + 0.5;
            if (cote > 0.0) { s = texture2D(tF, w).rgb * (0.86 - 0.3 * e); s = mix(s, vec3(1.0), 0.85 * exp(-cote * 160.0)) + srgb(uLame) * 0.9 * exp(-cote * 26.0) * (1.0 - e * 0.5); }
            else s *= 1.0 - 0.45 * exp(cote * 14.0) * (1.0 - e); }
        }
        s += (fract(sin(dot(gl_FragCoord.xy + uTemps, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;   // évite les bandes dans les dégradés
        gl_FragColor = vec4(s, 1.0); }`, this.u);
    // Mochi : petite image à part (la seule à avoir besoin d'un lissage), recollée dans son cadre
    this.mCopie = M(`varying vec2 u; uniform sampler2D t; vec3 neutre(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24, n = 1.0 - d * d / (p + d - 0.76); c *= n / p; float g = 1.0 - 1.0 / (0.15 * (p - n) + 1.0); return mix(c, vec3(n), g); }
      void main(){ vec3 c = clamp(neutre(texture2D(t, u).rgb * 1.12), 0.0, 1.0); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0); }`, { t: { value: null } });
    this.noir = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.noir.needsUpdate = true;
    this.onde = null; this.bascule = null; this.regler(PROFILS[0]);
  }
  cible(l, h, plus = {}) { return new THREE.WebGLRenderTarget(l, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...plus }); }
  regler(p) {   // change de profil : les images intermédiaires sont recréées
    for (const x of [this.base, this.fige, ...(this.mips || [])]) if (x) x.dispose(); this.mips = []; this.bascule = null; this.u.uCoupe.value = -1;
    const l0 = this.l = Math.round(L * p.e), h0 = this.h = Math.round(HT * p.e); this.r.setSize(l0, h0, false);   // l'image finale est agrandie à 1080 × 1920 par la page (CSS)
    this.base = this.cible(l0, h0, { depthBuffer: true, samples: p.msaa }); this.fige = this.cible(l0, h0, { type: THREE.UnsignedByteType });
    for (let i = 0, l = Math.round(l0 / p.div), h = Math.round(h0 / p.div); i < p.lueur; i++, l = Math.ceil(l / 2), h = Math.ceil(h / 2)) this.mips.push(this.cible(l, h));
    this.mSeuil.uniforms.px.value.set(p.div / 2 / l0, p.div / 2 / h0); this.u.kL.value = p.lueur ? 0.9 : 0; this.u.tL.value = this.noir;
  }
  coller(tex, x, y, l, h) { const k = this.l / L, r = this.r; this.mCopie.uniforms.t.value = tex; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.setViewport(x * k, y * k, l * k, h * k); this.quad.material = this.mCopie; r.render(this.s, this.cam); r.setViewport(0, 0, this.l, this.h); r.autoClear = ac; }
  passe(m, dest) { this.quad.material = m; this.r.setRenderTarget(dest); this.r.render(this.s, this.cam); }
  // onde de choc : centre en fraction de l'écran
  choc(x, y, force = 1, ms = 620) { this.onde = { x, y, force, ms, t: 0 }; }
  scene(s, cam) { this.r.setRenderTarget(this.base); this.r.render(s, cam); }
  finir(dest = null) {
    const r = this.r, M = this.mips, ac = r.autoClear; r.autoClear = false;
    if (M.length) { this.mSeuil.uniforms.t.value = this.base.texture; this.passe(this.mSeuil, M[0]); }
    for (let i = 1; i < M.length; i++) { this.mBas.uniforms.t.value = M[i - 1].texture; this.mBas.uniforms.px.value.set(1 / M[i - 1].width, 1 / M[i - 1].height); this.passe(this.mBas, M[i]); }
    for (let i = M.length - 1; i > 0; i--) { this.mHaut.uniforms.t.value = M[i].texture; this.mHaut.uniforms.px.value.set(0.75 / M[i].width, 0.75 / M[i].height); this.mHaut.uniforms.k.value = 0.85; this.passe(this.mHaut, M[i - 1]); }
    this.u.t.value = this.base.texture; if (M.length) this.u.tL.value = M[0].texture; this.u.tF.value = dest === this.fige ? null : this.fige.texture; this.passe(this.mFin, dest); r.autoClear = ac; r.setRenderTarget(null);
  }
  // photographie l'image actuelle puis la tranche : à appeler juste avant de changer de tour
  trancher(ms = 520, angle = -0.42) { if (this.avantTrancher) this.avantTrancher(); const c = this.u.uCoupe.value; this.u.uCoupe.value = -1; this.finir(this.fige); this.u.uCoupe.value = c; this.u.uDroite.value.set(Math.sin(angle), Math.cos(angle), 0.02); this.bascule = { t: 0, ms }; this.u.uCoupe.value = 0; return true; }
  maj(dt, t) {
    this.u.uTemps.value = (t / 16) % 97; const o = this.onde;
    if (o) { o.t += dt * 1000; const k = o.t / o.ms; if (k >= 1) { this.onde = null; this.u.uOnde.value.w = 0; } else this.u.uOnde.value.set(o.x, o.y, k ** 0.75 * 0.85, o.force * (1 - k) ** 1.3); }
    const b = this.bascule; if (b) { b.t += dt * 1000; const k = b.t / b.ms; if (k >= 1) { this.bascule = null; this.u.uCoupe.value = -1; } else this.u.uCoupe.value = Math.max(0, (k - 0.1) / 0.9); }
    for (const [n, v] of [['uFlou', 5], ['uAberr', 4]]) this.u[n].value = Math.max(0, this.u[n].value - this.u[n].value * v * dt - 0.02 * dt);
  }
}
