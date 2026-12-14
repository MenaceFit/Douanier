// Clips des moments forts du live, prêts à poster (vidéo verticale 1080 × 1920, 30 images/s, son à −14 LUFS).
//   node scripts/clips.js [--jour AAAA-MM-JJ] [--nombre 5] [--demo] [--visible]
// (sous Windows : « Faire les clips.bat »). Par défaut : le dernier jour de live noté dans moments/.
//
// Pendant le live, le serveur note chaque moment (lib/moments.js). Ici, chaque moment retenu est rejoué image par image
// dans la vraie page, en « mode vidéo » (comme scripts/video_demo.js) : mêmes animations, mêmes voix, mêmes bruitages,
// même musique. Jamais de clip d'un sujet grave (3114), ni d'un pseudo banni (bannis.txt).
// Navigateur : Microsoft Edge (déjà installé sous Windows) ou Chromium ; ffmpeg : module ffmpeg-static, sinon celui du PATH.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const { lireJournal, meilleursMoments, extraireClip } = require('../lib/moments');

const DIR = path.join(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
const DEMO = process.argv.includes('--demo'), VISIBLE = process.argv.includes('--visible');
const NOMBRE = Math.max(1, Math.min(30, +arg('nombre', 5) || 5)), IPS = 30, MAX_S = 20;
const DONNEES = process.env.DONNEES_DIR || DIR;
const MOMENTS = path.join(DONNEES, DEMO ? 'moments_demo' : 'moments');
const SORTIE = path.resolve(arg('sortie', path.join(DIR, 'clips')));
const essayer = (m) => { try { return require(m); } catch { return null; } };
const nomFichier = (s) => String(s || 'visiteur').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'visiteur';
const RAISONS = { recidiviste: 'récidiviste', habitue: 'habitué', claude: 'réplique de Claude', mot_cle: 'mot-clé', cadeau: 'cadeau', lutin_chef: 'lutin en chef', avalanche: 'avalanche', nuit_magique: 'nuit magique' };

function ffmpegChemin() {
  const s = essayer('ffmpeg-static'); if (s && fs.existsSync(s)) return s;
  const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return r.status === 0 ? 'ffmpeg' : null;
}
async function navigateur() {
  const pw = essayer('playwright') || essayer('playwright-core');
  if (!pw) throw new Error('module playwright-core absent : relance « Installer et lancer le live.bat » (il l\'installe), puis réessaie');
  const args = ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'], essais = [];
  if (process.platform === 'win32') essais.push({ channel: 'msedge' }, { channel: 'chrome' });
  essais.push({}, { executablePath: '/opt/pw-browsers/chromium' });
  for (const e of essais) { try { return await pw.chromium.launch({ headless: !VISIBLE, args, ...e }); } catch (err) { if (e === essais[essais.length - 1]) throw new Error('aucun navigateur utilisable (Edge, Chrome ou Chromium) : ' + err.message.split('\n')[0]); } }
}

(async () => {
  if (!fs.existsSync(MOMENTS)) throw new Error(`aucun moment noté : le dossier ${MOMENTS} n'existe pas encore (il se remplit pendant le live, si moments=oui dans reglages.txt)`);
  const jours = fs.readdirSync(MOMENTS).filter((n) => /^\d{4}-\d\d-\d\d$/.test(n) && fs.existsSync(path.join(MOMENTS, n, 'journal.jsonl'))).sort();
  const jour = arg('jour', jours[jours.length - 1]);
  if (!jour || !jours.includes(jour)) throw new Error(`pas de journal pour ${jour || 'aucun jour'} (jours notés : ${jours.join(', ') || 'aucun'})`);
  const lignes = lireJournal(path.join(MOMENTS, jour, 'journal.jsonl'));
  let bannis = new Set(); try { bannis = new Set(fs.readFileSync(path.join(DIR, 'bannis.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim().replace(/^@/, '').toLowerCase()).filter((l) => l && !l.startsWith('#'))); } catch {}
  const choix = meilleursMoments(lignes, { nombre: NOMBRE, bannis });
  const nb = lignes.filter((l) => l.moment).length;
  console.log(`Journal du ${jour} : ${nb} passage(s) noté(s), ${choix.length} moment(s) fort(s) retenu(s).`);
  if (!choix.length) { console.log('Rien à monter : un moment fort, c\'est un RÉCIDIVISTE, une avalanche, une nuit magique, un nouveau lutin en chef pendant un passage…'); return; }
  const ffmpeg = ffmpegChemin(); if (!ffmpeg) throw new Error('ffmpeg introuvable : relance « Installer et lancer le live.bat » (il installe ffmpeg-static)');

  // voix gardées pour ces moments : remises dans voix_live/, servi par la page
  const VOIX_LIVE = path.join(DIR, 'voix_live'); fs.mkdirSync(VOIX_LIVE, { recursive: true });
  try { for (const n of fs.readdirSync(path.join(MOMENTS, jour, 'voix'))) if (!fs.existsSync(path.join(VOIX_LIVE, n))) fs.copyFileSync(path.join(MOMENTS, jour, 'voix', n), path.join(VOIX_LIVE, n)); } catch {}

  const { creerServeur } = require('../server');
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'clips-'));
  const srv = creerServeur({ port: 0, live: false, demo: false, voix: false, client: null, moments: false, log: () => {}, donnees: path.join(TMP, 'donnees') });
  const port = await srv.demarrer();
  let nav;
  try {
    nav = await navigateur();
    fs.mkdirSync(SORTIE, { recursive: true });
    for (const [k, mo] of choix.entries()) {
      const journal = extraireClip(lignes, mo.jid);
      if (!journal || journal.length < 2) { console.log(`  · ${mo.pseudo} : messages introuvables, passé`); continue; }
      const heure = new Date(lignes.find((l) => l.m && l.m.jid === mo.jid && l.m.type === 'visiteur').t);
      const nom = `${jour}_${String(heure.getHours()).padStart(2, '0')}h${String(heure.getMinutes()).padStart(2, '0')}_${nomFichier(mo.pseudo)}.mp4`;
      console.log(`  ${k + 1}/${choix.length} @${mo.pseudo} · ${mo.verdict === 'admis' ? 'ADMIS' : 'REFOULÉ'} · ${mo.raisons.map((r) => RAISONS[r] || r).join(', ')}`);
      const IMG = path.join(TMP, 'images'); fs.rmSync(IMG, { recursive: true, force: true }); fs.mkdirSync(IMG);
      const ctx = await nav.newContext({ viewport: { width: 1080, height: 1920 } });
      await ctx.addInitScript((j) => { window.__VIDEO = true; window.__JOURNAL_WS = j; }, journal);
      const p = await ctx.newPage();
      const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message));
      await p.goto(`http://127.0.0.1:${port}/?video=1&clip=1`);
      await p.waitForFunction(() => window.__etat && window.__etat.pret && window.__pas, null, { timeout: 90000 });
      const cdp = await ctx.newCDPSession(p);
      let i = 0, fin = Infinity;
      for (; i < MAX_S * IPS && i < fin; i++) {
        await p.evaluate((dt) => window.__pas(dt), 1000 / IPS);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
        fs.writeFileSync(path.join(IMG, `${String(i).padStart(6, '0')}.jpg`), Buffer.from(data, 'base64'));
        if (i % 6 === 0) {   // le passage est fini et le Père Noël ne parle plus (annonce qui suit) : encore 1,2 s, puis on coupe
          const e = await p.evaluate(() => ({ n: window.__etat.cycles.admis + window.__etat.cycles.refoule, ph: window.__etat.phase, parle: window.__etat.enParole || 0 }));
          if (e.parle) fin = Infinity; else if (fin === Infinity && e.n >= 1 && e.ph === 'attente') fin = i + Math.round(1.2 * IPS);
        }
        if (i % 30 === 0) process.stdout.write(`\r     images : ${i} …   `);
      }
      const duree = i / IPS;
      const b64 = await p.evaluate((d) => window.__rendreSon(d), duree);
      fs.writeFileSync(path.join(TMP, 'son.wav'), Buffer.from(b64, 'base64'));
      await ctx.close();
      if (erreurs.length) console.log(`\n     ⚠ erreurs dans la page : ${erreurs.slice(0, 3).join(' | ')}`);
      const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-framerate', String(IPS), '-i', path.join(IMG, '%06d.jpg'), '-i', path.join(TMP, 'son.wav'),
        '-map', '0:v', '-map', '1:a', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-r', String(IPS),
        '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', path.join(SORTIE, nom)], { stdio: 'inherit' });
      if (r.status) throw new Error('assemblage ffmpeg');
      process.stdout.write(`\r     ✓ ${nom} (${duree.toFixed(1)} s)            \n`);
    }
    console.log(`\nClips dans : ${SORTIE}\nÀ relire avant de poster : on y voit les pseudos et les photos des spectateurs.`);
  } finally {
    if (nav) await nav.close().catch(() => {});
    await srv.arreter();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
})().catch((e) => { console.error('✖ ' + e.message); process.exitCode = 1; });
