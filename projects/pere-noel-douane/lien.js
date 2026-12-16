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
const KEY_FILE = path.join(DIR, 'cle_page.txt'), LIEN_FILE = path.join(DIR, 'lien_live.txt'), JOURNAL = path.join(DIR, 'lien_journal.txt');
const RELEASES = process.env.CLOUDFLARED_BASE || 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
const ASSETS = {
  'win32-x64': 'cloudflared-windows-amd64.exe', 'win32-arm64': 'cloudflared-windows-amd64.exe', 'win32-ia32': 'cloudflared-windows-386.exe',
  'darwin-x64': 'cloudflared-darwin-amd64.tgz', 'darwin-arm64': 'cloudflared-darwin-arm64.tgz',
  'linux-x64': 'cloudflared-linux-amd64', 'linux-arm64': 'cloudflared-linux-arm64', 'linux-arm': 'cloudflared-linux-arm',
};
const binName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
let CLE = null;   // jamais écrite dans le journal (on peut l'envoyer à quelqu'un sans risque)
const journal = (s) => { try { if (CLE) s = s.split(CLE).join('<clé masquée>'); fs.appendFileSync(JOURNAL, `[${new Date().toISOString()}] ${s}\r\n`); } catch {} };
const say = (s) => { console.log(s); journal(s.trim()); };
// Protocole vers Cloudflare : http2 (TCP 443, passe partout) par défaut. QUIC (UDP 7844) est souvent bloqué par les box,
// pare-feux et antivirus : c'est la première cause de « lien qui ne marche pas ». CLOUDFLARED_PROTOCOL=quic pour l'essayer.
const PROTOCOLE = process.env.CLOUDFLARED_PROTOCOL || 'http2';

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
async function serveurLocal() {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/`, { signal: AbortSignal.timeout(4000) }); return r.status; } catch (e) { return 0; }
}
async function verifier(lien) {
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    try { const r = await fetch(lien, { signal: AbortSignal.timeout(8000) }); if (r.ok) return true; if (r.status === 403) return 'cle'; } catch {}
  }
  return false;
}

// erreurs fréquentes de cloudflared -> explication simple (une seule fois chacune)
const dejaDit = new Set();
const CONSEILS = [
  [/argotunnel\.com|edge discovery|lookup .*no such host/i, 'Ton DNS (box, VPN ou antivirus) bloque Cloudflare. Mets le DNS 1.1.1.1 dans Windows (Paramètres > Réseau > DNS), ou prends l\'adresse locale (affichée plus bas).'],
  [/failed to dial to edge|i\/o timeout|connection refused.*7844|TLS handshake/i, 'La connexion vers Cloudflare est bloquée (pare-feu, antivirus, réseau d\'entreprise ou VPN). Coupe le VPN / la protection web de l\'antivirus, ou prends l\'adresse locale (affichée plus bas).'],
  [/429 Too Many Requests|rate limit/i, 'Cloudflare refuse un nouveau lien pour l\'instant (trop de lancements) : attends 5 minutes puis relance.'],
  [/dial tcp 127\.0\.0\.1:\d+.*(refused|actively refused)/i, 'Le serveur du live ne répond pas : la fenêtre « Poste-Frontiere - serveur » doit rester ouverte.'],
];

// ---------- tunnel (relancé tout seul s'il s'arrête : le NOUVEAU lien est réaffiché et recopié)
// ---------- résolution DNS : celle de ce PC (comme LIVE Studio) et celle de Cloudflare (1.1.1.1, en https)
const dns = require('dns');
const dnsPc = (nom) => new Promise((r) => dns.lookup(nom, { family: 4 }, (e, ip) => r(e ? null : ip)));
async function dnsCloudflare(nom) {
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(nom)}&type=A`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(6000) });
    const j = await r.json(); return j.Status === 0 && (j.Answer || []).some((a) => a.type === 1);
  } catch { return null; }   // 1.1.1.1 injoignable : on ne sait pas
}
function viderCacheDns() { if (process.platform === 'win32') try { spawnSync('ipconfig', ['/flushdns'], { timeout: 8000, windowsHide: true }); } catch {} }

// ---------- adresse de secours, sans Internet ni Cloudflare
async function adresseLocale() {
  const ip = await dnsPc('localtest.me');
  return ip === '127.0.0.1' ? `http://localtest.me:${PORT}` : `http://localhost:${PORT}`;
}
let secoursDonne = false;
async function secours(raison) {
  const adr = await adresseLocale();
  say('\n  ' + '='.repeat(72));
  say(`  [X] ${raison}`);
  say('  SOLUTION TOUT DE SUITE : dans LIVE Studio, source « Lien », mets l\'adresse locale :\n');
  say('    ' + adr + '\n');
  if (!secoursDonne && copier(adr)) say('  ✔ déjà copiée : Ctrl+V dans LIVE Studio.');
  say('  Elle marche sur ce PC sans Internet. Je continue d\'essayer Cloudflare en fond : si un lien https');
  say('  finit par marcher, il s\'affichera ici (tu n\'en as pas besoin pour faire le live).');
  say('  ' + '='.repeat(72));
  secoursDonne = true;
}

// ---------- tunnel : le lien n'est annoncé QUE quand Cloudflare a vraiment branché le tunnel
// (avant, l'adresse n'existe pas : « DNS_PROBE_FINISHED_NXDOMAIN »). Relancé tout seul s'il s'arrête,
// en alternant http2 (port 443) et quic (port 7844).
function tunnel(bin, k) {
  let essais = 0, dejaUnLien = false;
  const lancer = () => {
    const proto = essais % 2 === 0 ? PROTOCOLE : (PROTOCOLE === 'http2' ? 'quic' : 'http2');
    let url = null, branche = false, fini = false;
    // 127.0.0.1 et non « localhost » : sous Windows, localhost peut viser ::1 (IPv6) et rater le serveur.
    const args = ['tunnel', '--url', `http://127.0.0.1:${PORT}`, '--no-autoupdate', '--protocol', proto, '--edge-ip-version', 'auto'];
    journal(`essai ${essais + 1} : cloudflared ` + args.join(' '));
    if (essais > 0) say(`  Nouvel essai Cloudflare (${essais + 1}, protocole ${proto})…`);
    const ch = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const delai = setTimeout(() => {
      if (branche || fini) return;
      if (!secoursDonne && !dejaUnLien) secours(`Cloudflare n'a pas réussi à ouvrir le lien en 45 s (${url ? 'adresse reçue, mais tunnel jamais branché' : 'aucune adresse reçue'}).`);
      try { ch.kill(); } catch {}
    }, 45000);
    const lire = (buf) => {
      for (const ligne of String(buf).split(/\r?\n/)) {
        if (ligne.trim()) journal('  cf | ' + ligne.trim());
        for (const [re, conseil] of CONSEILS) if (re.test(ligne) && !dejaDit.has(conseil)) { dejaDit.add(conseil); say('  [?] ' + conseil); }
        const m = ligne.match(URL_RE);
        if (m && !url) { url = m[0]; journal('adresse reçue (pas encore branchée) : ' + url); }
        else if (/Registered tunnel connection/i.test(ligne) && url && !branche) { branche = true; clearTimeout(delai); pret(url, k, dejaUnLien).then(() => { dejaUnLien = true; }); }
        else if (/ ERR |error/i.test(ligne) && !/Cannot determine default (configuration|origin certificate)/i.test(ligne)) journal('  (erreur) ' + ligne.trim().slice(0, 200));
      }
    };
    ch.stdout.on('data', lire); ch.stderr.on('data', lire);
    ch.on('error', (e) => say('  [X] cloudflared : ' + e.message));
    ch.on('exit', (code) => {
      fini = true; clearTimeout(delai); essais++;
      if (branche) say(`\n  [!] Le lien Cloudflare s'est coupé (code ${code}). Un nouveau lien arrive : il faudra le recoller dans LIVE Studio.`);
      else if (!secoursDonne && !dejaUnLien) secours(`Cloudflare n'a pas pu ouvrir le lien (cloudflared arrêté, code ${code}).`);
      if (essais >= 20) { say('  [X] Cloudflare échoue sans cesse : j\'arrête d\'essayer. Garde l\'adresse locale ci-dessus.'); return; }
      setTimeout(lancer, Math.min(60000, 5000 * essais));
    });
  };
  lancer();
}

// tunnel branché : on attend que l'adresse existe vraiment dans le DNS avant de la donner
async function pret(url, k, nouveau) {
  const nom = new URL(url).hostname;
  say('  Tunnel branché, vérification de l\'adresse…');
  let pc = null, cf = null;
  for (let i = 0; i < 10 && !pc; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    [pc, cf] = await Promise.all([dnsPc(nom), dnsCloudflare(nom)]);
    if (!pc && cf) viderCacheDns();   // Cloudflare la connaît déjà : on vide le cache DNS de Windows et on réessaie
  }
  journal(`DNS ${nom} : PC=${pc || 'introuvable'} Cloudflare=${cf}`);
  annoncer(url + '/?k=' + k, nouveau);
  if (!pc) {
    say('  [!] Ton PC ne trouve pas encore cette adresse' + (cf ? ', alors qu\'elle existe chez Cloudflare : ton DNS (box, VPN, antivirus, contrôle parental) la bloque.' : '.'));
    say('      Solution simple : prends l\'adresse locale ci-dessous. Ou mets le DNS 1.1.1.1 dans Windows (voir DEPANNAGE.md).');
    await secours('Lien https pas joignable depuis ce PC.');
  }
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
  verifier(lien).then(async (ok) => {
    if (ok === true) return say('  ✔ Le lien répond depuis Internet.');
    if (ok === 'cle') return say('  [X] Le lien répond mais refuse la clé : relance le live (le serveur lit cle_page.txt).');
    const local = await serveurLocal();
    if (!local) return say(`  [X] Le serveur du live ne répond pas sur cet ordinateur (port ${PORT}) : la fenêtre « Poste-Frontiere - serveur » est-elle ouverte, sans erreur ?`);
    say('  [!] Le serveur marche ici, mais le lien ne répond pas encore depuis Internet. Ouvre-le quand même dans ton navigateur :');
    say('      s\'il s\'affiche, c\'est bon. Sinon : coupe le VPN / l\'antivirus web, ou prends http://localtest.me:' + PORT + ' (choix 2).');
    say('      Le détail est dans lien_journal.txt : envoie ce fichier à Claude.');
  });
}

(async () => {
  try { fs.rmSync(LIEN_FILE, { force: true }); fs.rmSync(JOURNAL, { force: true }); } catch {}   // l'ancien lien ne marche plus
  say('  Lien https Cloudflare pour TikTok LIVE Studio (port ' + PORT + ', protocole ' + PROTOCOLE + ')');
  journal(`node ${process.version} ${process.platform}-${process.arch}`);
  const k = cle(); CLE = k;
  let bin = trouver();
  if (!bin) {
    say('  Téléchargement de l\'outil gratuit de Cloudflare (une seule fois, quelques dizaines de Mo)…');
    try { bin = await telecharger(); say('  ✔ cloudflared installé'); }
    catch (e) { say('  [X] ' + e.message + '\n      → Utilise http://localtest.me:' + PORT + ' dans LIVE Studio, ou installe cloudflared (site de Cloudflare).'); process.exitCode = 1; return; }
  }
  say('  Ouverture du lien… (10 à 45 s ; le lien ne s\'affiche qu\'une fois vraiment ouvert)');
  tunnel(bin, k);
})();
