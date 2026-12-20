// File d'attente, paliers et étapes de découpe.
const test = require('node:test');
const assert = require('node:assert/strict');
const { FilePixel, PALIERS_DEFAUT, tailleCadeau, etapes } = require('../lib/file');
const U = (i) => ({ id: 'u' + i, name: 'Viewer' + i, avatar: null });

test('ordre : la plus grande taille d\'abord, puis l\'ordre d\'arrivée', () => {
  const f = new FilePixel();
  f.ajouter(U(1), 64); f.ajouter(U(2), 64); f.ajouter(U(3), 128, 'cadeau'); f.ajouter(U(4), 96, 'abonnement');
  assert.deepEqual(f.apercu(5).prochains.map((e) => e.id), ['u3', 'u4', 'u1', 'u2']);
  assert.equal(f.position('u1'), 3);
});
test('une entrée ne fait que monter, jamais descendre', () => {
  const f = new FilePixel();
  f.ajouter(U(1), 96, 'abonnement');
  assert.equal(f.ajouter(U(1), 64).ok, false);
  const r = f.ajouter(U(1), 200, 'cadeau'); assert.ok(r.monte); assert.equal(f.trouver('u1').taille, 200);
});
test('un commentaire juste après son tour est refusé ; un cadeau passe toujours', () => {
  let t = 0; const f = new FilePixel({ horloge: () => t, rejouerMs: 60000 });
  f.ajouter(U(1), 64); f.suivant();
  assert.equal(f.ajouter(U(1), 64).raison, 'recent');
  assert.ok(f.ajouter(U(1), 128, 'cadeau').ok);
  f.vider(); t = 61000; assert.ok(f.ajouter(U(1), 64).ok);
});
test('file pleine : seule une taille plus grande remplace la dernière', () => {
  const f = new FilePixel({ max: 2 });
  f.ajouter(U(1), 64); f.ajouter(U(2), 64);
  assert.equal(f.ajouter(U(3), 64).raison, 'pleine');
  assert.ok(f.ajouter(U(4), 96, 'abonnement').ok); assert.equal(f.total, 2); assert.equal(f.trouver('u2'), null);
});
test('paliers de cadeaux (cumul compris)', () => {
  assert.equal(tailleCadeau(1), 80); assert.equal(tailleCadeau(9), 80); assert.equal(tailleCadeau(10), 96);
  assert.equal(tailleCadeau(29), 96); assert.equal(tailleCadeau(30), 128); assert.equal(tailleCadeau(99), 128); assert.equal(tailleCadeau(100), 160); assert.equal(tailleCadeau(199), 200);
});
test('étapes : grilles croissantes, alternance colonnes / lignes, fin à taille × taille', () => {
  for (const N of [16, 64, 96, 128, 200]) {
    const e = etapes(N); assert.deepEqual(e[e.length - 1], [N, N]);
    let p = [1, 1];
    for (const [x, y] of e) { assert.ok((x > p[0] && y === p[1]) || (y > p[1] && x === p[0]), `${N}: ${p} -> ${x},${y}`); p = [x, y]; }
  }
  assert.deepEqual(etapes(96).map(([x, y]) => x * y), [2, 4, 12, 36, 90, 225, 585, 1521, 3744, 9216]);
});
test('live calme : avec peu de monde en file, on repasse tout de suite en commentant', () => {
  let t = 0; const f = new FilePixel({ horloge: () => t, rejouerMs: 60000, libreSous: 3 });
  f.ajouter(U(1), 64); f.suivant();
  assert.ok(f.ajouter(U(1), 64).ok, 'file vide : repasse');
  f.suivant(); f.ajouter(U(2), 64); f.ajouter(U(3), 64); f.ajouter(U(4), 64);
  assert.equal(f.ajouter(U(1), 64).raison, 'recent', '3 personnes attendent : délai normal');
});
