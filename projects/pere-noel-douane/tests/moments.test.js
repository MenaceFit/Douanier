// Test 8 — Moments forts (clips) : note de chaque passage, voix gardées, jamais de sujet grave ni de banni, extraction
// des messages d'un clip, journal du jour borné.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Moments, lireJournal, meilleursMoments, extraireClip, jourDe } = require('../lib/moments');

function banc() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'moments-')), voixDir = path.join(d, 'voix_live'); fs.mkdirSync(voixDir);
  let t = new Date(2026, 11, 20, 21, 0, 0).getTime();
  const horloge = () => t, avance = (ms) => { t += ms; };
  const m = new Moments({ dossier: path.join(d, 'moments'), voixDir, horloge });
  const wav = (n) => { fs.writeFileSync(path.join(voixDir, n), 'RIFF'); return { url: '/voix_live/' + n, duree: 1 }; };
  const visiteur = (jid, o = {}) => ({ type: 'visiteur', jid, pseudo: 'p' + jid, verdict: 'admis', source: 'local', visite: 1, recidiviste: false, grave: false,
    voix_raison: wav(`v${jid}a.wav`), voix_pn: wav(`v${jid}b.wav`), ...o });
  return { d, m, avance, visiteur, journal: () => lireJournal(path.join(d, 'moments', jourDe(t), 'journal.jsonl')), voixGardees: () => fs.readdirSync(path.join(d, 'moments', jourDe(t), 'voix')).sort() };
}
const attendre = (ms = 50) => new Promise((r) => setTimeout(r, ms));

test('note des passages : récidiviste, cadeaux, avalanche, lutin en chef ; voix gardées dès 2 points', async () => {
  const b = banc();
  b.m.etatAvant({ numero: 1 }); b.m.noter(b.visiteur(1)); b.avance(500);
  b.m.noter({ type: 'effet', effet: 'cadeau', cle: 'plus_1' }); b.m.terminer(1);
  b.m.etatAvant({ numero: 2 }); b.m.noter(b.visiteur(2, { recidiviste: true, visite: 3 })); b.avance(300);
  b.m.noter({ type: 'effet', effet: 'avalanche', ms: 4000 }); b.m.noter({ type: 'role', annonce: true, chef: { name: 'x' } });
  b.m.noter({ type: 'parle', jid: 3, genre: 'annonce', texte: 'Nouveau lutin en chef !', voix: { url: '/voix_live/v2c.wav' } });
  fs.writeFileSync(path.join(b.d, 'voix_live', 'v2c.wav'), 'RIFF');   // écrite après l'annonce : copiée au nouvel essai de fin de passage
  b.m.noter(b.visiteur(4, { grave: true }));   // le suivant arrive : le 2 est terminé
  b.m.noter({ type: 'effet', effet: 'nuit_magique', ms: 20000 }); b.m.terminer(4);
  await attendre();
  const notes = b.journal().filter((l) => l.moment).map((l) => [l.moment.jid, l.moment.score, l.moment.raisons.join('+')]);
  assert.deepEqual(notes, [[1, 1, 'cadeau'], [2, 7, 'recidiviste+avalanche+lutin_chef'], [4, -1, 'nuit_magique']]);
  assert.deepEqual(b.voixGardees(), ['v2a.wav', 'v2b.wav', 'v2c.wav'], 'voix du passage fort (et de l\'annonce), pas celles du sujet grave');
  assert.ok(b.journal().some((l) => l.etat && l.etat.numero === 2), 'état de l\'écran noté avant chaque visiteur');
});

test('meilleurs moments : jamais un sujet grave ni un pseudo banni, les plus forts d\'abord', () => {
  const L = [
    { t: 1, moment: { jid: 1, pseudo: 'a', score: 3, grave: false } }, { t: 2, moment: { jid: 2, pseudo: 'b', score: 6, grave: false } },
    { t: 3, moment: { jid: 3, pseudo: 'c', score: 9, grave: true } }, { t: 4, moment: { jid: 4, pseudo: 'Banni', score: 8, grave: false } },
    { t: 5, moment: { jid: 5, pseudo: 'e', score: 1, grave: false } }, { t: 6, moment: { jid: 6, pseudo: 'f', score: 3, grave: false } },
  ];
  assert.deepEqual(meilleursMoments(L, { nombre: 5, bannis: new Set(['banni']) }).map((m) => m.jid), [2, 6, 1]);
});

test('extraction d\'un clip : état de l\'écran puis messages du visiteur jusqu\'au suivant, heures relatives', () => {
  const L = [
    { t: 1000, etat: { type: 'etat', numero: 7 } }, { t: 1010, m: { type: 'visiteur', jid: 9 } }, { t: 3000, m: { type: 'effet', effet: 'avalanche' } },
    { t: 9000, m: { type: 'parle', jid: 10 } }, { t: 9100, moment: { jid: 9 } }, { t: 12000, etat: { numero: 8 } }, { t: 12010, m: { type: 'visiteur', jid: 11 } },
  ];
  const c = extraireClip(L, 9);
  assert.deepEqual(c.map((e) => [e.t, e.m.type]), [[0, 'etat'], [400, 'visiteur'], [2390, 'effet'], [8390, 'parle']]);
  assert.equal(extraireClip(L, 99), null);
});

test('journal du jour borné ; likes notés une fois toutes les 2 s ; rien quand moments=non', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'moments-')); let t = Date.now(); let actif = true; const logs = [];
  const m = new Moments({ dossier: d, voixDir: d, horloge: () => t, maxOctets: 2000, actif: () => actif, log: (x) => logs.push(x) });
  for (let i = 0; i < 10; i++) { m.noter({ type: 'likes', total: i }); t += 500; }
  const n = lireJournal(path.join(d, jourDe(t), 'journal.jsonl')).length;
  assert.ok(n >= 2 && n <= 3, `${n} lignes de likes pour 5 s`);
  for (let i = 0; i < 50; i++) m.noter({ type: 'file', visibles: [], total: i, remplissage: 'x'.repeat(60) });
  assert.ok(fs.statSync(path.join(d, jourDe(t), 'journal.jsonl')).size <= 2000); assert.match(logs.join(' '), /plein/);
  actif = false; const avant = fs.statSync(path.join(d, jourDe(t), 'journal.jsonl')).size; t += 86400000;
  m.noter({ type: 'visiteur', jid: 1 }); assert.ok(!fs.existsSync(path.join(d, jourDe(t))), 'moments=non : rien d\'écrit');
  assert.equal(fs.statSync(path.join(d, jourDe(t - 86400000), 'journal.jsonl')).size, avant);
});
