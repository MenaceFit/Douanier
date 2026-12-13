// Le Poste-Frontière du Père Noël — lien https public (Cloudflare) pour TikTok LIVE Studio, à la place de http://localhost:8765.
// Usage : node lien.js        (lancé par « Installer et lancer le live.bat », choix « lien Cloudflare »)
//
// - Tunnel Cloudflare gratuit et sans compte (« quick tunnel ») : adresse https://xxxx.trycloudflare.com, NOUVELLE à
//   chaque lancement de ce programme (pas à chaque redémarrage du serveur : le lien tourne dans sa propre fenêtre).
// - L'outil officiel cloudflared est cherché à côté de ce fichier puis dans le PATH ; sinon téléchargé une seule fois
//   (quelques dizaines de Mo) depuis les versions officielles de Cloudflare sur GitHub.
// - Clé secrète : le lien n'ouvre la page qu'avec ?k=<clé> (cle_page.txt, créée ici si absente). Sans la clé, le
//   serveur refuse tout ce qui arrive par Internet. Le dépôt d'images (/asset) reste réservé à cet ordinateur.
// - Le lien complet est affiché, copié dans le presse-papiers et écrit dans lien_live.txt ; le serveur l'affiche aussi.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const DIR = __dirname, PORT = +process.env.PORT || 8765;
const KEY_FILE = path.join(DIR, 'cle_page.txt'), LIEN_FILE = path.join(DIR, 'lien_live.txt');
const RELEASES = process.env.CLOUDFLARED_BASE || 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
const ASSETS = {
  'win32-x64': 'cloudflared-windows-amd64.exe', 'win32-arm64': 'cloudflared-windows-amd64.exe', 'win32-ia32': 'cloudflared-windows-386.exe',
  'darwin-x64': 'cloudflared-darwin-amd64.tgz', 'darwin-arm64': 'cloudflared-darwin-arm64.tgz',
  'linux-x64': 'cloudflared-linux-amd64', 'linux-arm64': 'cloudflared-linux-arm64', 'linux-arm': 'cloudflared-linux-arm',
};
const binName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const say = (s) => console.log(s);

// ---------- clé secrète du lien (gardée d'un live à l'autre ; supprimer cle_page.txt pour en changer)
function cle() {
  try { const k = fs.readFileSync(KEY_FILE, 'utf8').trim(); if (k.length >= 12) return k; } catch {}
  const k = crypto.randomBytes(12).toString('base64url');
  fs.writeFileSync(KEY_FILE, k); return k;
}

// ---------- cloudflared : déjà là, ou téléchargé une fois
function trouver() {
  if (process.env.CLOUDFLARED_BIN && fs.existsSync(process.env.CLOUDFLARED_BIN)) return process.env.CLOUDFLARED_BIN;
  const local = path.join(DIR, binName); if (fs.existsSync(local)) return local;
  try {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['cloudflared'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    const p = r.status === 0 ? r.stdout.split(/\r?\n/).find(Boolean) : null; if (p) return p.trim();
  } catch {}
  return null;
}
async function telecharger() {
  const asset = ASSETS[`${process.platform}-${process.arch}`];
  if (!asset) throw new Error(`système non pris en charge (${process.platform}-${process.arch}) : installe cloudflared toi-même`);
  try { const s = fs.statfsSync(DIR), libre = Number(s.bavail) * Number(s.bsize) / 1e6;
    if (libre < 150) throw Object.assign(new Error(`pas assez de place sur le disque (${Math.round(libre)} Mo libres, il en faut 150)`), { code: 'ENOSPC' });
  } catch (e) { if (e.code === 'ENOSPC') throw e; }
  const res = await fetch(RELEASES + asset, { redirect: 'follow' });
  if (!res.ok) throw new Error(`téléchargement impossible (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length') || 0), tmp = path.join(DIR, asset + '.part'), out = fs.createWriteStream(tmp);
  let recu = 0, dernier = -1;
  try {
    for await (const morceau of res.body) {
      recu += morceau.length; out.write(morceau);   // sans attendre « drain » : une pause peut faire planter fetch si le serveur ferme la connexion
      const pct = total ? Math.floor(recu / total * 100) : -1;
      if (pct !== dernier && pct % 10 === 0) { dernier = pct; process.stdout.write(`\r    ${pct} %   `); }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  } catch (e) { out.destroy(); fs.rmSync(tmp, { force: true }); throw e; }
  process.stdout.write('\n');
  const dest = path.join(DIR, binName);
  if (asset.endsWith('.tgz')) {
    const r = spawnSync('tar', ['-xzf', tmp, '-C', DIR], { encoding: 'utf8' }); fs.rmSync(tmp, { force: true });
    if (r.status !== 0) throw new Error('décompression impossible : ' + (r.stderr || r.error));
  } else {
    if (recu < 1e6) { fs.rmSync(tmp, { force: true }); throw new Error(`fichier reçu trop petit (${recu} octets) : réseau filtré ?`); }
    fs.renameSync(tmp, dest);
  }
  if (process.platform !== 'win32') fs.chmodSync(dest, 0o755);
  return dest;
}

function copier(texte) {
  const cmds = process.platform === 'win32' ? [['clip', []]] : process.platform === 'darwin' ? [['pbcopy', []]] : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']]];
  for (const [c, a] of cmds) { try { if (spawnSync(c, a, { input: texte, timeout: 3000, windowsHide: true }).status === 0) return true; } catch {} }
  return false;
}

// le lien répond-il depuis Internet ? (Cloudflare met parfois 10 à 30 s à l'ouvrir)
async function verifier(lien) {
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    try { const r = await fetch(lien, { signal: AbortSignal.timeout(8000) }); if (r.ok) return true; if (r.status === 403) return 'cle'; } catch {}
  }
  return false;
}

// ---------- tunnel (relancé tout seul s'il s'arrête : le NOUVEAU lien est réaffiché et recopié)
function tunnel(bin, k) {
  let relances = 0;
  const lancer = () => {
    let url = null;
    const ch = spawn(bin, ['tunnel', '--url', `http://localhost:${PORT}`, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const lire = (buf) => {
      for (const ligne of String(buf).split(/\r?\n/)) {
        const m = ligne.match(URL_RE);
        if (m && !url) { url = m[0]; annoncer(url + '/?k=' + k, relances > 0); }
        else if (/ ERR |error/i.test(ligne) && !/Cannot determine default (configuration|origin certificate)/i.test(ligne)) say('    ' + ligne.trim().slice(0, 200));
      }
    };
    ch.stdout.on('data', lire); ch.stderr.on('data', lire);
    ch.on('error', (e) => say('  [X] cloudflared : ' + e.message));
    ch.on('exit', (code) => {
      if (++relances > 20) { say('  [X] cloudflared s\'arrête sans cesse : lien abandonné. Utilise http://localtest.me:' + PORT + ' dans LIVE Studio.'); return; }
      say(`\n  [!] Le lien Cloudflare s'est coupé (code ${code}) : nouveau lien dans 5 s. Il faudra le recoller dans LIVE Studio.`);
      setTimeout(lancer, 5000);
    });
  };
  lancer();
}

function annoncer(lien, nouveau) {
  try { fs.writeFileSync(LIEN_FILE, lien + '\r\n'); } catch {}
  const copie = copier(lien);
  say('\n  ' + '='.repeat(Math.min(110, lien.length + 4)));
  say(`  ${nouveau ? 'NOUVEAU LIEN — recolle-le dans LIVE Studio' : 'LIEN DU LIVE'} (source « Lien ») :\n`);
  say('    ' + lien + '\n');
  say(`  ${copie ? '✔ déjà copié : Ctrl+V dans LIVE Studio.' : 'Copie-le à la main.'} Il est aussi dans lien_live.txt.`);
  say('  Garde cette fenêtre ouverte pendant tout le live : la fermer coupe le lien.');
  say('  ' + '='.repeat(Math.min(110, lien.length + 4)));
  verifier(lien).then((ok) => say(ok === true ? '  ✔ Le lien répond depuis Internet.' : ok === 'cle' ? '  [X] Le lien répond mais refuse la clé : relance le live (le serveur lit cle_page.txt).'
    : '  [!] Le lien ne répond pas encore : le serveur tourne-t-il (fenêtre « Poste-Frontiere - serveur ») ? Pare-feu ou antivirus ?'));
}

(async () => {
  say('  Lien https Cloudflare pour TikTok LIVE Studio (port ' + PORT + ')');
  try { fs.rmSync(LIEN_FILE, { force: true }); } catch {}   // l'ancien lien ne marche plus
  const k = cle();
  let bin = trouver();
  if (!bin) {
    say('  Téléchargement de l\'outil gratuit de Cloudflare (une seule fois, quelques dizaines de Mo)…');
    try { bin = await telecharger(); say('  ✔ cloudflared installé'); }
    catch (e) { say('  [X] ' + e.message + '\n      → Utilise http://localtest.me:' + PORT + ' dans LIVE Studio, ou installe cloudflared (site de Cloudflare).'); process.exitCode = 1; return; }
  }
  say('  Ouverture du lien… (5 à 20 s)');
  tunnel(bin, k);
})();
