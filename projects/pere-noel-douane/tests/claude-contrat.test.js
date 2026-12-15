// Test 4 — Contrat Claude, contre un faux serveur HTTP (aucune clé, aucun réseau) :
// clé en x-api-key ou en Authorization Bearer ; requête conforme (modèle, effort bas, repli serveur, sortie structurée) ;
// 401 / 404 / délai dépassé / refus / sortie invalide -> erreur, et le serveur du live répond alors avec le moteur local.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const claude = require('../lib/claude');
const { CHUTES } = require('../lib/verdicts');

// faux serveur Messages : `reponse(req, body)` renvoie {status, json, delai}
function fauxServeur(reponse) {
  const vus = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', d => b += d);
    req.on('end', () => {
      const body = b ? JSON.parse(b) : {}; vus.push({ url: req.url, headers: req.headers, body });
      const r = reponse(req, body);
      const fin = () => { if (res.destroyed) return; res.writeHead(r.status || 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(r.json)); };
      r.delai ? setTimeout(fin, r.delai) : fin();
    });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, vus, url: `http://127.0.0.1:${srv.address().port}` })));
}
const message = (sortie, stop = 'end_turn') => ({ id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: stop, stop_sequence: null,
  content: stop === 'refusal' ? [] : [{ type: 'text', text: JSON.stringify(sortie) }], usage: { input_tokens: 10, output_tokens: 10 } });
const BON = { poste: 'Compteur de flocons', replique: 'La neige ? Elle t\'attend depuis octobre.', chute: 'Entre !', grave: false };
const erreur = (status, type) => ({ status, json: { type: 'error', error: { type, message: type } } });
// la clé peut voyager en x-api-key ou en Authorization: Bearer (selon la version du SDK et de l'API) : les deux sont acceptées
const cleRecue = h => h['x-api-key'] || (h.authorization || '').replace(/^Bearer\s+/i, '') || null;
const appel = (client, extra = {}) => claude.ecrireClaude(client, { raison: 'je veux voir la neige ❄️', verdict: 'admis', timeoutMs: 2000, ...extra });

test('clé API (x-api-key ou Authorization: Bearer) : requête conforme et réponse validée', async () => {
  const f = await fauxServeur(() => ({ json: message(BON) }));
  try {
    const r = await appel(claude.makeClient({ apiKey: 'cle-de-test', authToken: null, baseURL: f.url }));
    assert.deepEqual({ poste: r.poste, replique: r.replique, chute: r.chute, verdict: r.verdict, source: r.source }, { poste: BON.poste, replique: BON.replique, chute: 'Entre !', verdict: 'admis', source: 'claude' });
    const v = f.vus[0];
    assert.match(v.url, /\/v1\/messages/);
    assert.equal(cleRecue(v.headers), 'cle-de-test');
    assert.match(v.headers['anthropic-beta'] || '', /server-side-fallback-2026-07-01/);
    assert.equal(v.body.model, 'claude-opus-5-5');
    assert.equal(v.body.fallbacks, 'default');
    assert.equal(v.body.output_config.effort, 'low');
    assert.equal(v.body.output_config.format.type, 'json_schema');
    assert.deepEqual(v.body.output_config.format.schema.properties.chute.enum.sort(), [...CHUTES.admis, ...CHUTES.refoule].sort());
    assert.match(v.body.messages[0].content, /<raison>\nje veux voir la neige ❄️\n<\/raison>/);
    assert.match(v.body.messages[0].content, /Verdict imposé : ADMIS/);
    assert.ok(!('thinking' in v.body) || v.body.thinking.type === 'adaptive');
  } finally { f.srv.close(); }
});

test('clé en Authorization: Bearer (connexion « ant auth login » ou jeton)', async () => {
  const f = await fauxServeur(req => cleRecue(req.headers) === 'jeton-de-test' ? { json: message(BON) } : erreur(401, 'authentication_error'));
  try {
    const r = await appel(claude.makeClient({ apiKey: null, authToken: 'jeton-de-test', baseURL: f.url }));
    assert.equal(r.source, 'claude');
    assert.equal(f.vus[0].headers.authorization, 'Bearer jeton-de-test');
  } finally { f.srv.close(); }
});

test('401, 404, délai dépassé, refus, sortie invalide : erreur (le serveur bascule sur le moteur local)', async () => {
  const cas = [
    [() => erreur(401, 'authentication_error'), e => assert.equal(e.status, 401)],
    [() => erreur(404, 'not_found_error'), e => assert.equal(e.status, 404)],
    [() => ({ json: message(BON), delai: 1500 }), e => assert.match(e.constructor.name + e.message, /timeout|timed out/i), { timeoutMs: 300 }],
    [() => ({ json: message(null, 'refusal') }), e => assert.equal(e.refus, true)],
    [() => ({ json: message({ ...BON, poste: 'Un poste beaucoup trop long pour la carte' }) }), e => assert.match(e.message, /poste trop long/)],
    [() => ({ json: message({ ...BON, chute: 'Dehors !' }) }), e => assert.match(e.message, /hors de la liste/)],
    [() => ({ json: message({ ...BON, replique: 'Une réplique beaucoup trop longue qui ne contient aucune fin de phrase avant soixante-dix caractères au moins' }) }), e => assert.match(e.message, /trop longue/)],
    [() => ({ json: message({ poste: 'x' }) }), e => assert.ok(e)],
    [() => ({ json: message({ ...BON, replique: 'Espèce de connard.' }) }), e => assert.match(e.message, /filtrée/)],
  ];
  for (const [rep, verif, extra] of cas) {
    const f = await fauxServeur(rep);
    try { await assert.rejects(appel(claude.makeClient({ apiKey: 'k', authToken: null, baseURL: f.url }), extra), e => { verif(e); return true; }); }
    finally { f.srv.close(); }
  }
});

test('sujet grave signalé par Claude : ADMIS forcé, chute douce', async () => {
  const f = await fauxServeur(() => ({ json: message({ poste: 'Gardien des confidences', replique: 'Viens au chaud. On peut en parler.', chute: 'Dehors !', grave: true }) }));
  try {
    const r = await appel(claude.makeClient({ apiKey: 'k', authToken: null, baseURL: f.url }), { verdict: 'refoule' });
    assert.equal(r.verdict, 'admis'); assert.equal(r.grave, true); assert.equal(r.chute, 'Bienvenue !');
  } finally { f.srv.close(); }
});

test('serveur du live : 401 -> moteur local, et plus aucun appel à Claude pendant le live', async () => {
  const f = await fauxServeur(() => erreur(401, 'authentication_error'));
  const { creerServeur } = require('../server');
  const s = creerServeur({ port: 0, live: false, voix: false, sansMusique: true, log: () => {}, banque: new (require('../lib/banque').Banque)({ dossier: fs.mkdtempSync(path.join(os.tmpdir(), 'pnd-bq-')) }), donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'pnd-')),
    client: claude.makeClient({ apiKey: 'k', authToken: null, baseURL: f.url }) });
  try {
    await s.demarrer();
    const r1 = await s.preparer({ id: 'a', name: 'a', raison: 'je veux voir la neige', verdict: 'admis' });
    const r2 = await s.preparer({ id: 'b', name: 'b', raison: 'je viens manger', verdict: 'refoule' });
    assert.equal(r1.source, 'local'); assert.equal(r2.source, 'local'); assert.equal(r2.verdict, 'refoule');
    assert.equal(f.vus.length, 1);
  } finally { await s.arreter(); f.srv.close(); }
});

test('serveur du live : Claude trop lent (4 s) -> moteur local', async () => {
  const f = await fauxServeur(() => ({ json: message(BON), delai: 3000 }));
  const { creerServeur } = require('../server');
  const s = creerServeur({ port: 0, live: false, voix: false, sansMusique: true, log: () => {}, banque: new (require('../lib/banque').Banque)({ dossier: fs.mkdtempSync(path.join(os.tmpdir(), 'pnd-bq-')) }), claudeDelaiMs: 400, donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'pnd-')),
    client: claude.makeClient({ apiKey: 'k', authToken: null, baseURL: f.url }) });
  try {
    await s.demarrer(); const t = Date.now();
    const r = await s.preparer({ id: 'a', name: 'a', raison: 'je veux voir la neige', verdict: 'admis' });
    assert.equal(r.source, 'local'); assert.ok(Date.now() - t < 1500);
  } finally { await s.arreter(); f.srv.close(); }
});
