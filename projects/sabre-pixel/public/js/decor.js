// Décor en relief : l'image Blender (rendue du même point de vue, un quart plus large que l'écran) est plaquée sur une grille qui
// suit la vraie profondeur de la scène. La caméra peut donc tourner et s'approcher, et les objets du décor glissent les uns devant les autres.
// L'eau ondule, la lave respire, les lampes rayonnent (elles dépassent 1 : post.js les fait briller).
import * as THREE from 'three';
const MARGE = 1.25, GX = 181, GY = 321;   // mêmes valeurs que blender/construire_decors.py
const LUM = [1.1, 0, 2.0, 2.3, 0], EAU = [0, 1, 0, 0, 0.5], LAVE = [0, 0, 0, 1, 0];

export class Decor {
  constructor(scene, cam) {
    this.cam0 = cam.matrixWorld.clone(); this.geos = []; this.tex = [];
    this.u = { t: { value: null }, uK: { value: 1 }, uLum: { value: 0 }, uEau: { value: 0 }, uLave: { value: 0 }, uTemps: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.u, depthWrite: true,
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float uK, uLum, uEau, uLave, uTemps;
        void main(){ vec3 c = texture2D(t, u).rgb; float eau = 0.0;
          if (uEau > 0.0) { eau = uEau * smoothstep(0.02, 0.2, min(c.g, c.b) - c.r) ; vec2 d = vec2(sin(u.y * 95.0 + uTemps * 1.7 + sin(u.x * 40.0)), cos(u.x * 80.0 - uTemps * 1.3 + sin(u.y * 55.0))) * 0.0022 * eau; c = texture2D(t, u + d).rgb; }
          float m = max(c.r, max(c.g, c.b)), s = (m - min(c.r, min(c.g, c.b))) / (m + 0.001), g = smoothstep(0.45, 0.95, m) * smoothstep(0.45, 0.85, s);
          float b = uLave > 0.0 ? 0.75 + 0.45 * sin(uTemps * 1.6 + u.x * 9.0 + sin(u.y * 13.0 + uTemps * 0.7) * 2.0) : 1.0 + 0.05 * sin(uTemps * 2.1 + u.x * 30.0);
          gl_FragColor = vec4(c * (1.0 + g * uLum * b) * uK, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; this.mesh.visible = false; this.mesh.onAfterRender = (r) => r.clearDepth(); scene.add(this.mesh);
  }
  async charger(i) {
    const im = new Promise((ok) => new THREE.TextureLoader().load(`/assets/fonds/decor_${i}.jpg`, (x) => { x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; ok(x); }, undefined, () => ok(null)));
    const re = fetch(`/assets/fonds/relief_${i}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b && b.byteLength === GX * GY * 2 ? new Uint16Array(b) : null)).catch(() => null);
    const [tex, rel] = await Promise.all([im, re]); this.tex[i] = tex; this.geos[i] = this.grille(rel); if (this.i === i) this.choisir(i);
  }
  grille(rel) {
    const p = new Float32Array(GX * GY * 3), uv = new Float32Array(GX * GY * 2), ix = new Uint32Array((GX - 1) * (GY - 1) * 6), v = new THREE.Vector3(), ty = Math.tan(17 * Math.PI / 180) * MARGE, tx = ty * 9 / 16; let k = 0;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const o = j * GX + i, a = i / (GX - 1), b = j / (GY - 1), d = rel ? rel[o] / 1000 : 27; v.set((a * 2 - 1) * tx * d, (1 - b * 2) * ty * d, -d).applyMatrix4(this.cam0); p.set([v.x, v.y, v.z], o * 3); uv.set([a, 1 - b], o * 2); if (i && j) { ix.set([o - GX - 1, o - 1, o, o - GX - 1, o, o - GX], k); k += 6; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  }
  choisir(i) { this.i = i; this.u.uLum.value = LUM[i]; this.u.uEau.value = EAU[i]; this.u.uLave.value = LAVE[i]; const ok = this.tex[i] && this.geos[i]; this.mesh.visible = !!ok; if (ok) { this.u.t.value = this.tex[i]; this.mesh.geometry = this.geos[i]; } }
}
