// Serveur : séquence WebSocket pret -> tour -> fini -> tour suivant, paliers (commentaire, abonnement, cadeaux cumulés),
// authenticité (pas de faux spectateurs pendant un vrai live), proxy d'images limité aux serveurs de TikTok.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const WebSocket = require('ws');
const { creerServeur } = require('../server');

const U = (i) => ({ id: 'u' + i, name: 'Viewer' + i, avatar: null });
function ecran(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`), recus = [], attentes = [];
  ws.on('message', (m) => { const o = JSON.parse(m); recus.push(o); for (const a of [...attentes]) if (a.f(o)) { attentes.splice(attentes.indexOf(a), 1); a.ok(o); } });
  const attendre = (f, ms = 3000) => { const d = recus.find(f); if (d) { recus.splice(recus.indexOf(d), 1); return Promise.resolve(d); }
    return new Promise((ok, ko) => { const a = { f, ok: (o) => { recus.splice(recus.indexOf(o), 1); clearTimeout(t); ok(o); } }; attentes.push(a);
      const t = setTimeout(() => ko(new Error('pas reçu à temps')), ms); }); };
  return { ws, recus, attendre, envoyer: (o) => ws.send(JSON.stringify(o)), ouvert: new Promise((r) => ws.on('open', r)) };
}
const base = (x) => ({ port: 0, live: false, demo: false, log: () => {}, donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')), dossier: fs.mkdtempSync(path.join(os.tmpdir(), 'kpd-')), ...x });

test('pret -> tour -> fini -> tour suivant, dans l\'ordre de la file', async () => {
  const s = creerServeur(base()); const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; const etat = await e.attendre((o) => o.type === 'etat');
    assert.equal(etat.paliers.commentaire, 64); assert.equal(etat.demo, false);
    s.chat(U(1), 'salut'); s.chat(U(2), 'yo');
    e.envoyer({ type: 'pret' });
    const t1 = await e.attendre((o) => o.type === 'tour'); assert.equal(t1.id, 'u1'); assert.equal(t1.taille, 64);
    s.follow(U(3));
    e.envoyer({ type: 'fini', id: 'u1' });
    const t2 = await e.attendre((o) => o.type === 'tour'); assert.equal(t2.id, 'u3', 'l\'abonné (96×96) passe avant'); assert.equal(t2.taille, 96);
    assert.notEqual(t2.theme, t1.theme, 'le fond change à chaque tour');
    e.envoyer({ type: 'fini', id: 'u3' });
    assert.equal((await e.attendre((o) => o.type === 'tour')).id, 'u2');
    e.envoyer({ type: 'fini', id: 'u2' });
    await e.attendre((o) => o.type === 'attente');
  } finally { e.ws.close(); await s.arreter(); }
});
test('cadeaux cumulés par personne : 10 + 20 pièces = 128×128', async () => {
  const s = creerServeur(base()); await s.demarrer();
  try {
    s.cadeau(U(9), 10); assert.equal(s.file.trouver('u9').taille, 96);
    s.cadeau(U(9), 20); assert.equal(s.file.trouver('u9').taille, 128);
    s.cadeau(U(9), 70); assert.equal(s.file.trouver('u9').taille, 200);
  } finally { await s.arreter(); }
});
test('réglages : un palier d\'abonnement égal au commentaire supprime l\'avantage', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kpr-'));
  fs.writeFileSync(path.join(dossier, 'reglages.txt'), 'taille_commentaire=64\ntaille_abonnement=64\n');
  const s2 = creerServeur(base({ dossier })); await s2.demarrer();
  try { s2.follow(U(5)); assert.equal(s2.file.trouver('u5').taille, 64); } finally { await s2.arreter(); }
});
test('authenticité : la démo est refusée pendant un vrai live, aucun faux spectateur', async () => {
  const logs = []; const s = creerServeur(base({ log: (m) => logs.push(m) })); await s.demarrer();
  try {
    s.regie('demo'); await new Promise((r) => setTimeout(r, 1200));
    assert.equal(s.file.total, 0); assert.ok(logs.some((l) => /démo refusée/.test(l)));
  } finally { await s.arreter(); }
});
test('proxy d\'images : refuse les adresses qui ne sont pas chez TikTok', async () => {
  const s = creerServeur(base()); const port = await s.demarrer();
  try {
    const code = await new Promise((ok) => http.get(`http://127.0.0.1:${port}/img?u=${encodeURIComponent('http://127.0.0.1:1/x.jpg')}`, (r) => { r.resume(); ok(r.statusCode); }));
    assert.ok(code >= 400, 'code ' + code);
  } finally { await s.arreter(); }
});
