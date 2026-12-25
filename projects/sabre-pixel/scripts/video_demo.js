// Vidéo de démonstration du live (outil de développement, pas nécessaire pour faire le live).
//   DEMO_IPS=60 node scripts/video_demo.js [durée_s=30] [sortie=../../out/sabre-pixel/demo_brut.mp4]
// Ensuite : tools/finish.sh brut.mp4 final.mp4 && python3 tools/qc_check.py final.mp4 --fps 60
// 1. Partition : le vrai serveur tourne en mode démo, la page avance à la vitesse réelle SANS dessiner ; chaque message
//    reçu est noté avec son numéro d'image, et les sons joués sont rendus hors ligne (calés à l'image près).
// 2. Images : DEMO_NAV navigateurs (3) rejouent la même partition (même hasard, mêmes messages, donc mêmes images) et
//    dessinent chacun leur tranche. DEMO_APERCU=n : ne dessine qu'une image sur n (planche de contrôle).
const fs = require('fs'), path = require('path'), net = require('net');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('playwright');

const DIR = path.join(__dirname, '..');
const DUREE = +(process.argv[2] || 30), IPS = +(process.env.DEMO_IPS || 60), NAV = +(process.env.DEMO_NAV || 3), UNE_SUR = +(process.env.DEMO_APERCU || 1);
const SORTIE = path.resolve(process.argv[3] || path.join(DIR, '..', '..', 'out', 'sabre-pixel', 'demo_brut.mp4'));
const TMP = path.join(path.dirname(SORTIE), 'demo_tmp'), N = Math.round(DUREE * IPS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portLibre = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

// dans la page : hasard fixe, messages notés (partition = null) ou rejoués, dessin coupé hors de la tranche
function preparer(partition) {
  window.__VIDEO = true;
  let g = 20261221; Math.random = () => { g = (g + 0x6D2B79F5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const Vrai = window.WebSocket, attendus = []; let n = -1, faux = null;
  window.__partition = [];
  window.WebSocket = partition
    ? class { constructor() { faux = this; this.readyState = 1; setTimeout(() => this.onopen && this.onopen(), 0); } send() {} close() {} }
    : class extends Vrai { set onmessage(f) { this.addEventListener('message', (e) => attendus.push({ d: e.data, f })); } };
  window.WebSocket.OPEN = 1;
  window.__image = async (i, dessine, proche = true) => {
    n = i; window.__proche = proche;
    if (partition) while (partition.length && partition[0].i <= n) { faux.onmessage({ data: partition.shift().d }); await 0; }
    else for (const m of attendus.splice(0)) { window.__partition.push({ i: n, d: m.d }); m.f({ data: m.d }); await 0; }
    const s = window.__scene; s.muet = !dessine;
    if (!s.post.avantTrancher) s.post.avantTrancher = () => { if (window.__proche) s.post.scene(s.s, s.cam); };   // l'image tranchée est celle d'avant, même si elle n'a pas été dessinée
    await window.__pas(1000 / window.__ipsVideo);
  };
}

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(path.join(TMP, 'images'), { recursive: true });
  const port = await portLibre();
  const env = { ...process.env, PORT: String(port), GRAINE: process.env.GRAINE || '7', FIN_TOUR_MS: '600000', DONNEES_DIR: path.join(TMP, 'donnees'),
    SP_FORCE: process.env.SP_FORCE || JSON.stringify({ voteTous: 3, fusionTous: 4, jaugeLikes: 130, pasAcier: 0.25 }), SP_VOTE_MS: process.env.SP_VOTE_MS || '9000' };   // démo courte : vote, méga bloc et grande fusion visibles
  env.DEMO_ABONNES = env.DEMO_ABONNES ?? '0';   // jamais un faux nombre d'abonnés dans une vidéo qui peut être publiée
  const srv = spawn(process.execPath, ['server.js', '--demo'], { cwd: DIR, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  const navs = [], erreurs = [], t0 = Date.now(), dt = () => Math.round((Date.now() - t0) / 1000) + ' s';
  const ouvrir = async (partition) => {
    const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] }); navs.push(nav);
    const ctx = await nav.newContext({ viewport: { width: 1080, height: 1920 } });
    await ctx.addInitScript(preparer, partition); await ctx.addInitScript(([i, q]) => { window.__ipsVideo = i; window.__profil = q; }, [IPS, +process.env.DEMO_PROFIL || 0]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erreurs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) erreurs.push(m.text()); });
    await p.goto(`http://127.0.0.1:${port}/`);
    await p.waitForFunction(() => window.__etat && window.__etat.pret && window.__pas, null, { timeout: 60000 });
    return { nav, ctx, p };
  };
  const empreinte = (p) => p.evaluate(() => [window.__etat.tours, document.querySelector('#titre-texte').textContent, document.querySelector('#compte').textContent].join('|'));
  try {
    for (let i = 0; i < 100 && !/prêt/.test(log); i++) await sleep(100);
    // 1. partition + son
    const a = await ouvrir(null), t1 = Date.now();
    for (let i = 0; i < N; i++) { await a.p.evaluate((k) => window.__image(k, false, false), i); const avance = i * 1000 / IPS - (Date.now() - t1); if (avance > 4) await sleep(avance); }
    const partition = await a.p.evaluate(() => window.__partition), fin = await empreinte(a.p), et = await a.p.evaluate(() => window.__etat);
    fs.writeFileSync(path.join(TMP, 'son.wav'), Buffer.from(await a.p.evaluate((d) => window.__rendreSon(d), DUREE), 'base64'));
    await a.nav.close(); console.log(`  partition : ${partition.length} messages, ${et.tours} tours finis, son rendu (${dt()})`);
    // 2. images, en parallèle
    let faites = 0; const total = Math.ceil(N / UNE_SUR), hors = [];
    const tranche = async (k) => {
      const de = Math.round(N * k / NAV), a_ = Math.round(N * (k + 1) / NAV), { nav, ctx, p } = await ouvrir(partition), cdp = await ctx.newCDPSession(p);
      for (let i = 0; i < a_; i++) {
        const dessine = i >= de && i % UNE_SUR === 0;
        await p.evaluate(([n, d, q]) => window.__image(n, d, q), [i, dessine, i >= de - 120]);
        if (!dessine) continue;
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
        fs.writeFileSync(path.join(TMP, 'images', `${String(i / UNE_SUR).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
        if (++faites % 60 === 0) console.log(`  images : ${faites} / ${total} (${dt()})`);
      }
      if (k === NAV - 1 && await empreinte(p) !== fin) hors.push(k);
      await nav.close();
    };
    await Promise.all(Array.from({ length: NAV }, (_, k) => tranche(k)));
    if (hors.length) console.log('  ⚠ la partition rejouée ne finit pas dans le même état : son et image peuvent être décalés');
    console.log(`  images : ${total} (${dt()}) · erreurs page : ${erreurs.length}${erreurs.length ? '\n   ' + erreurs.slice(0, 5).join('\n   ') : ''}`);
    if (UNE_SUR > 1) return;
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(IPS), '-i', path.join(TMP, 'images', '%05d.jpg'), '-i', path.join(TMP, 'son.wav'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '15', '-preset', 'fast', '-c:a', 'aac', '-b:a', '256k', '-shortest', SORTIE], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg a échoué');
    console.log('  vidéo : ' + SORTIE);
  } finally { for (const n of navs) await n.close().catch(() => {}); srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });
