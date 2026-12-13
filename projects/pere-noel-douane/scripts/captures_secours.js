// Images du mode secours (ordinateur sans WebGL) tirées de la vraie scène 3D :
//   public/assets/decor_fixe.png      le village sans véhicule ni bras de barrière (1080 × 1920)
//   public/assets/sprite_vehicule.png la voiturette à l'arrêt, fond transparent, + sprite_vehicule.json (sa boîte en pixels)
// Outil de développement : node scripts/captures_secours.js (Playwright + Chromium ; Python + Pillow pour le recadrage)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { chromium } = require('playwright');
const { creerServeur } = require('../server');

const ASSETS = path.join(__dirname, '..', 'public', 'assets');
(async () => {
  const s = creerServeur({ port: 0, live: false, voix: false, sansMusique: true, client: null, log: () => {}, donnees: fs.mkdtempSync(path.join(os.tmpdir(), 'captures-')) });
  const port = await s.demarrer();
  const nav = await chromium.launch();
  try {
    for (const mode of ['decor', 'vehicule']) {
      const p = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
      p.on('pageerror', (e) => console.error('page :', e.message));
      await p.goto(`http://127.0.0.1:${port}/?capture=${mode}`);
      await p.waitForFunction(() => window.__captureOk, null, { timeout: 60000 });
      const f = mode === 'decor' ? path.join(ASSETS, 'decor_fixe.png') : path.join(os.tmpdir(), 'sprite_plein.png');
      await p.screenshot({ path: f, omitBackground: mode === 'vehicule' });
      await p.close();
      console.log('✓', mode);
    }
    // recadrage du véhicule sur sa boîte (pixels non transparents)
    const py = `
from PIL import Image; import json, sys
im = Image.open(sys.argv[1]).convert('RGBA'); b = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
im.crop(b).save(sys.argv[2], optimize=True)
json.dump({'x': b[0], 'y': b[1], 'w': b[2] - b[0], 'h': b[3] - b[1]}, open(sys.argv[3], 'w'))
print('sprite', b)`;
    const r = spawnSync('python3', ['-c', py, path.join(os.tmpdir(), 'sprite_plein.png'), path.join(ASSETS, 'sprite_vehicule.png'), path.join(ASSETS, 'sprite_vehicule.json')], { stdio: 'inherit' });
    if (r.status) throw new Error('recadrage');
    spawnSync('python3', ['-c', `from PIL import Image; im = Image.open('${path.join(ASSETS, 'decor_fixe.png').replace(/\\/g, '/')}').convert('RGB'); im.quantize(256, method=2).save('${path.join(ASSETS, 'decor_fixe.png').replace(/\\/g, '/')}', optimize=True)`], { stdio: 'inherit' });
  } finally { await nav.close(); s.arreter(); }
})().catch((e) => { console.error('✖', e.message); process.exitCode = 1; });
