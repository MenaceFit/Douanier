// Vidéo de démonstration / contrôle du live (outil de développement, pas nécessaire pour faire le live).
//   node scripts/video_demo.js [durée_s=55] [sortie=../../out/pere-noel-douane/demo_brut.mp4]
// Ensuite : tools/finish.sh brut.mp4 final.mp4 && python3 tools/qc_check.py final.mp4
//
// Deux passes, pour une vidéo fluide même sur une machine sans carte graphique :
//  1. le VRAI serveur en mode démo (faux commentaires, abonnés, cadeaux, likes ; vraie voix Piper) et la vraie page,
//     en petit et en temps réel : on note chaque message reçu par la page, avec son heure ;
//  2. la même page en 1080 × 1920, en « mode vidéo » : le temps de la page n'avance que d'1/30 s par image
//     (minuteries, animations, 3D), les messages notés sont rejoués à leur heure (un visiteur attend toujours
//     que le précédent ait fini), chaque image est capturée ; les sons joués sont notés puis rendus hors ligne
//     (mêmes bruitages, mêmes voix, même musique, même mixage), donc calés à l'image près.
// Il faut : Playwright + Chromium, ffmpeg, et Python + piper-tts + la voix (sinon la vidéo n'a pas de voix).
const fs = require('fs'), path = require('path'), net = require('net');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('playwright');
const WebSocket = require('ws');

const DIR = path.join(__dirname, '..');
const DUREE = +(process.argv[2] || 55), IPS = 30;
const SORTIE = path.resolve(process.argv[3] || path.join(DIR, '..', '..', 'out', 'pere-noel-douane', 'demo_brut.mp4'));
const TMP = path.join(path.dirname(SORTIE), 'demo_tmp');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portLibre = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(path.join(TMP, 'images'), { recursive: true });
  const port = await portLibre();
  const env = { ...process.env, PORT: String(port), SANS_IA: process.env.SANS_IA ?? '1', GRAINE: process.env.GRAINE || '21', DONNEES_DIR: path.join(TMP, 'donnees') };
  const srv = spawn(process.execPath, ['server.js', '--demo'], { cwd: DIR, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  let nav;
  try {
    for (let i = 0; i < 150 && !/prêt/.test(log); i++) await sleep(100);
    for (let i = 0; i < 150 && !/voix.*prête|\[VOIX\] ✔/i.test(log); i++) await sleep(100);
    nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });

    // ---------- passe 1 : le live en démo, en temps réel
    const p1 = await nav.newPage({ viewport: { width: 360, height: 640 } });
    await p1.goto(`http://127.0.0.1:${port}/?enregistrer=1`);
    const t0 = Date.now(), total1 = DUREE + 8;
    while (Date.now() - t0 < total1 * 1000) { await sleep(1000); process.stdout.write(`\r  passe 1 (live en démo) : ${Math.round((Date.now() - t0) / 1000)} / ${total1} s`); }
    process.stdout.write('\n');
    const journal = await p1.evaluate(() => window.__journalWS);
    await new Promise((ok) => { const w = new WebSocket(`ws://127.0.0.1:${port}/`); w.on('open', () => { w.send(JSON.stringify({ type: 'regie', action: 'demo' })); setTimeout(() => { w.close(); ok(); }, 300); }); w.on('error', ok); });   // fin de la démo : plus de nouvelles voix
    await p1.close();
    const nV = journal.filter((e) => e.m.type === 'visiteur').length;
    console.log(`  ${journal.length} messages notés, dont ${nV} visiteurs`);
    fs.writeFileSync(path.join(TMP, 'journal.json'), JSON.stringify(journal));

    // ---------- passe 2 : rejeu image par image en 1080 × 1920
    const ctx = await nav.newContext({ viewport: { width: 1080, height: 1920 } });
    await ctx.addInitScript((j) => { window.__VIDEO = true; window.__JOURNAL_WS = j; }, journal);
    const p = await ctx.newPage();
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    await p.goto(`http://127.0.0.1:${port}/?video=1`);
    await p.waitForFunction(() => window.__etat && window.__etat.pret && window.__pas, null, { timeout: 60000 });
    const cdp = await ctx.newCDPSession(p), N = Math.round(DUREE * IPS), t1 = Date.now();
    for (let i = 0; i < N; i++) {
      await p.evaluate((dt) => window.__pas(dt), 1000 / IPS);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
      fs.writeFileSync(path.join(TMP, 'images', `${String(i).padStart(6, '0')}.jpg`), Buffer.from(data, 'base64'));
      if (i % 15 === 0) { const r = (Date.now() - t1) / 1000 / (i + 1); process.stdout.write(`\r  passe 2 (images) : ${i + 1} / ${N}  · reste ≈ ${Math.round(r * (N - i - 1))} s   `); }
    }
    process.stdout.write('\n');
    const etat = await p.evaluate(() => window.__etat);
    console.log(`  cycles joués : ${etat.cycles.admis} admis, ${etat.cycles.refoule} refoulés · 3D : ${etat.webgl ? etat.gpu : 'décor fixe'}`);
    const b64 = await p.evaluate((d) => window.__rendreSon(d), DUREE);
    fs.writeFileSync(path.join(TMP, 'son.wav'), Buffer.from(b64, 'base64'));
    if (erreurs.length) throw new Error('erreurs dans la page : ' + erreurs.join(' | '));

    fs.mkdirSync(path.dirname(SORTIE), { recursive: true });
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(IPS), '-i', path.join(TMP, 'images', '%06d.jpg'), '-i', path.join(TMP, 'son.wav'),
      '-map', '0:v', '-map', '1:a', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-r', String(IPS),
      '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', SORTIE], { stdio: 'inherit' });
    if (r.status) throw new Error('assemblage ffmpeg');
    fs.writeFileSync(SORTIE.replace(/\.mp4$/, '.log.txt'), log);
    console.log(`✓ ${SORTIE}`);
    if (!process.env.GARDER_TMP) fs.rmSync(TMP, { recursive: true, force: true });
  } finally {
    if (nav) await nav.close().catch(() => {});
    srv.kill();
  }
})().catch((e) => { console.error('✖', e.message); process.exitCode = 1; });
