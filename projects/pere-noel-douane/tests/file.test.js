// Test 1 — File d'attente : une place par personne, cadeaux de file (+1, +5, en tête), jetons de priorité, taille maximale, ordre stable.
// Aussi : lecture des cadeaux TikTok (série comptée à la fin, pièces = valeur × répétitions), tranches, mots-clés.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { FileAttente } = require('../lib/file');
const { chargerCadeaux, effetDe, lireCadeau, creerMotsCles } = require('../lib/cadeaux');

const U = i => ({ id: 'u' + i, name: 'Nom' + i, avatar: null });
const noms = f => f.items.map(i => i.id);
const remplir = (f, n) => { for (let i = 1; i <= n; i++) f.ajouter(U(i), 'raison ' + i); };

test('une seule place par personne : un nouveau commentaire met à jour la raison sans perdre la place', () => {
  const f = new FileAttente(); remplir(f, 4);
  const r = f.ajouter(U(2), 'nouvelle raison');
  assert.equal(r.nouveau, false);
  assert.equal(f.total, 4);
  assert.deepEqual(noms(f), ['u1', 'u2', 'u3', 'u4']);
  assert.equal(f.trouver('u2').raison, 'nouvelle raison');
});

test('ordre stable : premier arrivé, premier servi', () => {
  const f = new FileAttente(); remplir(f, 6);
  assert.deepEqual([1, 2, 3].map(() => f.prochain().id), ['u1', 'u2', 'u3']);
  assert.deepEqual(noms(f), ['u4', 'u5', 'u6']);
});

test('cadeaux de file : +1 place, +5 places, passe en tête', () => {
  const f = new FileAttente(); remplir(f, 10);
  assert.equal(f.cadeau(U(8), 'plus_1').position, 7);
  assert.deepEqual(noms(f).slice(5, 8), ['u6', 'u8', 'u7']);
  assert.equal(f.cadeau(U(10), 'plus_5').position, 5);
  assert.equal(f.cadeau(U(3), 'plus_5').position, 1);   // ne dépasse pas la tête
  assert.equal(f.cadeau(U(9), 'en_tete').position, 1);
  assert.equal(noms(f)[0], 'u9');
  assert.equal(f.total, 10);
});

test('abonnement : +20 places (réglable, 0 = rien), jeton si pas encore dans la file, verdict jamais touché', () => {
  let places = 20; const f = new FileAttente({ placesAbonnement: () => places }); remplir(f, 30);
  f.items.forEach((it, i) => { it.verdict = i % 2 ? 'refoule' : 'admis'; });
  const v = f.trouver('u25').verdict;
  assert.equal(f.cadeau(U(25), 'abonnement').position, 5);
  assert.equal(f.trouver('u25').verdict, v, 'le verdict ne bouge pas');
  assert.equal(f.cadeau(U(12), 'abonnement').position, 1, 'jamais avant la tête de file');
  assert.deepEqual(f.cadeau(U(99), 'abonnement'), { applique: false, jeton: true });
  assert.deepEqual(f.ajouter(U(99), 'coucou').jetons, ['abonnement']); assert.equal(f.position('u99'), 31 - 20);
  places = 0; const avant = f.position('u30');
  assert.deepEqual(f.cadeau(U(30), 'abonnement'), { applique: false, jeton: false }); assert.equal(f.position('u30'), avant);
  assert.equal(new FileAttente().placesAbonnement, 20, '20 places par défaut');
});

test('jeton de priorité : donateur hors file, appliqué à son prochain commentaire, expire après 10 min', () => {
  let t = 1_000_000; const f = new FileAttente({ horloge: () => t }); remplir(f, 5);
  assert.deepEqual(f.cadeau(U(42), 'en_tete'), { applique: false, jeton: true });
  t += 60_000;
  const r = f.ajouter(U(42), 'me voilà');
  assert.deepEqual(r.jetons, ['en_tete']);
  assert.equal(f.position('u42'), 1);
  f.cadeau(U(43), 'plus_5');
  t += 10 * 60_000 + 1;                       // plus de 10 min : le jeton a expiré
  const r2 = f.ajouter(U(43), 'trop tard');
  assert.deepEqual(r2.jetons, []);
  assert.equal(f.position('u43'), 7);
});

test('taille maximale : ceux qui ne se manifestent plus sortent en premier', () => {
  let t = 0; const f = new FileAttente({ max: 5, horloge: () => ++t }); remplir(f, 7);
  assert.equal(f.total, 5);
  assert.deepEqual(noms(f), ['u3', 'u4', 'u5', 'u6', 'u7']);
  f.cadeau(U(7), 'en_tete');                  // même passé en tête, u7 reste : c'est l'ancienneté qui compte
  f.ajouter(U(8), 'x');
  assert.ok(!f.trouver('u3'));
  assert.equal(noms(f)[0], 'u7');
  f.ajouter(U(4), 'je suis toujours là');      // u4 recommente : c'est u5, resté muet, qui sort au débordement suivant
  f.ajouter(U(9), 'x');
  assert.ok(f.trouver('u4') && !f.trouver('u5'), noms(f).join(','));
});

test('cadeaux TikTok : une série est comptée à la fin, pièces = valeur × répétitions', () => {
  const g = { name: 'Rose', diamondCount: 1, type: 1, image: { urlList: ['https://p16-webcast.tiktokcdn.com/rose.png'] } };
  assert.equal(lireCadeau({ gift: g, repeatCount: 3, repeatEnd: false }), null);
  const c = lireCadeau({ gift: g, repeatCount: 7, repeatEnd: true });
  assert.equal(c.pieces, 7); assert.equal(c.nom, 'Rose'); assert.match(c.image, /rose\.png$/);
  assert.equal(lireCadeau({ gift: { name: 'Lion', diamondCount: 29999, type: 2 }, repeatCount: 1 }).pieces, 29999);
});

test('tranches de cadeaux et cadeaux nommés (cadeaux.json)', () => {
  const conf = chargerCadeaux(path.join(__dirname, '..', 'cadeaux.json'));
  const e = p => effetDe(conf, { pieces: p });
  assert.deepEqual([1, 4, 5, 29, 30, 99, 100, 999, 1000, 44999].map(e), ['plus_1', 'plus_1', 'plus_5', 'plus_5', 'en_tete', 'en_tete', 'avalanche', 'avalanche', 'lutin_chef', 'lutin_chef']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-')), f = path.join(dir, 'c.json');
  fs.writeFileSync(f, JSON.stringify({ par_nom: { 'Boule à neige': 'avalanche', 'Bizarre': 'inconnu' } }));
  const c2 = chargerCadeaux(f);
  assert.equal(effetDe(c2, { nom: 'boule a neige', pieces: 1 }), 'avalanche');
  assert.equal(effetDe(c2, { nom: 'Bizarre', pieces: 1 }), 'plus_1');
});

test('mots-clés : détectés sans accents ni majuscules, 30 s entre deux déclenchements du même mot', () => {
  let t = 0; const m = creerMotsCles(path.join(__dirname, '..', 'mots_cles.json'), () => t);
  try {
    assert.deepEqual(m.detecter('HO HO HO !!'), { mot: 'ho ho ho', effet: 'danse' });
    assert.equal(m.detecter('ho ho ho'), null);
    assert.equal(m.detecter('il neigeait hier'), null);       // « neige » : mot entier seulement
    assert.equal(m.detecter('il NEIGE').effet, 'neige');
    assert.equal(m.detecter('la neige !'), null);              // même mot moins de 30 s après
    assert.equal(m.detecter('les rennes').effet, 'renne');
    t += 30_000;
    assert.equal(m.detecter('ho ho ho').effet, 'danse');
    assert.equal(m.detecter('bonjour'), null);
  } finally { m.arreter(); }
});

test('mots-clés HUSS et ALLÔ DOUDOU : variantes reconnues, 10 s entre deux déclenchements', () => {
  let t = 0; const m = creerMotsCles(path.join(__dirname, '..', 'mots_cles.json'), () => t);
  try {
    assert.equal(m.detecter('HUSS HUSS HUSS').effet, 'huss');
    assert.equal(m.detecter('huss'), null);                     // moins de 10 s après
    assert.equal(m.detecter('Allô doudou ?').effet, 'allo');
    t += 10_000;
    assert.equal(m.detecter('huuusss').effet, 'huss');
    assert.equal(m.detecter('alloooo doudouuu').effet, 'allo');
    t += 10_000;
    assert.equal(m.detecter('la housse de couette'), null);    // pas « huss »
    assert.equal(m.detecter('allo maman'), null);
  } finally { m.arreter(); }
});

test('extraits sonores HUSS et ALLÔ DOUDOU fournis : présents, servis par la page', () => {
  const sons = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'sons.js'), 'utf8');
  for (const f of ['huss.mp3', 'allo_doudou.mp3']) {
    const p = path.join(__dirname, '..', 'public', 'assets', 'sons', f);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 20000, f);
    assert.ok(sons.includes('/assets/sons/' + f), 'sons.js charge ' + f);
  }
});
