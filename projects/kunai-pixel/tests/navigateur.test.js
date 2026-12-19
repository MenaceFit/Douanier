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
