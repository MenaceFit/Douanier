// Test 6 — Navigateur (Playwright + Chromium) : la vraie page sur le vrai serveur en démo.
// La page se charge sans erreur, la 3D n'est pas noire, un cycle ADMIS et un cycle REFOULÉ vont jusqu'au bout,
// les éléments sont à leur place (± 8 px, en pixels 1080 × 1920), et sans WebGL le décor fixe prend le relais.
// Sauté si Playwright ou Chromium manquent (le live n'en a pas besoin).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { creerServeur } = require('../server');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch {}
const PASSE = !chromium && 'Playwright absent (outil de développement, inutile pour le live)';

// la maquette (PROMPT.md, section 6) : boîtes [x, y, l, h] en pixels de la scène 1080 × 1920
const MAQUETTE = {
  ruban: [150, 226, 780, 56], carte: [137, 317, 812, 321], 'carte-tete': [137, 317, 812, 62], avatar: [167, 405, 150, 150],
  likes: [176, 664, 448, 36], 'file-reste': [638, 712, 238, 34], chef: [624, 771, 252, 77], meilleur: [109, 736, 284, 175],
  villageois: [169, 1347, 343, 63], refoules: [596, 1347, 315, 63], cta: [197, 1420, 686, 66], abo: [220, 1497, 640, 42], top: [599, 1556, 375, 175], tampon: [490, 455, 420, 130],
};
const TEXTES = { pseudo: [368, 450], 'lbl-raison': [368, 492], raison: [368, 530], 'lbl-poste': [167, 572], poste: [167, 605] };   // x et ligne de base
const pres = (a, b, tol = 8) => Math.abs(a - b) <= tol;

async function serveur() {
  const s = creerServeur({ port: 0, demo: true, live: true, voix: false, sansMusique: true, client: null, log: () => {}, graine: 7, attentePretMs: 400, reglagesForces: { placesAbo: 20 },
    donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'nav-')) });
  return { s, port: await s.demarrer() };
}
function surveiller(p) {
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push('page : ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push('console : ' + m.text()); });
  p.on('requestfailed', (r) => erreurs.push('requête : ' + r.url()));
  return erreurs;
}

test('la page du live : 3D, cycles ADMIS et REFOULÉ complets, mise en page, aucune erreur', { skip: PASSE, timeout: 180000 }, async () => {
  const { s, port } = await serveur();
  const nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const p = await nav.newPage({ viewport: { width: 540, height: 960 } });
    const erreurs = surveiller(p);
    await p.goto(`http://127.0.0.1:${port}/?vitesse=3`);
    await p.waitForFunction(() => window.__etat && window.__etat.pret, null, { timeout: 60000 });
    const e0 = await p.evaluate(() => window.__etat);
    assert.equal(e0.webgl, true, 'la 3D doit démarrer (WebGL)');
    const px = await p.evaluate(() => window.__echantillon3d());
    assert.ok(px.moyenne > 40 && px.ecart > 8, `la 3D ne doit pas être noire ni unie (moyenne ${px.moyenne.toFixed(0)}, écart ${px.ecart.toFixed(0)})`);

    // mise en page au moment du tampon (carte, tampon, pastille du visiteur, file visibles)
    // (le tampon arrive en 140 ms depuis l'opacité 0 : on attend qu'il soit vraiment affiché avant de mesurer)
    await p.waitForFunction(() => window.__etat.phase === 'tampon' && parseFloat(getComputedStyle(document.querySelector('#tampon')).opacity) > 0.5,
      null, { timeout: 60000, polling: 50 });
    const L = await p.evaluate(() => window.__layout());
    for (const [k, [x, y, w, h]] of Object.entries(MAQUETTE)) {
      const b = L[k]; assert.ok(b && b.visible !== false, `${k} doit être visible`);
      // « @léa · 23ᵉ place » (2,6 s) peut être affiché à cet instant : même place, largeur selon le pseudo (238 à 308 px, live.css)
      const largeurOk = k === 'file-reste' && /\bplace\b/.test(b.classes || '') ? b.w >= w - 8 && b.w <= 308 + 8 : pres(b.w, w);
      assert.ok(pres(b.x, x) && pres(b.y, y) && largeurOk && pres(b.h, h), `${k} : ${JSON.stringify(b)} au lieu de ${[x, y, w, h]}`);
    }
    for (const [k, [x, base]] of Object.entries(TEXTES)) assert.ok(pres(L[k].x, x) && pres(L[k].base, base), `${k} : x ${L[k].x}, ligne de base ${L[k].base} au lieu de ${x}, ${base}`);
    const pa = L.pastille; assert.ok(pres(pa.x + pa.w / 2, 449) && pres(pa.y + pa.h / 2, 1006) && pres(pa.h, 46), `pastille du visiteur : ${JSON.stringify(pa)}`);
    const st = L['sous-titre']; assert.ok(pres(st.x + st.w / 2, 540) && pres(st.y + st.h / 2, 1150), `sous-titre centré en (540, 1150) : ${JSON.stringify(st)}`);   // 1125 dans le prompt : descendu de 25 px pour dégager les visages
    assert.ok(L.pilules.length >= 4, 'des pastilles dans la file');
    L.pilules.sort((a, b) => b.y - a.y);   // ordre du DOM ≠ ordre à l'écran quand un commentaire arrive pendant la mesure : on compare les places
    L.pilules.forEach((q, i) => assert.ok(pres(q.y, 911 - 35.6 * i, 3) && pres(q.x, 510, 10) && q.h === 30, `pastille ${i} de la file : ${JSON.stringify(q)}`));
    assert.equal(L.pilules[5] ? L.pilules[5].opacite : 0.5, 0.5, 'la plus haute pastille est à moitié transparente');

    // un cycle ADMIS et un cycle REFOULÉ jusqu'au bout (la page renvoie « fini », le suivant arrive)
    await p.waitForFunction(() => window.__etat.cycles.admis >= 1 && window.__etat.cycles.refoule >= 1, null, { timeout: 120000, polling: 250 });
    const e1 = await p.evaluate(() => window.__etat);
    assert.ok(e1.cycles.admis + e1.cycles.refoule >= 2);
    assert.deepEqual(erreurs, [], 'aucune erreur dans la page');
    assert.deepEqual(e1.erreurs, []);
  } finally { await nav.close(); s.arreter(); }
});

test('sans WebGL : décor fixe, véhicule et barrière en 2D, jamais d\'écran noir', { skip: PASSE, timeout: 120000 }, async () => {
  const { s, port } = await serveur();
  const nav = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const p = await nav.newPage({ viewport: { width: 540, height: 960 } });
    const erreurs = surveiller(p);
    const avecGL = await p.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
    await p.goto(`http://127.0.0.1:${port}/?vitesse=3${avecGL ? '&webgl=non' : ''}`);
    await p.waitForFunction(() => window.__etat && window.__etat.pret, null, { timeout: 60000 });
    const e = await p.evaluate(() => ({ webgl: window.__etat.webgl, decor: document.querySelector('#decor-fixe').naturalWidth, cache: document.querySelector('#decor-fixe').hidden }));
    assert.equal(e.webgl, false); assert.equal(e.cache, false);
    await p.waitForFunction(() => document.querySelector('#decor-fixe').naturalWidth > 0, null, { timeout: 20000 });
    await p.waitForFunction(() => window.__etat.cycles.admis + window.__etat.cycles.refoule >= 1, null, { timeout: 60000, polling: 250 });
    const v = await p.evaluate(() => document.querySelector('#secours-vehicule').naturalWidth);
    assert.ok(v > 0, 'le véhicule 2D est chargé');
    assert.deepEqual(erreurs, []);
  } finally { await nav.close(); s.arreter(); }
});
