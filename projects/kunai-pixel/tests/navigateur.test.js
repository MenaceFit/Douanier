// Navigateur (Playwright + Chromium, facultatif) : la page se charge, un tour complet se joue (découpe -> révélation
// -> explosion -> « fini »), aucune erreur dans la page. Ignoré si Playwright n'est pas installé.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { creerServeur } = require('../server');
let chromium = null; try { ({ chromium } = require('playwright')); } catch { try { ({ chromium } = require('playwright-core')); } catch {} }

test('la page joue un tour complet sans erreur', { skip: !chromium && 'Playwright absent', timeout: 120000 }, async () => {
  const s = creerServeur({ port: 0, demo: true, live: true, log: () => {}, graine: 5, donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'kpn-')) });
  const port = await s.demarrer();
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await nav.newPage({ viewport: { width: 540, height: 960 } });
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) erreurs.push(m.text()); });
    await p.goto(`http://127.0.0.1:${port}/?vitesse=3`);
    await p.waitForFunction(() => window.__etat && window.__etat.tours >= 1, null, { timeout: 90000 });
    const et = await p.evaluate(() => window.__etat);
    assert.deepEqual(et.erreurs, []); assert.deepEqual(erreurs, []);
    const t = await p.textContent('#titre-texte'); assert.ok(t.length > 0);
    assert.match(await p.textContent('#compte'), /\d/);
  } finally { await nav.close(); await s.arreter(); }
});

test('une vraie photo de profil TikTok (relayée par le serveur) est utilisée, pas le portrait dessiné', { skip: !chromium && 'Playwright absent', timeout: 120000 }, async () => {
  const png = require('./png');
  const s = creerServeur({ port: 0, demo: false, live: false, log: () => {}, donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'kpn-')),
    chercherImage: async () => ({ type: 'image/png', data: png(96, [230, 20, 30]) }) });
  const port = await s.demarrer();
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await nav.newPage({ viewport: { width: 540, height: 960 } });
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message));
    await p.goto(`http://127.0.0.1:${port}/?vitesse=3`);
    await p.waitForFunction(() => window.__etat && window.__etat.pret, null, { timeout: 30000 });
    s.chat(s.toUser({ uniqueId: 'sam_test', nickname: 'Sam', avatarThumb: { urlList: ['https://p16-sign.tiktokcdn-eu.com/x~tplv-tiktokx-cropcenter:100:100.jpeg'] } }), 'coucou');
    await p.waitForFunction(() => window.__etat.tours >= 1, null, { timeout: 90000 });
    const ph = await p.evaluate(() => window.__etat.photos);
    assert.ok(ph.reelles >= 1, JSON.stringify(ph)); assert.equal(ph.dessinees, 0);
    // mascotte (réglage par défaut) : affichée, nommée, et elle a réagi au tour (la boucle la fait vivre)
    const mo = await p.evaluate(() => ({ vis: !!(window.__mochi && window.__mochi.visible), t: window.__mochi && window.__mochi.t, nom: document.querySelector('#webcam.mascotte .nom')?.textContent, cache: document.querySelector('#webcam').hidden }));
    assert.equal(mo.vis, true); assert.equal(mo.nom, 'MOCHI'); assert.equal(mo.cache, false); assert.ok(mo.t > 0);
    assert.deepEqual(erreurs, []);
  } finally { await nav.close(); await s.arreter(); }
});
