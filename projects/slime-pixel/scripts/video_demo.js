// Vidéo de démonstration du live (outil de développement, pas nécessaire pour faire le live).
//   node scripts/video_demo.js [durée_s=36] [sortie=../../out/slime-pixel/demo_brut.mp4]
// Ensuite : tools/finish.sh brut.mp4 final.mp4 && python3 tools/qc_check.py final.mp4
// Le vrai serveur tourne en mode démo ; la page est ouverte en 1080 × 1920 en « mode vidéo » : son temps n'avance
// que d'1/30 s par image (découpes, explosion, interface), chaque image est capturée, les sons joués sont notés
// puis rendus hors ligne (mêmes bruitages, même musique), donc calés à l'image près.
const fs = require('fs'), path = require('path'), net = require('net');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('playwright');

const DIR = path.join(__dirname, '..');
const DUREE = +(process.argv[2] || 36), IPS = +(process.env.DEMO_IPS || 30);
const SORTIE = path.resolve(process.argv[3] || path.join(DIR, '..', '..', 'out', 'slime-pixel', 'demo_brut.mp4'));
const TMP = path.join(path.dirname(SORTIE), 'demo_tmp');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portLibre = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(path.join(TMP, 'images'), { recursive: true });
  const port = await portLibre();
  const env = { ...process.env, PORT: String(port), GRAINE: process.env.GRAINE || '7', FIN_TOUR_MS: '600000', DONNEES_DIR: path.join(TMP, 'donnees'),
    // le serveur tourne en temps réel, la page ~15 fois moins vite (capture image par image) : seuils adaptés à ça
    SP_FORCE: JSON.stringify({ voteTous: 4, jaugeLikes: Math.round(1400 * IPS / 30) }), SP_VOTE_MS: String(Math.round(110000 * IPS / 30)) };   // démo courte : vote et méga slime visibles
  const srv = spawn(process.execPath, ['server.js', '--demo'], { cwd: DIR, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  let nav;
  try {
    for (let i = 0; i < 100 && !/prêt/.test(log); i++) await sleep(100);
    nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 1080, height: 1920 } });
    await ctx.addInitScript(() => { window.__VIDEO = true; });
    const p = await ctx.newPage();
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) erreurs.push(m.text()); });
    await p.goto(`http://127.0.0.1:${port}/`);
    await p.waitForFunction(() => window.__etat && window.__etat.pret && window.__pas, null, { timeout: 60000 });
    await sleep(1500);   // la file de démo se remplit
    const cdp = await ctx.newCDPSession(p), N = Math.round(DUREE * IPS), t1 = Date.now();
    for (let i = 0; i < N; i++) {
      await p.evaluate((dt) => window.__pas(dt), 1000 / IPS);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
      fs.writeFileSync(path.join(TMP, 'images', `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
      if (i % 30 === 0) process.stdout.write(`\r  images : ${i} / ${N} (${Math.round((Date.now() - t1) / 1000)} s)`);
    }
    process.stdout.write('\n');
    const wav = await p.evaluate((d) => window.__rendreSon(d), DUREE);
    fs.writeFileSync(path.join(TMP, 'son.wav'), Buffer.from(wav, 'base64'));
    const et = await p.evaluate(() => window.__etat);
    console.log(`  tours terminés : ${et.tours} · erreurs page : ${erreurs.length}${erreurs.length ? '\n   ' + erreurs.slice(0, 5).join('\n   ') : ''}`);
    fs.mkdirSync(path.dirname(SORTIE), { recursive: true });
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(IPS), '-i', path.join(TMP, 'images', '%05d.jpg'), '-i', path.join(TMP, 'son.wav'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-shortest', SORTIE], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg a échoué');
    console.log('  vidéo : ' + SORTIE);
  } finally {
    if (nav) await nav.close();
    srv.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
