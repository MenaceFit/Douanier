// Test 9 — Voix ElevenLabs : banque de répliques (thème × verdict, jamais de répétition récente, sujet grave), découpe des
// fichiers reçus phrase par phrase (faux bloc synthétique aux bornes connues), branchement dans le serveur (pas d'appel à
// Claude, fichier servi). Dossiers temporaires : rien n'est écrit dans voix_elevenlabs/ du projet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { Banque } = require('../lib/banque');
const { CHUTES, analyser } = require('../lib/verdicts');
const { creerServeur } = require('../server');

const ICI = path.join(__dirname, '..'), REPLIQUES = path.join(ICI, 'voix_elevenlabs', 'repliques.json');
const J = JSON.parse(fs.readFileSync(REPLIQUES, 'utf8'));
function fausseBanque(blocs = null) {   // index.json + fichiers factices pour les blocs choisis (tous par défaut)
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'banque-')); fs.mkdirSync(path.join(d, 'phrases'));
  fs.copyFileSync(REPLIQUES, path.join(d, 'repliques.json'));
  const phrases = {};
  for (const b of J.blocs) if (!blocs || blocs.includes(b.bloc)) for (const p of b.phrases) { fs.writeFileSync(path.join(d, 'phrases', p.id + '.mp3'), 'ID3'); phrases[p.id] = { fichier: `phrases/${p.id}.mp3`, duree: 2.5, bloc: b.bloc }; }
  fs.writeFileSync(path.join(d, 'index.json'), JSON.stringify({ phrases }));
  return d;
}

test('la banque est cohérente : chaque chute appartient au verdict de son bloc, sous-titre = réplique + chute', () => {
  let n = 0;
  for (const b of J.blocs) for (const p of b.phrases) {
    n++;
    if (b.verdict === 'admis' || b.verdict === 'refoule') {
      assert.ok(CHUTES[b.verdict].includes(p.chute), `${p.id} : « ${p.chute} »`);
      assert.equal(`${p.replique} ${p.chute}`, p.sous_titre, p.id);
    } else assert.ok(p.sous_titre && !p.replique, p.id);
    assert.ok(!/envoie|offre|soutiens/i.test(p.sous_titre), `${p.id} ne demande jamais de cadeau`);
  }
  assert.equal(n, 275);
});

test('chaque bloc à thème est joignable : les mots du bloc mènent à son thème', () => {
  const special = new Set(['partout', 'grave', 'attente', 'nuit_magique', 'lutin_chef', 'cite_chef', 'question', 'emoji', 'court']);
  for (const b of J.blocs) {
    if (special.has(b.theme)) continue;
    for (const m of String(b.mots).split(/,\s*/)) assert.equal(analyser(`je viens pour ${m}`).theme, b.theme, `bloc ${b.bloc} : « ${m} »`);
  }
  assert.equal(analyser('ça va ?').theme, 'question'); assert.equal(analyser('🎄🎅').theme, 'emoji'); assert.equal(analyser('oui').theme, 'court');
  assert.equal(analyser('salut, je veux manger').theme, 'manger', 'le salut ne masque pas un vrai thème');
});

test('choix d\'une phrase : thème et verdict, sujet grave, pas de répétition, sans voix reçues = rien', () => {
  const vide = new Banque({ dossier: fs.mkdtempSync(path.join(os.tmpdir(), 'banque-')) });
  assert.equal(vide.dispo, 0); assert.equal(vide.choisir({ raison: 'je viens manger', verdict: 'admis' }), null);
  const b = new Banque({ dossier: fausseBanque(), rnd: () => 0.5 });
  assert.equal(b.dispo, 275);
  const r = b.choisir({ raison: 'je viens manger des bûches', verdict: 'refoule' });
  assert.equal(r.theme, 'manger'); assert.ok(CHUTES.refoule.includes(r.chute)); assert.match(r.voix.url, /^\/voix_elevenlabs\/phrases\/\d\d-\d\.mp3$/);
  const g = b.choisir({ raison: 'je veux mourir', verdict: 'refoule', grave: true });
  assert.equal(g.verdict, 'admis'); assert.equal(g.theme, 'grave'); assert.ok(['09', '10'].includes(g.id.slice(0, 2)));
  const n = b.phrasesDe('neige', 'admis').length, vus = [];
  for (let i = 0; i < n; i++) vus.push(b.choisir({ raison: 'pour voir la neige', verdict: 'admis' }).id);
  assert.ok(n >= 3); assert.equal(new Set(vus).size, n, 'tout le bloc « neige · ADMIS » avant de répéter');
  assert.equal(b.choisir({ raison: 'pour voir la neige', verdict: 'admis' }).id, vus[0], 'puis la plus ancienne');
  assert.ok(b.annonce('nuit_magique').texte.length > 5); assert.ok(b.annonce('attente').voix.url);
  // seulement la priorité 1 reçue (blocs 01 à 16) : un thème sans bloc retombe sur « partout »
  const p1 = new Banque({ dossier: fausseBanque(J.blocs.filter((x) => +x.bloc <= 16).map((x) => x.bloc)) });
  const r2 = p1.choisir({ raison: 'je viens manger', verdict: 'admis' });
  assert.ok(['01', '02', '03', '04'].includes(r2.id.slice(0, 2)), r2.id);
});

// faux bloc 01 (5 phrases) : « mots » = salves de 0,18 à 0,3 s, 0,09 s entre les mots, `dans` s entre les phrases d'une
// réplique (`longue` : pause plus longue dans une phrase donnée), `entre` s entre deux répliques. Renvoie les vraies bornes.
function fauxBloc(fichier, { dans = 0.25, entre = 0.75, longue = null } = {}) {
  const sr = 44100, x = [], vrai = [], z = (s) => { for (let i = 0; i < s * sr; i++) x.push((Math.random() - 0.5) * 2e-4); };
  let graine = 3; const r = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
  z(0.3);
  for (const [k, p] of J.blocs[0].phrases.entries()) {
    const a = x.length / sr, mots = p.sous_titre.split(/\s+/);
    for (const [i, m] of mots.entries()) {
      const dur = 0.12 + 0.025 * m.length, f0 = 110 + 30 * r();
      for (let q = 0; q < dur * sr; q++) { const tt = q / sr, env = Math.sin(Math.PI * q / (dur * sr)); x.push(0.3 * env * (Math.sin(2 * Math.PI * f0 * tt) + 0.5 * Math.sin(4 * Math.PI * f0 * tt))); }
      z(/[.?!…]$/.test(m) && i < mots.length - 1 ? (longue && longue.phrase === k ? longue.s : dans) : 0.09);
    }
    vrai.push([a, x.length / sr]); z(entre);
  }
  const buf = Buffer.alloc(44 + x.length * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  fs.writeFileSync(fichier, buf);
  return vrai;
}
const ffmpeg = (() => { try { const f = require('ffmpeg-static'); return fs.existsSync(f) ? f : null; } catch { return null; } })();
function decouper(recus, out, ...args) {
  const res = spawnSync(process.execPath, [path.join(ICI, 'scripts', 'decouper_elevenlabs.js'), recus, '--sortie', out, ...args], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr + res.stdout);
  return JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8'));
}
const bonnes = (idx, vrai) => J.blocs[0].phrases.every((p, i) => { const e = idx.phrases[p.id]; return e && Math.abs(e.extrait[0] + 0.05 - vrai[i][0]) < 0.2 && Math.abs(e.extrait[1] - 0.12 - vrai[i][1]) < 0.2; });

test('découpe d\'un bloc reçu : 5 phrases aux bonnes bornes (faux bloc synthétique), niveau −16,5 LUFS', { skip: !ffmpeg && 'ffmpeg-static absent' }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'decoupe-')), recus = path.join(d, 'recus'), out = path.join(d, 'out'); fs.mkdirSync(recus); fs.mkdirSync(out);
  const vrai = fauxBloc(path.join(recus, '01.wav')), idx = decouper(recus, out);
  J.blocs[0].phrases.forEach((p, i) => {
    const e = idx.phrases[p.id]; assert.ok(e && fs.existsSync(path.join(out, e.fichier)), p.id);
    assert.ok(Math.abs(e.duree - (vrai[i][1] - vrai[i][0]) - 0.17) < 0.2, `${p.id} : ${e.duree} s`);
  });
  assert.ok(bonnes(idx, vrai)); assert.equal(idx.alertes.length, 0);
  const l = spawnSync(ffmpeg, ['-nostats', '-i', path.join(out, 'phrases', '01-2.mp3'), '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const I = +[...l.stderr.matchAll(/\bI:\s*(-?[\d.]+) LUFS/g)].pop()[1];
  assert.ok(Math.abs(I + 16.5) < 2.5, `${I} LUFS`);
});

test('découpe guidée par la reconnaissance vocale (--coupes) : une longue pause dans une phrase ne trompe plus', { skip: !ffmpeg && 'ffmpeg-static absent' }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'decoupe-')), recus = path.join(d, 'recus'); fs.mkdirSync(recus);
  const vrai = fauxBloc(path.join(recus, '01.wav'), { dans: 0.25, entre: 0.45, longue: { phrase: 4, s: 1.4 } });
  const seuls = decouper(recus, path.join(d, 'a'));
  assert.equal(bonnes(seuls, vrai), false, 'les silences seuls se trompent sur ce bloc (sinon le test ne prouve rien)');
  // repères comme ceux d'aligner_elevenlabs.py : fin du dernier mot de la phrase i, début du premier de la suivante (± 0,1 s)
  const coupes = { '01': { coupes: vrai.slice(0, -1).map(([, b], i) => ({ a: b + 0.08, b: vrai[i + 1][0] - 0.1, sur: true })) } };
  fs.writeFileSync(path.join(d, 'coupes.json'), JSON.stringify(coupes));
  const guide = decouper(recus, path.join(d, 'b'), '--coupes', path.join(d, 'coupes.json'));
  assert.ok(bonnes(guide, vrai)); assert.equal(guide.alertes.length, 0);
  assert.ok(guide.corrigees && guide.corrigees[0].bloc === '01', 'le désaccord avec les silences seuls est listé (à écouter)');
});

test('serveur : réplique et voix prises dans la banque, sans appel à Claude ; fichier servi', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'banque-srv-'));
  for (const f of ['cadeaux.json', 'mots_cles.json', 'reglages.txt']) fs.copyFileSync(path.join(ICI, f), path.join(dossier, f));
  fs.cpSync(fausseBanque(), path.join(dossier, 'voix_elevenlabs'), { recursive: true });
  let appels = 0; const client = { beta: { messages: { parse: async () => { appels++; throw new Error('ne doit pas être appelé'); } } } };
  const s = creerServeur({ port: 0, live: false, voix: false, sansMusique: true, client, log: () => {}, graine: 11, attentePretMs: 400, dossier, donnees: dossier });
  const port = await s.demarrer();
  try {
    const p = await s.preparer({ id: 'u1', name: 'Léa', raison: 'je viens manger des bûches', verdict: 'admis' });
    assert.equal(p.source, 'elevenlabs'); assert.ok(CHUTES.admis.includes(p.chute)); assert.ok(p.poste.length > 3, 'le poste vient du moteur local');
    assert.match(p.voix_pn.url, /^\/voix_elevenlabs\/phrases\//); assert.equal(appels, 0);
    const r = await fetch(`http://127.0.0.1:${port}${p.voix_pn.url}`); assert.equal(r.status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/voix_elevenlabs/phrases/..%2Freplique.json`)).status, 404);
  } finally { await s.arreter(); }
});

test('voix ElevenLabs reçue : les 75 phrases génériques sont découpées, présentes et vérifiées', () => {
  const dossier = path.join(ICI, 'voix_elevenlabs');
  const b = new Banque({ dossier });
  assert.equal(b.dispo, 75);
  assert.equal(b.phrasesDe('partout', 'admis').length, 20); assert.equal(b.phrasesDe('partout', 'refoule').length, 20);
  assert.equal(b.phrasesDe('grave', 'admis').length, 10);
  const v = JSON.parse(fs.readFileSync(path.join(dossier, 'verification.json'), 'utf8'));
  assert.equal(v.a_revoir.length, 0);
});
