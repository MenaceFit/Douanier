// L'échelle de qualité ne fait que s'alléger, et le départ suit la mesure.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const charger = () => import('data:text/javascript;base64,' + fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'profils.js')).toString('base64'));
test('profils : chaque cran calcule moins de pixels et de cubes', async () => {
  const { PROFILS, ECHELLE, numero } = await charger();
  for (let i = 1; i < PROFILS.length; i++) for (const k of ['e', 'msaa', 'lueur', 'ombre', 'max', 'pans']) assert.ok(PROFILS[i][k] <= PROFILS[i - 1][k], `${PROFILS[i].nom} ${k}`);
  for (let i = 1; i < ECHELLE.length; i++) assert.ok(ECHELLE[i][0] >= ECHELLE[i - 1][0] && ECHELLE[i][1] <= ECHELLE[i - 1][1]);
  for (const n of ['haute', 'moyenne', 'basse', 'eco']) assert.ok(numero(n) >= 0); assert.equal(numero('auto'), -1);
  const { grilles } = require('../lib/file.js'); for (const p of PROFILS) assert.equal(grilles(p.max).at(-1), p.max);
});
test('profils : le départ suit la mesure, sans carte graphique → détecté', async () => {
  const { depart, logiciel, ECHELLE } = await charger(); let av = -1;
  for (const ms of [1, 5, 10, 20, 60, 2000]) { const d = depart(ms); assert.ok(d >= av && d < ECHELLE.length); av = d; } assert.equal(av, ECHELLE.length - 1);
  assert.ok(logiciel('ANGLE (Google, SwiftShader Device)') && logiciel('Microsoft Basic Render Driver')); assert.ok(!logiciel('ANGLE (NVIDIA GeForce GTX 1650 Direct3D11)') && !logiciel('ANGLE (Intel UHD Graphics 620)'));
});
