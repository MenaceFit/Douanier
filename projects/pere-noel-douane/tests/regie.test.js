// Test 7 — Régie et file : bannir un pseudo, part de refoulés réglée en direct, place annoncée, heure de pointe,
// mémoire des visiteurs (n-ième visite, RÉCIDIVISTE). Dossier temporaire : reglages.txt et bannis.txt du projet intacts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const WebSocket = require('ws');
const { creerServeur } = require('../server');

const ICI = path.join(__dirname, '..');
function dossierTemp(reglages = '') {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'regie-'));
  for (const f of ['cadeaux.json', 'mots_cles.json']) fs.copyFileSync(path.join(ICI, f), path.join(d, f));
  fs.writeFileSync(path.join(d, 'reglages.txt'), fs.readFileSync(path.join(ICI, 'reglages.txt'), 'utf8') + reglages);
  return d;
}
const U = (i, nom) => ({ id: 'u' + i, name: nom || 'Visiteur' + i, avatar: null });
function ecran(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`), recus = [], attentes = [];
  ws.on('message', m => { const o = JSON.parse(m); recus.push(o); for (const a of [...attentes]) if (a.f(o)) { attentes.splice(attentes.indexOf(a), 1); a.ok(o); } });
  const attendre = (f, ms = 5000) => { const d = recus.find(f); if (d) { recus.splice(recus.indexOf(d), 1); return Promise.resolve(d); }
    return new Promise((ok, ko) => { const a = { f, ok: o => { recus.splice(recus.indexOf(o), 1); clearTimeout(t); ok(o); } }; attentes.push(a);
      const t = setTimeout(() => { attentes.splice(attentes.indexOf(a), 1); ko(new Error('pas reçu à temps')); }, ms); }); };
  return { recus, attendre, envoyer: o => ws.send(JSON.stringify(o)), ouvert: new Promise(r => ws.on('open', r)), fermer: () => ws.close() };
}
const pause = (ms = 80) => new Promise(r => setTimeout(r, ms));   // le serveur traite « fini »
const base = extra => ({ port: 0, live: false, voix: false, sansMusique: true, client: null, log: process.env.DBG ? console.log : () => {}, graine: 11, attentePretMs: 400, ...extra });

test('régie : bannir un pseudo (sort de la file, commentaires ignorés, bannis.txt), puis le reprendre', async () => {
  const dossier = dossierTemp(), s = creerServeur(base({ dossier, donnees: dossier }));
  const port = await s.demarrer(), e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    for (let i = 1; i <= 3; i++) s.chat(U(i), 'raison ' + i);
    e.envoyer({ type: 'regie', action: 'bannir', nom: '@Visiteur2' });
    const r = await e.attendre(o => o.type === 'regie_etat' && o.bannis.includes('visiteur2'));
    assert.equal(r.total, 2);
    assert.ok(!s.file.trouver('u2'), 'le banni sort de la file');
    assert.equal(s.chat(U(2), 'je reviens'), null, 'ses commentaires sont ignorés');
    assert.match(fs.readFileSync(path.join(dossier, 'bannis.txt'), 'utf8'), /^visiteur2$/m);
    e.envoyer({ type: 'regie', action: 'debannir', nom: 'visiteur2' });
    await e.attendre(o => o.type === 'regie_etat' && !o.bannis.includes('visiteur2'));
    assert.ok(s.chat(U(2), 'je reviens'));
  } finally { e.fermer(); await s.arreter(); }
});

test('régie : part de refoulés réglée en direct (reglages.txt réécrit), verdicts déjà tirés inchangés', async () => {
  const dossier = dossierTemp(), s = creerServeur(base({ dossier, donnees: dossier }));
  const port = await s.demarrer(), e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    for (let i = 1; i <= 5; i++) s.chat(U(i), 'avant ' + i);
    const avant = s.file.items.map(x => x.verdict);
    e.envoyer({ type: 'regie', action: 'refus', valeur: 100 });
    await e.attendre(o => o.type === 'regie_etat' && o.partRefus === 100);
    const reg = fs.readFileSync(path.join(dossier, 'reglages.txt'), 'utf8');
    assert.match(reg, /^part_refus=100\r?$/m); assert.equal(reg.split('\r\n').length, fs.readFileSync(path.join(ICI, 'reglages.txt'), 'utf8').split('\r\n').length, 'fins de ligne Windows gardées');
    assert.match(reg, /^palier_likes=10000\r?$/m, 'le reste du fichier est gardé');
    for (let i = 6; i <= 25; i++) s.chat(U(i), 'après ' + i);
    assert.deepEqual(s.file.items.slice(0, 5).map(x => x.verdict), avant);
    assert.ok(s.file.items.slice(5).every(x => x.verdict === 'refoule'));
    e.envoyer({ type: 'regie', action: 'refus', valeur: 0 });
    await e.attendre(o => o.type === 'regie_etat' && o.partRefus === 0);
    for (let i = 26; i <= 40; i++) s.chat(U(i), 'encore ' + i);
    assert.ok(s.file.items.slice(25).every(x => x.verdict === 'admis'));
  } finally { e.fermer(); await s.arreter(); }
});

test('file : place annoncée hors des 6 pseudos affichés (une toutes les 1,5 s, la dernière gagne), et après un cadeau', async () => {
  const dossier = dossierTemp(), s = creerServeur(base({ dossier, donnees: dossier }));
  const port = await s.demarrer(), e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    for (let i = 1; i <= 10; i++) s.chat(U(i), 'raison ' + i);
    const p1 = await e.attendre(o => o.type === 'place');
    assert.deepEqual([p1.name, p1.position, p1.cadeau], ['Visiteur7', 7, false]);
    assert.ok(!e.recus.some(o => o.type === 'place'), 'pas d\'autre annonce avant 1,5 s');
    const p2 = await e.attendre(o => o.type === 'place', 2500);
    assert.deepEqual([p2.name, p2.position], ['Visiteur10', 10]);
    await s.cadeau(U(10), { nom: 'Rose', pieces: 1 });
    const p3 = await e.attendre(o => o.type === 'place' && o.cadeau);
    assert.deepEqual([p3.name, p3.position], ['Visiteur10', 9]);
  } finally { e.fermer(); await s.arreter(); }
});

test('heure de pointe : à partir du seuil de reglages.txt, s\'arrête sous 60 % du seuil', async () => {
  const dossier = dossierTemp('\nheure_de_pointe=5\n'), s = creerServeur(base({ dossier, donnees: dossier }));
  const port = await s.demarrer(), e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    for (let i = 1; i <= 4; i++) s.chat(U(i), 'raison ' + i);
    assert.equal((await e.attendre(o => o.type === 'file' && o.total === 4)).pointe, false);
    s.chat(U(5), 'raison 5');
    assert.equal((await e.attendre(o => o.type === 'file' && o.total === 5)).pointe, true);
    e.recus.length = 0; for (const id of ['u1', 'u2']) s.file.retirer(id);
    s.chat(U(6), 'raison 6');
    assert.equal((await e.attendre(o => o.type === 'file' && o.total === 4)).pointe, true, 'hystérésis : encore en pointe à 4');
    e.recus.length = 0; for (const id of ['u3', 'u4']) s.file.retirer(id);
    s.chat(U(7), 'raison 7');
    assert.equal((await e.attendre(o => o.type === 'file' && o.total === 3)).pointe, true, '3 = 60 % du seuil : encore en pointe');
    e.recus.length = 0; s.file.retirer('u5'); s.chat(U(8), 'raison 8');
    assert.equal((await e.attendre(o => o.type === 'file' && o.total === 3)).pointe, true);
    e.recus.length = 0; s.file.retirer('u6'); s.file.retirer('u7'); s.chat(U(9), 'raison 9');
    assert.equal((await e.attendre(o => o.type === 'file' && o.total === 2)).pointe, false);
  } finally { e.fermer(); await s.arreter(); }
});

test('mémoire des visiteurs : 2ᵉ visite du jour, RÉCIDIVISTE seulement si déjà refoulé', async () => {
  const dossier = dossierTemp('\nnouvelle_demande_minutes=0\npart_refus=100\n'), s = creerServeur(base({ dossier, donnees: dossier }));
  const port = await s.demarrer(), e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    e.envoyer({ type: 'pret' });
    s.chat(U(1, 'Léa'), 'je veux voir la neige');
    const v1 = await e.attendre(o => o.type === 'visiteur');
    assert.deepEqual([v1.visite, v1.recidiviste, v1.verdict], [1, false, 'refoule']);
    e.envoyer({ type: 'fini', jid: v1.jid }); await pause();
    s.chat(U(1, 'Léa'), 'allez s\'il te plaît');
    const v2 = await e.attendre(o => o.type === 'visiteur');
    assert.deepEqual([v2.pseudo, v2.visite, v2.recidiviste], ['Léa', 2, true]);
    assert.deepEqual(s.compteurs.deja('u1'), { n: 2, refus: 2 });
    e.envoyer({ type: 'fini', jid: v2.jid }); await pause();
    // jamais refoulé : 2ᵉ visite, sans l'étiquette RÉCIDIVISTE
    e.envoyer({ type: 'regie', action: 'refus', valeur: 0 }); await e.attendre(o => o.type === 'regie_etat' && o.partRefus === 0);
    s.chat(U(2, 'Noah'), 'pour les rennes'); const w1 = await e.attendre(o => o.type === 'visiteur'); e.envoyer({ type: 'fini', jid: w1.jid }); await pause();
    s.chat(U(2, 'Noah'), 'encore les rennes'); const w2 = await e.attendre(o => o.type === 'visiteur');
    assert.deepEqual([w2.visite, w2.recidiviste], [2, false]);
  } finally { e.fermer(); await s.arreter(); }
});
