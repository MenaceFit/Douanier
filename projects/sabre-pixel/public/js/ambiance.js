// Ce qui vit dans l'air : pétales (sakura), flocons (glace), braises (braise), éclats de néon, poussière d'or (dojo) ; et les brumes
// (poussière d'impact, souffle coloré du sabre). Tout est calculé dans la carte graphique ou en quelques billes par image.
import * as THREE from 'three';
const N = 230, NB = 70;
//            chute  dérive taille lumière forme(0 rond doux,1 pétale,2 trait) teintes
const TYPES = [[0.25, 0.5, 0.07, 2.2, 0, '#ffb84a', '#ffe2a0'], [-1.1, 1.3, 0.27, 0, 1, '#ff9cc8', '#ffe0ec'], [1.6, 0.15, 0.09, 2.4, 2, '#ff2a55', '#22dcff'], [1.9, 1.1, 0.085, 3.2, 0, '#ff5a10', '#ffb02a'], [-0.9, 0.7, 0.13, 0, 0, '#ffffff', '#d8f0ff']];
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

export class Ambiance {
  constructor(scene) {
    const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
    const g = quad(), a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('al', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
    this.u = { uT: { value: 0 }, uV: { value: new THREE.Vector4() }, uForme: { value: 0 }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, uCache: { value: 0 }, uK: { value: 1 }, uSouffle: { value: 0 } };
    this.air = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, uniforms: this.u,
      vertexShader: `attribute vec4 al; uniform float uT, uForme, uCache, uSouffle; uniform vec4 uV; varying vec2 u; varying vec4 a; varying float f; void main(){ u = position.xy; a = al;
        float v = uV.x * (0.6 + 0.8 * al.w), y = mod(al.y * 10.0 + uT * v, 10.0), t = uT * (0.5 + al.z) + al.x * 40.0;
        vec3 p = vec3((al.x - 0.5) * 15.0 + sin(t) * uV.y, y - 0.5, (al.z - 0.5) * 24.0 + cos(t * 0.8) * uV.y); p.xz *= 1.0 + uSouffle * 0.5;
        f = smoothstep(0.0, 0.8, y) * smoothstep(10.0, 8.5, y); vec4 m = viewMatrix * vec4(p, 1.0), c0 = projectionMatrix * m; vec2 n = c0.xy / c0.w;
        float dedans = smoothstep(1.0, 0.86, abs(n.x)) * smoothstep(0.55, 0.42, abs(n.y + 0.02)); f *= mix(1.0, mix(0.4, 0.0, uCache), dedans);   // rien ne passe devant une photo révélée
        float s = uV.z * (0.55 + 0.9 * al.w), r = t * 1.7; vec2 q = position.xy;
        if (uForme > 1.5) q *= vec2(0.22, 2.6); else if (uForme > 0.5) { q = mat2(cos(r), sin(r), -sin(r), cos(r)) * (q * vec2(1.0, 0.35 + 0.65 * abs(sin(t * 2.3)))); }
        m.xy += q * s; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 u; varying vec4 a; varying float f; uniform vec4 uV; uniform float uForme, uK, uT; uniform vec3 c1, c2; void main(){ float r = length(u), k; vec3 c = mix(c1, c2, a.z);
        if (uForme > 0.5 && uForme < 1.5) { vec2 p = u; p.x *= 1.35 + 0.35 * p.y; float d = length(p) + 0.18 * smoothstep(0.25, 0.0, abs(u.x)) * smoothstep(0.55, 1.0, u.y); k = smoothstep(0.92, 0.80, d); c *= 0.78 + 0.3 * smoothstep(-1.0, 0.8, u.y); }
        else k = uV.w > 0.0 ? exp(-r * r * 5.0) : smoothstep(1.0, 0.25, r) * 0.9;
        k *= f; if (k < 0.01) discard; if (uV.w > 0.0) gl_FragColor = vec4(c * uV.w * k * (0.6 + 0.4 * sin(uT * 5.0 + a.x * 50.0)), 0.0); else gl_FragColor = vec4(c * uK * k, k);${FIN} }` }));
    this.air.frustumCulled = false; this.air.renderOrder = 9; scene.add(this.air);
    const b = this.bg = quad(); for (const [n, k] of [['iP', 4], ['iC', 4], ['iA', 2]]) b.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(NB * k), k).setUsage(THREE.DynamicDrawUsage)); b.instanceCount = 0;
    this.brume = new THREE.Mesh(b, new THREE.ShaderMaterial({ ...PREMUL,
      vertexShader: 'attribute vec4 iP, iC; attribute vec2 iA; varying vec2 u; varying vec4 c; varying vec2 a; void main(){ u = position.xy; c = iC; a = iA; vec4 m = viewMatrix * vec4(iP.xyz, 1.0); m.xy += position.xy * iP.w; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 u; varying vec4 c; varying vec2 a; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float b(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ float r = length(u); vec2 p = u * 1.7 + a.x; float n = b(p) * 0.6 + b(p * 2.3 + a.y) * 0.4, k = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * abs(c.a); if (k < 0.004) discard; gl_FragColor = vec4(c.rgb * k, c.a < 0.0 ? 0.0 : k);${FIN} }` }));
    this.brume.frustumCulled = false; this.brume.renderOrder = 5; scene.add(this.brume); this.l = []; this.cache = 0; this.eclat = 1;
  }
  // eclat = force des lumières additives : réduite sur les décors clairs et sans post-traitement (sinon l'écran devient blanc)
  theme(i) { const [ch, de, ta, lu, fo, a, b] = TYPES[i]; this.u.uV.value.set(ch, de, ta, lu); this.u.uForme.value = fo; this.u.c1.value.set(a); this.u.c2.value.set(b); }
  // une bouffée : c = [r, v, b] ; lumiere = vrai → additif (énergie), sinon poussière
  bouffee(x, y, z, vx, vy, vz, c, { t = 0.8, grossit = 2, d = 0.7, o = 0.35, lumiere = false } = {}) { if (this.l.length < NB) this.l.push({ x, y, z, vx, vy, vz, c, t, g: grossit, d, o: lumiere ? o * this.eclat : o, s: lumiere ? -1 : 1, v: 0, r: Math.random() * 20 }); }
  maj(dt, temps, sombre) {
    this.u.uT.value = temps; this.u.uK.value = sombre; this.u.uCache.value += (this.cache - this.u.uCache.value) * Math.min(1, dt * 8); this.u.uSouffle.value *= Math.exp(-dt * 2.2);
    const P = this.bg.attributes.iP.array, C = this.bg.attributes.iC.array, A = this.bg.attributes.iA.array; let n = 0;
    this.l = this.l.filter((b) => { b.v += dt; const k = b.v / b.d; if (k >= 1) return false; const f = Math.exp(-dt * 2.4); b.vx *= f; b.vz *= f; b.vy *= f; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const o = b.o * Math.min(1, k * 8) * (1 - k) ** 1.5; P.set([b.x, b.y, b.z, b.t * (1 + b.g * k)], n * 4); C.set([b.c[0], b.c[1], b.c[2], o * b.s], n * 4); A.set([b.r + k * 0.6, b.r], n * 2); n++; return true; });
    this.bg.instanceCount = n; this.brume.visible = n > 0; if (n) for (const k of ['iP', 'iC', 'iA']) this.bg.attributes[k].needsUpdate = true;
  }
}
