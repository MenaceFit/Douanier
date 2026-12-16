// Test 5 — Serveur : séquence WebSocket pret -> visiteur -> fini -> visiteur (préparé à l'avance), compteurs gardés sur
// le disque, remise à zéro du jour à minuit (horloge simulée), sujet grave, filtre, cadeaux, likes, démarrage réel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const WebSocket = require('ws');
const { creerServeur } = require('../server');

const dossierTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'poste-'));
const U = (i, nom) => ({ id: 'u' + i, name: nom || 'Visiteur' + i, avatar: null });
// faux écran : reçoit les messages, répond « pret » / « fini » à la demande
function ecran(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`), recus = [], attentes = [];
  ws.on('message', m => { const o = JSON.parse(m); recus.push(o); for (const a of [...attentes]) if (a.f(o)) { attentes.splice(attentes.indexOf(a), 1); a.ok(o); } });
  const attendre = (f, ms = 5000) => { const d = recus.find(f); if (d) { recus.splice(recus.indexOf(d), 1); return Promise.resolve(d); }
    return new Promise((ok, ko) => { const a = { f, ok: o => { recus.splice(recus.indexOf(o), 1); clearTimeout(t); ok(o); } }; attentes.push(a);
      const t = setTimeout(() => { attentes.splice(attentes.indexOf(a), 1); ko(new Error('pas reçu à temps')); }, ms); }); };
  return { ws, recus, attendre, envoyer: o => ws.send(JSON.stringify(o)), ouvert: new Promise(r => ws.on('open', r)), fermer: () => ws.close() };
}
// banque de voix vide : ces tests vérifient le moteur local (les phrases ElevenLabs reçues sont testées dans banque.test.js)
const { Banque } = require('../lib/banque');
const banqueVide = () => new Banque({ dossier: require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'pnd-bq-')) });
const base = extra => ({ port: 0, live: false, voix: false, sansMusique: true, client: null, log: () => {}, graine: 11, attentePretMs: 400, banque: banqueVide(), reglagesForces: { placesAbo: 20 }, ...extra });

test('séquence pret -> visiteur -> fini -> visiteur préparé à l\'avance, compteurs gardés sur le disque', async () => {
  const donnees = dossierTemp(); let s = creerServeur(base({ donnees }));
  const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert;
    const etat = await e.attendre(o => o.type === 'etat');
    assert.equal(etat.numero, 1); assert.equal(etat.villageois, 0); assert.equal(etat.refoules, 0);
    assert.equal(etat.panneau, undefined, 'plus de panneau des cadeaux : LIVE Studio les affiche'); assert.equal(etat.abonnement, 20);
    s.chat(U(1, 'Inès'), 'je veux voir la neige ❄️');
    s.chat(U(2, 'Karim'), 'je viens manger des bûches');
    s.chat(U(3, 'Lou'), 'pour mes enfants');
    assert.equal(s.file.total, 3);
    e.envoyer({ type: 'pret' });
    const v1 = await e.attendre(o => o.type === 'visiteur');
    assert.equal(v1.num, 1); assert.equal(v1.pseudo, 'Inès'); assert.equal(v1.raison, 'je veux voir la neige ❄️');
    assert.ok(['admis', 'refoule'].includes(v1.verdict)); assert.ok(v1.poste.length <= 26); assert.ok(v1.replique.length <= 70);
    assert.ok(['voiturette', 'traineau', 'motoneige'].includes(v1.vehicule)); assert.ok(v1.teinte >= 0 && v1.teinte < 6);
    const f1 = await e.attendre(o => o.type === 'file' && o.total === 2 && o.visibles[0].name === 'Karim');
    assert.deepEqual(f1.visibles.map(x => x.name), ['Karim', 'Lou']); assert.equal(f1.total, 2);
    assert.ok(s.file.items[0].prep, 'le visiteur suivant est en préparation pendant que le courant passe');
    await new Promise(r => setTimeout(r, 50));
    const t = Date.now(); e.envoyer({ type: 'fini', jid: v1.jid });
    const v2 = await e.attendre(o => o.type === 'visiteur');
    assert.ok(Date.now() - t < 300, `visiteur suivant envoyé en ${Date.now() - t} ms`);
    assert.equal(v2.num, 2); assert.equal(v2.pseudo, 'Karim');
    e.envoyer({ type: 'fini', jid: v2.jid }); const v3 = await e.attendre(o => o.type === 'visiteur');
    e.envoyer({ type: 'fini', jid: v3.jid });
    const adm = [v1, v2, v3].filter(v => v.verdict === 'admis').length;
    assert.deepEqual(v3.compteurs, { villageois: adm, refoules: 3 - adm, numero: 4 });
    const disque = JSON.parse(fs.readFileSync(path.join(donnees, 'compteurs.json'), 'utf8'));
    assert.deepEqual(disque, { numero: 4, villageois: adm, refoules: 3 - adm });
  } finally { e.fermer(); await s.arreter(); }
  // relance : les compteurs reprennent là où ils étaient
  s = creerServeur(base({ donnees })); const port2 = await s.demarrer(); const e2 = ecran(port2);
  try { await e2.ouvert; const etat = await e2.attendre(o => o.type === 'etat'); assert.equal(etat.numero, 4); assert.equal(etat.villageois + etat.refoules, 3); }
  finally { e2.fermer(); await s.arreter(); }
});

test('visiteur pas prêt à temps (Claude bloqué) : la page attend 1,5 s au plus, puis moteur local', async () => {
  const bloque = { beta: { messages: { parse: () => new Promise(() => {}) } } };   // Claude ne répond jamais
  const s = creerServeur(base({ donnees: dossierTemp(), client: bloque, claudeDelaiMs: 60000, attentePretMs: 1500 }));
  const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; s.chat(U(1), 'je veux voir les rennes');
    const t = Date.now(); e.envoyer({ type: 'pret' });
    const v = await e.attendre(o => o.type === 'visiteur', 4000);
    const d = Date.now() - t;
    assert.equal(v.source, 'local'); assert.ok(d >= 1400 && d < 2500, `${d} ms`);
  } finally { e.fermer(); await s.arreter(); }
});

test('minuit (horloge simulée) : effets, généreux et lutins du jour remis à zéro ; numéro et villageois gardés', async () => {
  let decalage = 0; const horloge = () => Date.now() + decalage, donnees = dossierTemp();
  const s = creerServeur(base({ donnees, horloge }));
  await s.demarrer();
  try {
    await s.cadeau(U(1, 'Maëlys'), { pieces: 1000 });   // lutin en chef
    await s.cadeau(U(2, 'Rayan'), { pieces: 5 });
    await s.cadeau(U(2, 'Rayan'), { pieces: 150 });     // avalanche
    const c = s.compteurs;
    c.numeroSuivant(); c.verdict('admis');
    assert.deepEqual(c.effets(), { lutin_chef: 1, plus_1: 0, en_tete: 0, plus_5: 1, avalanche: 1 });
    assert.deepEqual(c.top().map(g => [g.name, g.pieces]), [['Maëlys', 1000], ['Rayan', 155]]);
    assert.equal(c.chef().name, 'Maëlys');
    const minuit = new Date(horloge()); minuit.setHours(24, 0, 5, 0); decalage = minuit.getTime() - Date.now();
    assert.equal(c.verifierMinuit(), true);
    assert.deepEqual(c.effets(), { lutin_chef: 0, plus_1: 0, en_tete: 0, plus_5: 0, avalanche: 0 });
    assert.deepEqual(c.top(), []);
    assert.equal(c.chef().name, 'Maëlys');           // le lutin en chef garde son rôle ; son temps du jour repart de minuit
    assert.ok(c.meilleur().ms < 60000);
    assert.deepEqual(c.compteurs(), { numero: 2, villageois: 1, refoules: 0 });
    const jour = JSON.parse(fs.readFileSync(path.join(donnees, 'jour.json'), 'utf8'));
    assert.equal(jour.effets.avalanche, 0);
  } finally { await s.arreter(); }
});

test('meilleur lutin = plus long temps cumulé comme lutin en chef dans la journée', async () => {
  let decalage = 0; const horloge = () => Date.now() + decalage;
  const s = creerServeur(base({ donnees: dossierTemp(), horloge }));
  await s.demarrer();
  try {
    await s.cadeau(U(1, 'Anaïs'), { pieces: 1000 }); decalage += 20 * 60000;
    await s.cadeau(U(2, 'Bilal'), { pieces: 1000 }); decalage += 5 * 60000;
    assert.equal(s.compteurs.meilleur().name, 'Anaïs');
    decalage += 20 * 60000;
    assert.equal(s.compteurs.meilleur().name, 'Bilal');
  } finally { await s.arreter(); }
});

test('commentaires : filtre, 2 à 120 caractères, une place par personne, sujet grave = ADMIS + 3114', async () => {
  const s = creerServeur(base({ donnees: dossierTemp() }));
  const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert;
    assert.equal(s.chat(U(1), 'espèce de connard'), null);
    assert.equal(s.chat(U(2), 'a'), null);
    assert.equal(s.chat(U(3), 'x'.repeat(121)), null);
    assert.ok(s.chat(U(4), 'pique-nique dans la neige'));
    assert.ok(s.chat(U(5), 'je veux mourir'));
    assert.ok(s.chat(U(4), 'finalement je viens pour le chocolat'));
    assert.equal(s.file.total, 2); assert.equal(s.file.trouver('u4').raison, 'finalement je viens pour le chocolat');
    s.file.avancer('u5', 'en_tete');
    e.envoyer({ type: 'pret' });
    const v = await e.attendre(o => o.type === 'visiteur');
    assert.equal(v.pseudo, 'Visiteur5'); assert.equal(v.grave, true); assert.equal(v.verdict, 'admis'); assert.equal(v.chute, 'Bienvenue !');
  } finally { e.fermer(); await s.arreter(); }
});

test('cadeaux, likes, abonnements, mots-clés : messages vers la page', async () => {
  const s = creerServeur(base({ donnees: dossierTemp() }));
  const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    for (let i = 1; i <= 8; i++) s.chat(U(i), 'raison numéro ' + i);
    await s.cadeau(U(8), { nom: 'Rose', pieces: 1 });
    const c = await e.attendre(o => o.type === 'effet' && o.effet === 'cadeau');
    assert.equal(c.cle, 'plus_1'); assert.equal(c.compte, 1);
    assert.equal(s.file.position('u8'), 7);
    await s.cadeau(U(99), { pieces: 40 });   // hors file : jeton
    s.chat(U(99), 'me voilà');
    assert.equal(s.file.position('u99'), 1);
    await s.cadeau(U(3), { pieces: 300 });
    await e.attendre(o => o.type === 'effet' && o.effet === 'avalanche');
    await s.cadeau(U(4, 'Chef'), { pieces: 2000 });
    const r = await e.attendre(o => o.type === 'role'); assert.equal(r.chef.name, 'Chef'); assert.equal(r.annonce, true);
    s.like(5, 9990); s.like(20, 10010);
    const nm = await e.attendre(o => o.type === 'effet' && o.effet === 'nuit_magique'); assert.equal(nm.ms, 20000);
    const l = await e.attendre(o => o.type === 'likes' && o.total === 10010); assert.equal(l.objectif, 20000);
    s.follow(U(50, 'Zoé')); const n = await e.attendre(o => o.type === 'notif'); assert.equal(n.texte, 'Zoé rejoint le village ! ❤'); assert.equal(n.places, 20);
    s.chat(U(60), 'HO HO HO'); const m = await e.attendre(o => o.type === 'effet' && o.effet === 'mot_cle'); assert.equal(m.mot, 'danse');
    assert.ok(s.file.trouver('u60'), 'le commentaire entre aussi dans la file');
    // entre deux visiteurs : annonces du Père Noël (nuit magique, nouveau lutin en chef)
    e.envoyer({ type: 'pret' });
    const a1 = await e.attendre(o => o.type === 'parle'); assert.equal(a1.attendre, true); e.envoyer({ type: 'fini', jid: a1.jid });
    const a2 = await e.attendre(o => o.type === 'parle'); assert.match(a2.texte, /Nouveau lutin en chef : @Chef/); e.envoyer({ type: 'fini', jid: a2.jid });
    await e.attendre(o => o.type === 'visiteur');
  } finally { e.fermer(); await s.arreter(); }
});

test('abonnement : +20 places une seule fois par jour, annonce de la place, verdict inchangé', async () => {
  const s = creerServeur(base({ donnees: dossierTemp() }));
  const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; await e.attendre(o => o.type === 'etat');
    for (let i = 1; i <= 30; i++) s.chat(U(i), 'raison numéro ' + i);
    const v = s.file.trouver('u28').verdict;
    s.follow(U(28, 'Nina'));
    const n = await e.attendre(o => o.type === 'notif'); assert.equal(n.places, 20);
    const pl = await e.attendre(o => o.type === 'place' && o.name === 'Nina'); assert.equal(pl.position, 8); assert.equal(pl.cadeau, true);
    assert.equal(s.file.position('u28'), 8); assert.equal(s.file.trouver('u28').verdict, v);
    s.follow(U(28, 'Nina'));   // désabonné puis réabonné : rien de plus
    const n2 = await e.attendre(o => o.type === 'notif'); assert.equal(n2.places, 0); assert.equal(s.file.position('u28'), 8);
  } finally { e.fermer(); await s.arreter(); }
});

test('démarrage réel : node server.js --demo répond (page, three.js local, WebSocket, visiteurs)', async () => {
  const donnees = dossierTemp();
  const p = spawn(process.execPath, ['server.js', '--demo'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: '0', SANS_VOIX: '1', SANS_IA: '1', DONNEES_DIR: donnees, DEMO_RYTHME: '1' } });
  let sortie = ''; p.stdout.on('data', d => sortie += d); p.stderr.on('data', d => sortie += d);
  try {
    const port = await new Promise((ok, ko) => { const t = setInterval(() => { const m = sortie.match(/localhost:(\d+)/); if (m) { clearInterval(t); ok(+m[1]); } }, 50); setTimeout(() => { clearInterval(t); ko(new Error(sortie)); }, 8000); });
    const r = await fetch(`http://127.0.0.1:${port}/vendor/three/build/three.module.js`); assert.equal(r.status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/vendor/three/../../package.json`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/img?u=${encodeURIComponent('https://exemple.com/a.png')}`)).status, 404);
    const e = ecran(port); await e.ouvert;
    const etat = await e.attendre(o => o.type === 'etat'); assert.equal(etat.demo, true); assert.equal(etat.numero, 698);
    e.envoyer({ type: 'pret' });
    const v = await e.attendre(o => o.type === 'visiteur', 6000); assert.equal(v.num, 698);
    e.fermer();
  } finally { p.kill(); }
});

test('authenticité : pas de fausse démo pendant un vrai live, bonus d\'abonnement coupé par défaut, mention IA à l\'écran', async () => {
  const logs = [];
  const s = creerServeur(base({ donnees: dossierTemp(), reglagesForces: {}, log: (t) => logs.push(String(t)) }));
  await s.demarrer();
  try {
    s.regie('demo');
    assert.ok(logs.some((t) => /démo refusée pendant un vrai live/.test(t)), 'la régie refuse la démo hors mode démo');
    for (let i = 1; i <= 3; i++) s.chat(U(i), 'raison ' + i);
    await new Promise((r) => setTimeout(r, 1500));
    assert.ok(!s.file.trouver('demo-0') && !s.file.trouver('demo-1'), 'aucun faux visiteur dans la file');
    assert.equal(s.reglages().placesAbo, 0, 'bonus d\'abonnement à 0 par défaut');
  } finally { await s.arreter(); }
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.match(html, /id="mention-ia"[^>]*>[^<]*générées par IA/);
});
