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
  const d96 = fs.mkdtempSync(path.join(os.tmpdir(), 'kp96-')); fs.writeFileSync(path.join(d96, 'reglages.txt'), 'taille_abonnement=96\n');
  const s = creerServeur(base({ dossier: d96 })); const port = await s.demarrer(); const e = ecran(port);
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
    s.cadeau(U(9), 1); assert.equal(s.file.trouver('u9').taille, 80);
    s.cadeau(U(9), 9); assert.equal(s.file.trouver('u9').taille, 96);
    s.cadeau(U(9), 20); assert.equal(s.file.trouver('u9').taille, 128);
    s.cadeau(U(9), 170); assert.equal(s.file.trouver('u9').taille, 200);
  } finally { await s.arreter(); }
});
test('par défaut, s\'abonner ne donne rien à l\'écran (ni place ni taille) : juste un merci', async () => {
  const s2 = creerServeur(base()); await s2.demarrer();
  try {
    s2.follow(U(5)); assert.equal(s2.file.trouver('u5'), null, 'pas de place dans la file contre un abonnement');
    s2.chat(U(5), 'hello'); assert.equal(s2.file.trouver('u5').taille, 64);
    s2.follow(U(5)); assert.equal(s2.file.trouver('u5').taille, 64);
    assert.equal(s2.reglages().afficherCadeaux, false); assert.equal(s2.reglages().rediff, false);
  } finally { await s2.arreter(); }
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

test('réglages : liste de cadeaux personnalisée et ancien format', () => {
  const { lireReglages } = require('../server');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kpl-')), f = path.join(d, 'reglages.txt');
  fs.writeFileSync(f, 'cadeaux=5:64, 50:200\n'); assert.deepEqual(lireReglages(f).paliers.cadeaux, [{ pieces: 5, taille: 64 }, { pieces: 50, taille: 200 }]);
  fs.writeFileSync(f, 'cadeau_128=20\ncadeau_200=90\n'); assert.deepEqual(lireReglages(f).paliers.cadeaux, [{ pieces: 20, taille: 128 }, { pieces: 90, taille: 200 }]);
});
test('régie : ajout et retrait d\'un MP3, réglage du volume écrit dans reglages.txt, refusée depuis Internet', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kpm-')); fs.writeFileSync(path.join(dossier, 'reglages.txt'), 'volume_musique=60\n');
  const s = creerServeur(base({ dossier })); const port = await s.demarrer();
  const req = (methode, chemin, corps, entetes = {}) => new Promise((ok) => { const r = http.request({ host: '127.0.0.1', port, path: chemin, method: methode, headers: entetes },
    (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => ok({ code: res.statusCode, t })); }); if (corps) r.write(corps); r.end(); });
  try {
    assert.equal((await req('POST', '/api/musique?nom=' + encodeURIComponent('Mon morceau.mp3'), Buffer.alloc(1000, 1))).code, 200);
    assert.ok(fs.existsSync(path.join(dossier, 'musique', 'Mon morceau.mp3')));
    assert.equal((await req('POST', '/api/musique?nom=virus.exe', Buffer.alloc(10, 1))).code, 400);
    assert.equal((await req('POST', '/api/musique?nom=../../x.mp3', Buffer.alloc(10, 1))).code, 200);
    assert.ok(fs.existsSync(path.join(dossier, 'musique', 'x.mp3')), 'le nom est réduit au seul fichier, dans musique/');
    const st = JSON.parse((await req('GET', '/api/statut')).t); assert.deepEqual(st.musique.pistes, ['Mon morceau.mp3', 'x.mp3']);
    assert.equal((await req('POST', '/api/reglage', JSON.stringify({ cle: 'volume_musique', valeur: 35 }))).code, 200);
    assert.match(fs.readFileSync(path.join(dossier, 'reglages.txt'), 'utf8'), /volume_musique=35/);
    assert.equal((await req('DELETE', '/api/musique?nom=x.mp3')).code, 200); assert.ok(!fs.existsSync(path.join(dossier, 'musique', 'x.mp3')));
    assert.equal((await req('GET', '/api/statut', null, { 'cf-ray': 'abc' })).code, 403);
    assert.equal((await req('GET', '/regie', null, { 'cf-ray': 'abc' })).code, 403);
  } finally { await s.arreter(); }
});

test('photos de profil : jamais de .heic, essais dans l\'ordre, téléchargée dès l\'entrée dans la file', async () => {
  const png = require('./png'), demandes = [];
  const chercherImage = async (src) => { demandes.push(src); return /bon/.test(src) ? { type: 'image/png', data: png() } : null; };
  const s = creerServeur({ ...base(), chercherImage }); const port = await s.demarrer();
  try {
    const u = s.toUser({ uniqueId: 'lea_42', nickname: 'Léa', avatarLarge: { urlList: [
      'https://p16-sign-va.tiktokcdn.com/a~tplv-tiktokx-cropcenter:1080:1080.heic',
      'https://p16-sign-va.tiktokcdn.com/mauvais~tplv-tiktokx-cropcenter:1080:1080.jpeg',
      'https://p77-sign-va.tiktokcdn.com/bon~tplv-tiktokx-cropcenter:1080:1080.webp'] } });
    assert.ok(u.avatar.startsWith('/img?'));
    assert.ok(!decodeURIComponent(u.avatar).includes('.heic'), 'heic écarté');
    assert.match(decodeURIComponent(u.avatar), /mauvais.*bon/, 'jpeg d\'abord, puis webp');
    s.chat(u, 'salut'); await new Promise((r) => setTimeout(r, 50));
    assert.equal(demandes.length, 2, 'préchargée dès le commentaire');
    const r = await new Promise((ok) => http.get(`http://127.0.0.1:${port}${u.avatar}`, (x) => { const b = []; x.on('data', (c) => b.push(c)); x.on('end', () => ok({ code: x.statusCode, type: x.headers['content-type'], n: Buffer.concat(b).length })); }));
    assert.equal(r.code, 200); assert.equal(r.type, 'image/png'); assert.ok(r.n > 60);
    assert.equal(demandes.length, 2, 'servie depuis le cache');
  } finally { await s.arreter(); }
});

test('régie : retirer une personne de la file, turbo quand la file est longue', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kpt-')); fs.writeFileSync(path.join(dossier, 'reglages.txt'), 'turbo=oui\n');
  const s = creerServeur(base({ dossier })); const port = await s.demarrer();
  const req = (m, chemin, corps) => new Promise((ok) => { const r = http.request({ host: '127.0.0.1', port, path: chemin, method: m, headers: { 'Content-Type': 'application/json' } }, (x) => { const b = []; x.on('data', (c) => b.push(c)); x.on('end', () => ok({ code: x.statusCode, j: JSON.parse(Buffer.concat(b) || '{}') })); }); r.end(corps ? JSON.stringify(corps) : undefined); });
  try {
    for (let i = 0; i < 8; i++) s.chat({ id: 'u' + i, name: 'U' + i, avatar: null }, 'x');
    assert.equal(s.file.total, 8);
    assert.equal((await req('POST', '/api/action', { action: 'retirer', id: 'u3' })).code, 200);
    assert.equal(s.file.total, 7); assert.equal(s.file.trouver('u3'), null);
    assert.equal((await req('POST', '/api/action', { action: 'retirer', id: 'u3' })).code, 404);
    assert.equal((await req('GET', '/api/statut')).j.turbo, true);
    assert.equal((await req('POST', '/api/reglage', { cle: 'turbo', valeur: false })).code, 200);
    assert.match(fs.readFileSync(path.join(dossier, 'reglages.txt'), 'utf8'), /turbo=non/);
    for (const [cle, valeur, re] of [['webcam', false, /webcam=non/], ['mascotte', false, /mascotte=non/], ['afficher_cadeaux', true, /afficher_cadeaux=oui/], ['taille_abonnement', 96, /taille_abonnement=96/], ['taille_abonnement', 'x', /taille_abonnement=64/]]) {
      assert.equal((await req('POST', '/api/reglage', { cle, valeur })).code, 200); assert.match(fs.readFileSync(path.join(dossier, 'reglages.txt'), 'utf8'), re);
    }
    const txt = fs.readFileSync(path.join(dossier, 'reglages.txt'), 'utf8'); assert.equal(txt.split(/\r?\n/).filter((l) => /=/.test(l)).length, 5, 'une ligne par réglage : ' + JSON.stringify(txt));
    const st = (await req('GET', '/api/statut')).j; assert.equal(st.webcam, false); assert.equal(st.mascotte, false); assert.equal(st.afficherCadeaux, true);
  } finally { await s.arreter(); }
});

test('rediffusion : file vide, la photo d\'un spectateur déjà passé est retranchée ; un commentaire reprend la main', async () => {
  const WebSocket = require('ws');
  const dr = fs.mkdtempSync(path.join(os.tmpdir(), 'kprd-')); fs.writeFileSync(path.join(dr, 'reglages.txt'), 'rediffusion=oui\n');
  const s = creerServeur(base({ rediffMs: 60, dossier: dr })); const port = await s.demarrer();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/`); const recus = [];
  ws.on('message', (b) => { const m = JSON.parse(b); recus.push(m); if (m.type === 'tour') setTimeout(() => ws.send(JSON.stringify({ type: 'fini', id: m.id })), 20); });
  await new Promise((r) => ws.on('open', r)); ws.send(JSON.stringify({ type: 'pret' }));
  const attendre = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f()); };
  try {
    s.chat({ id: 'ana', name: 'Ana', avatar: null }, 'x');
    await attendre(() => recus.some((m) => m.type === 'tour' && m.pourquoi === 'rediff' && m.name === 'Ana'));
    s.chat({ id: 'ana', name: 'Ana', avatar: null }, 'encore');   // file vide : repasse tout de suite en commentant
    await attendre(() => recus.filter((m) => m.type === 'tour' && m.pourquoi === 'commentaire').length >= 2);
  } finally { ws.close(); await s.arreter(); }
});
test('rétention : « devine qui » avant la révélation, place dans la file, 2e passage', async () => {
  const s = creerServeur(base({ rejouerMs: 0 })); const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; await e.attendre((o) => o.type === 'etat');
    assert.equal(s.devine('c\'est Léa_Martin !', 'lea martin'), true); assert.equal(s.devine('trop beau', 'Lea'), false); assert.equal(s.devine('salut sam', 'Sam'), true);
    assert.equal(s.devine('coucou', 'anonyme'), false);
    s.chat({ id: 'a', name: 'Alice', avatar: null }, 'hello');
    e.envoyer({ type: 'pret' });
    const t1 = await e.attendre((o) => o.type === 'tour'); assert.equal(t1.id, 'a'); assert.equal(t1.passage, 1);
    s.chat({ id: 'b', name: 'Bob', avatar: null }, 'c\'est alice');
    assert.match((await e.attendre((o) => o.type === 'notif' && /deviné/.test(o.texte))).texte, /Bob a deviné/);
    s.chat({ id: 'a', name: 'Alice', avatar: null }, 'alice');   // la personne en cours ne compte pas
    e.envoyer({ type: 'revele', id: 'a' });
    await new Promise((r) => setTimeout(r, 50));
    s.chat({ id: 'c', name: 'Cleo', avatar: null }, 'alice !');   // après la révélation : trop tard
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(e.recus.filter((o) => o.type === 'notif' && /deviné/.test(o.texte)).length, 0);
    e.envoyer({ type: 'fini', id: 'a' });
    assert.equal((await e.attendre((o) => o.type === 'tour')).id, 'b'); e.envoyer({ type: 'fini', id: 'b' });
    // Alice a recommenté pendant son tour (file courte : elle peut repasser) : elle revient avant Cleo, en 2e passage
    const t3 = await e.attendre((o) => o.type === 'tour'); assert.equal(t3.id, 'a'); assert.equal(t3.passage, 2, 'Alice repasse : 2e passage'); e.envoyer({ type: 'fini', id: 'a' });
    assert.equal((await e.attendre((o) => o.type === 'tour')).id, 'c'); e.envoyer({ type: 'fini', id: 'c' });
    await e.attendre((o) => o.type === 'attente');
  } finally { e.ws.close(); await s.arreter(); }
});

test('jauge des taps : pleine → méga bloc, le prochain bloc passe en grand', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kpj-')); fs.writeFileSync(path.join(d, 'reglages.txt'), 'jauge_likes=100\ntaille_mega_bloc=128\nvote_decor=0\n');
  const s = creerServeur(base({ dossier: d })); const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; const etat = await e.attendre((o) => o.type === 'etat'); assert.equal(etat.jauge.seuil, 100);
    s.like(U(9), 60); assert.equal(s.jauge().likes, 60); assert.equal(s.jauge().feu, false);
    s.like(U(9), 50);
    const f = await e.attendre((o) => o.type === 'feu'); assert.equal(f.taille, 128); assert.equal(s.jauge().feu, true); assert.equal(s.jauge().likes, 0);
    s.like(U(9), 500); assert.equal(s.jauge().likes, 100, 'méga bloc déjà en attente : la jauge reste pleine');
    s.chat(U(1), 'salut'); e.envoyer({ type: 'pret' });
    const t = await e.attendre((o) => o.type === 'tour'); assert.equal(t.taille, 128); assert.equal(t.feu, true);
    assert.equal(s.jauge().feu, false);
    e.envoyer({ type: 'fini', id: 'u1' }); s.chat(U(2), 'yo');
    const t2 = await e.attendre((o) => o.type === 'tour'); assert.equal(t2.taille, 64); assert.equal(t2.feu, false);
  } finally { e.ws.close(); await s.arreter(); }
});

test('vote du décor, top détectives, « place ? » avec attente estimée, partage', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kpv-')); fs.writeFileSync(path.join(d, 'reglages.txt'), 'vote_decor=1\n');
  const s = creerServeur(base({ dossier: d, voteMs: 200, rejouerMs: 0 })); const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.ouvert; await e.attendre((o) => o.type === 'etat');
    s.chat(U(1), 'salut'); e.envoyer({ type: 'pret' });
    const t1 = await e.attendre((o) => o.type === 'tour'); await e.attendre((o) => o.type === 'vote');
    s.chat(U(2), '2'); s.chat(U(3), '2 !'); s.chat(U(4), '3'); s.chat(U(2), '3');   // un seul vote par personne
    const fin = await e.attendre((o) => o.type === 'vote_fin', 2000); assert.deepEqual(fin.compte, [0, 2, 1]); assert.equal(fin.gagnant, 1);
    s.chat(U(5), 'viewer1'); s.chat(U(6), 'Viewer1');
    const top = await e.attendre((o) => o.type === 'top' && o.liste.length === 2); assert.equal(top.liste[0].n, 1);
    s.chat(U(4), 'place ?');
    assert.match((await e.attendre((o) => o.type === 'notif' && /Viewer4 : tu es n°/.test(o.texte))).texte, /n°3 · ~\d+ (s|min)/);
    assert.match(s.attenteTxt(1), /^~\d+ s$/); assert.match(s.attenteTxt(30), /^~\d+ min$/);
    e.envoyer({ type: 'fini', id: t1.id });
    const t2 = await e.attendre((o) => o.type === 'tour'); assert.equal(t2.theme, fin.choix[1], "le décor voté est joué"); assert.equal(new Set(fin.choix).size, 3); assert.ok(!fin.choix.includes(t1.theme));
    assert.equal(s.partage(U(7)), true); assert.equal(s.partage(U(8)), false, 'un merci au plus toutes les 5 s');
    assert.match((await e.attendre((o) => o.type === 'notif' && /partage/.test(o.texte))).texte, /Viewer7 partage le live/);
  } finally { e.ws.close(); await s.arreter(); }
});

test('matière choisie dans le chat, finales variées, photo cachée, grande fusion', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kpf-')); fs.writeFileSync(path.join(d, 'reglages.txt'), 'vote_decor=0\ngrande_fusion=9\n');
  const s = creerServeur(base({ dossier: d, rejouerMs: 0 })); const port = await s.demarrer(); const e = ecran(port);
  try {
    await e.attendre((o) => o.type === 'etat'); e.envoyer({ type: 'pret' });
    const finales = new Set();
    for (let i = 1; i <= 9; i++) {
      s.chat(U(i), i === 2 ? 'Jade stp' : 'moi'); if (i === 1) await e.attendre((o) => o.type === 'doigt');
      const t = await e.attendre((o) => o.type === 'tour'); assert.equal(t.id, U(i).id); finales.add(t.finale);
      assert.equal(t.acier, i > 8 ? 1 : 0, 'le sabre passe au jade après 8 découpes');
      if (i === 2) { assert.equal(t.matiere, 'jade'); assert.equal(t.choisie, true); }
      if (i === 3) { assert.equal(s.masquer(), true); const m = await e.attendre((o) => o.type === 'masquer'); assert.equal(m.id, U(3).id); assert.equal(s.courant().avatar, null); assert.equal(s.courant().name, 'anonyme'); }
      assert.ok(s.consignes().length >= 1); e.envoyer({ type: 'fini', id: t.id });
    }
    assert.equal(finales.size, 5);
    const f = await e.attendre((o) => o.type === 'tour'); assert.equal(f.pourquoi, 'fusion'); assert.equal(f.gens.length, 9); assert.equal(f.cases, 3); assert.equal(f.gens.find((g) => g.id === U(3).id).avatar, null);
    // la photo cachée le reste au prochain live (liste enregistrée)
    assert.equal(s.toUser({ uniqueId: U(3).id, nickname: 'x' }).name, 'anonyme');
  } finally { e.fermer && e.fermer(); await s.arreter(); }
});

test('ceintures : la fidélité est retenue d\'un live à l\'autre, sans aucun nom ni identifiant en clair', async () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { creerServeur } = require('../server');
  const donnees = fs.mkdtempSync(path.join(os.tmpdir(), 'ceint-')), op = { port: 0, demo: false, live: false, log: () => {}, donnees };
  const a = creerServeur(op); await a.demarrer();
  assert.equal(a.ceinture('lea').nom, 'BLANCHE'); a.ceinture('lea', true); assert.deepEqual([a.ceinture('lea').nom, a.ceinture('lea').neuf], ['JAUNE', true]); a.ceinture('lea', true);
  a.follow({ id: 'tom', name: 'Tom', avatar: null }); assert.equal(a.ceinture('tom').n, 1);   // s'abonner ne fait pas monter
  await a.arreter();
  const brut = fs.readFileSync(path.join(donnees, 'ceintures.json'), 'utf8'); assert.ok(!/lea|tom/i.test(brut));
  const b = creerServeur(op); await b.demarrer(); assert.equal(b.ceinture('lea').n, 3); assert.equal(b.ceinture('lea').neuf, false); await b.arreter();
});

test('objectif : vrai total du compte, compteur seulement (rien si le total est inconnu)', async () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { creerServeur } = require('../server');
  const s = creerServeur({ port: 0, demo: false, live: false, log: () => {}, donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'obj-')) }); await s.demarrer();
  s.nouvelAbonne(); assert.equal(s.bilan().abonnes, null); assert.equal(s.bilan().nouveaux, 1);
  s.poserAbonnes('9899'); s.nouvelAbonne(); assert.equal(s.bilan().abonnes, 9900); s.nouvelAbonne(9950); assert.equal(s.bilan().abonnes, 9950); assert.equal(s.bilan().objectif, 10000); s.moment('Méga bloc'); assert.match(s.bilan().moments[0].t, /^00:00:0\d$/);
  s.poserAbonnes(undefined); assert.equal(s.bilan().abonnes, 9950); await s.arreter();
});
