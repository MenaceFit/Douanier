// Test 2 — Verdict : tiré au sort à l'arrivée, indépendant des cadeaux ; 40 % de refoulés ; moteur local conforme.
const test = require('node:test');
const assert = require('node:assert/strict');
const { FileAttente } = require('../lib/file');
const { creerTirage, mulberry32, ecrireLocal, compter, CHUTES, MAX_POSTE, MAX_REPLIQUE, PART_REFUS } = require('../lib/verdicts');
const { DEMO_RAISONS } = require('../server');

// rejoue une soirée : mêmes commentaires, même graine ; avecCadeaux = des cadeaux de file au hasard entre les commentaires.
// Chaque demande est repérée par le numéro du commentaire qui l'a créée.
function soiree(avecCadeaux, personnes) {
  const f = new FileAttente({ tirage: creerTirage({ graine: 2026 }) }), alea = mulberry32(99), verdicts = {};
  for (let i = 0; i < 400; i++) {
    f.ajouter({ id: 'u' + (i % personnes), name: 'n' + i }, 'raison ' + i, { req: i });   // des personnes reviennent : mise à jour ou nouvelle demande
    if (avecCadeaux && alea() < 0.5) {
      const cible = alea() < 0.7 && f.total ? f.items[Math.floor(alea() * f.total)].id : 'absent' + i;
      f.cadeau({ id: cible, name: cible }, ['plus_1', 'plus_5', 'en_tete'][Math.floor(alea() * 3)]);
    }
    if (i % 3 === 2) { const v = f.prochain(); verdicts[v.req] = v.verdict; }
  }
  while (f.total) { const v = f.prochain(); verdicts[v.req] = v.verdict; }
  return verdicts;
}

test('un cadeau ne change JAMAIS le verdict : mêmes commentaires avec et sans cadeaux = mêmes verdicts', () => {
  const sans = soiree(false, 1000), avec = soiree(true, 1000);   // 400 personnes différentes
  assert.equal(Object.keys(sans).length, 400);
  assert.deepEqual(avec, sans);
  // personnes qui reviennent : une demande présente dans les deux soirées a exactement le même verdict
  const s2 = soiree(false, 260), a2 = soiree(true, 260), communes = Object.keys(s2).filter(k => k in a2);
  assert.ok(communes.length >= 250, `${communes.length} demandes communes`);
  for (const k of communes) assert.equal(a2[k], s2[k], `demande n°${k}`);
});

test('10 000 tirages : 40 % de refoulés (± 2 %)', () => {
  assert.equal(PART_REFUS, 0.40);
  for (const graine of [1, 42, 123456]) {
    const t = creerTirage({ graine }); let r = 0;
    for (let i = 0; i < 10000; i++) if (t() === 'refoule') r++;
    assert.ok(Math.abs(r / 10000 - 0.40) <= 0.02, `graine ${graine} : ${r / 100} %`);
  }
});

test('la part de refoulés suit le réglage (relu à chaque tirage)', () => {
  let part = 0.1; const t = creerTirage({ graine: 5, partRefus: () => part }); let r = 0;
  for (let i = 0; i < 5000; i++) if (t() === 'refoule') r++;
  assert.ok(Math.abs(r / 5000 - 0.1) < 0.02);
  part = 0; for (let i = 0; i < 100; i++) assert.equal(t(), 'admis');
});

test('moteur local : au moins 40 postes et 60 répliques, équilibrées', () => {
  const c = compter();
  assert.ok(c.postes >= 40, `postes : ${c.postes}`);
  assert.ok(c.admis + c.refoule >= 60, `répliques : ${c.admis + c.refoule}`);
  assert.ok(Math.min(c.admis, c.refoule) / Math.max(c.admis, c.refoule) > 0.8, `équilibre ${c.admis}/${c.refoule}`);
});

test('moteur local : poste ≤ 26, réplique ≤ 70, chute dans la liste du verdict, sur 60 raisons × 2 verdicts', () => {
  const rnd = mulberry32(3);
  for (const raison of [...DEMO_RAISONS, '🎄🎅❤️', 'ok', 'pourquoi ?', 'jsjsjsjsjs']) for (const verdict of ['admis', 'refoule']) {
    const r = ecrireLocal({ raison, verdict, rnd, lutinChef: 'Maëlys' });
    assert.ok(r.poste.length <= MAX_POSTE, r.poste);
    assert.ok(r.replique.length <= MAX_REPLIQUE && r.replique.length >= 8, r.replique);
    assert.ok(CHUTES[r.verdict].includes(r.chute), r.chute);
    assert.equal(r.verdict, verdict);
    assert.ok(!/[{}]/.test(r.replique), r.replique);
  }
});

test('sujet grave : ADMIS, douceur, chute « Bienvenue ! », quel que soit le verdict tiré', () => {
  for (const raison of ['je veux mourir', 'on me harcèle au collège', 'mon père me frappe']) {
    const r = ecrireLocal({ raison, verdict: 'refoule' });
    assert.equal(r.verdict, 'admis'); assert.equal(r.grave, true); assert.equal(r.chute, 'Bienvenue !');
  }
});

test('moteur local : évite les répliques récentes', () => {
  const eviter = []; const vues = new Set();
  for (let i = 0; i < 6; i++) { const r = ecrireLocal({ raison: 'je veux voir la neige', verdict: 'admis', eviter }); assert.ok(!eviter.includes(r.replique)); eviter.push(r.replique); vues.add(r.replique); }
  assert.equal(vues.size, 6);
});
