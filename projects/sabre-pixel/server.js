// Sabre Pixel — serveur du live TikTok.
// Chaque commentaire met son auteur dans la file. À son tour, sa photo de profil devient un bloc qu'un sabre 3D découpe
// en cubes de plus en plus petits (jusqu'à 64×64) ; la photo apparaît, puis une finale fait tout voler en éclats. S'abonner ne change rien ; un cadeau agrandit la photo
// (réglable dans reglages.txt), sans que l'écran le demande. Le serveur tient la file, récupère les photos et pousse chaque tour à la page
// (1080×1920, capturée par TikTok LIVE Studio).
// Usage : node server.js           -> se connecte au live de @pseudo (pseudo_tiktok.txt)
//         node server.js --demo    -> faux spectateurs, faux abonnements, faux cadeaux (test sans live)
// Les tests chargent ce fichier comme un module (creerServeur) avec options injectées.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { isBad } = require('./lib/filtre');
const { FilePixel, tailleCadeau } = require('./lib/file');

const ICI = __dirname, PUB = path.join(ICI, 'public'), THREE_DIR = path.join(ICI, 'node_modules', 'three');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.flac': 'audio/flac', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const IMG_HOTES = /(^|\.)(tiktokcdn|tiktokcdn-us|tiktokcdn-eu|ibyteimg|muscdn|byteimg)\.com$/;
const THEMES = 5, NOMS_THEMES = ['DOJO', 'SAKURA', 'NÉON', 'BRAISE', 'GLACE'];
// ceintures : [passages, nom] — retenues d'un live à l'autre
const CEINTURES = [[1, 'BLANCHE'], [2, 'JAUNE'], [4, 'ORANGE'], [7, 'VERTE'], [12, 'BLEUE'], [20, 'MARRON'], [35, 'NOIRE']];
const FINALES = ['iai', 'forme', 'tranches', 'impact', 'tempete'];
// le sabre évolue avec le nombre de découpes du live : progrès commun à tout le live, qui ne redescend jamais (aucun lien avec les cadeaux)
const ACIERS = [[0, 'ACIER'], [8, 'JADE'], [20, 'RUBIS'], [40, 'OR'], [70, 'GLACE'], [110, 'AMÉTHYSTE'], [160, 'ARC-EN-CIEL']];
// matières : le chat en choisit une en écrivant son nom ; sinon elles tournent dans l'ordre (jamais liées aux cadeaux, jamais tirées au sort)
const MATIERES = { laque: /\b(laque|marbre)\b/, savon: /\bsavons?\b/, jade: /\bjade\b/, metal: /\b(metal|chrome|acier)\b/, glace: /\b(glace|givre|neige)\b/, neon: /\b(neon|fluo)\b/, lave: /\b(lave|volcan)\b/, chocolat: /\b(chocolat|choco)\b/ };

// ---------- réglages (reglages.txt, relu à chaque modification)
const REG_DEFAUT = { taille_commentaire: 64, taille_abonnement: 64, afficher_cadeaux: 'non', webcam: 'oui', mascotte: 'oui', cadeaux: '1:80, 10:96, 30:128, 100:160, 199:200', cadeau_128: '', cadeau_200: '',
  rejouer_minutes: 3, repasser_si_moins_de: 3, jauge_likes: 'auto', grande_fusion: 15, images_par_seconde: 'auto', taille_mega_bloc: 128, vote_decor: 6, objectif_abonnes: 10000, rediffusion: 'non', qualite: 'auto', vitesse: 100, turbo: 'oui', musique: 'oui', volume_musique: 60, journal_tiktok: 'non' };
const TAILLES = [16, 24, 32, 48, 64, 80, 96, 112, 128, 160, 200];
function lireReglages(fichier) {
  const r = { ...REG_DEFAUT };
  try { for (const l of fs.readFileSync(fichier, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([a-z_0-9]+)\s*[=:]\s*(.*?)\s*$/i); if (m && !l.trim().startsWith('#') && m[1].toLowerCase() in r) r[m[1].toLowerCase()] = m[2]; } } catch {}
  const num = (v, d, a, b) => { const x = +v; return Number.isFinite(x) && String(v).trim() !== '' ? Math.max(a, Math.min(b, x)) : d; };
  const taille = (v, d) => { const x = num(v, d, 8, 200); return TAILLES.reduce((p, c) => (Math.abs(c - x) < Math.abs(p - x) ? c : p)); };
  const oui = (v) => !/^(non|no|off|0|false)$/i.test(String(v).trim());
  // paliers de cadeaux : « pièces:taille » séparés par des virgules (ancien format cadeau_128 / cadeau_200 encore lu)
  let cadeaux = String(r.cadeaux).split(/[,;]/).map((x) => x.match(/^\s*(\d+)\s*[:=>-]+\s*(\d+)\s*$/)).filter(Boolean)
    .map((m) => ({ pieces: Math.round(num(m[1], 1, 1, 1e6)), taille: taille(m[2], 96) }));
  if (String(r.cadeau_128).trim() || String(r.cadeau_200).trim()) cadeaux = [{ pieces: Math.round(num(r.cadeau_128, 30, 1, 1e6)), taille: 128 }, { pieces: Math.round(num(r.cadeau_200, 100, 1, 1e6)), taille: 200 }];
  if (!cadeaux.length) cadeaux = [{ pieces: 1, taille: 96 }];
  cadeaux.sort((a, b) => a.pieces - b.pieces);
  return {
    paliers: { commentaire: taille(r.taille_commentaire, 64), abonnement: taille(r.taille_abonnement, 64), petitCadeau: cadeaux[0].taille, cadeaux },
    rejouerMs: num(r.rejouer_minutes, 3, 0, 600) * 60000, vitesse: num(r.vitesse, 100, 50, 200) / 100, turbo: oui(r.turbo ?? 'oui'), libreSous: num(r.repasser_si_moins_de, 3, 0, 50), rediff: oui(r.rediffusion ?? 'non'), afficherCadeaux: oui(r.afficher_cadeaux ?? 'non'), webcam: oui(r.webcam ?? 'oui'), mascotte: oui(r.mascotte ?? 'oui'),
    qualite: /^(auto|haute|moyenne|basse|eco)$/i.test(String(r.qualite || '').trim()) ? String(r.qualite).trim().toLowerCase() : 'auto',
    ips: /^\s*(30|60)\s*$/.test(String(r.images_par_seconde)) ? +String(r.images_par_seconde).trim() : 0,
    jaugeLikes: /^\s*auto\s*$/i.test(String(r.jauge_likes)) ? 0 : num(r.jauge_likes, 0, 0, 1e6), tailleFeu: taille(r.taille_mega_bloc, 128), objectif: Math.round(num(r.objectif_abonnes, 10000, 0, 1e8)), voteTous: Math.round(num(r.vote_decor, 6, 0, 100)), fusionTous: Math.round(num(r.grande_fusion, 15, 0, 200)),
    musique: oui(r.musique), volumeMusique: num(r.volume_musique, 60, 0, 100), journalTiktok: oui(r.journal_tiktok),
  };
}

// ---------- démo : pseudos inventés (les photos sont dessinées par la page)
const DEMO_NOMS = ['Inès_rose', 'karim.officiel', 'Lou 🌸', 'theo_mtl', 'Yasmine', 'nathan.prd', 'Sofia ✨', 'Mehdi93', 'clara.lune', 'Rayan', 'Jade_08',
  'adam.bzh', 'Léa', 'zakaria_x', 'Manon', 'Hugo.lgl', 'Maëlys', 'samy_dz', 'Chloé 🎀', 'Noah', 'emma.vbn', 'Ilyes', 'Romane', 'tom_tom', 'Anaïs',
  'Bilal', 'lola.ptt', 'Enzo_13', 'Camille', 'Nour ⭐', 'Lucas', 'Sarah', 'Wassim', 'Zoé', 'Axel.ski', 'Lina', 'Mathis', 'Jeanne', 'Kenza', 'Gabin'];

function creerServeur(options = {}) {
  const o = {
    dossier: ICI, donnees: process.env.DONNEES_DIR || path.join(ICI, 'donnees'), port: process.env.PORT !== undefined ? +process.env.PORT : 8766,
    demo: process.argv.includes('--demo'), live: true, horloge: Date.now, log: console.log, demoAuto: true, graine: +(process.env.GRAINE || 0) || null,
    utilisateur: process.env.TT_USER || lirePseudo(), finTourMaxMs: +(process.env.FIN_TOUR_MS || 45000),
    reglagesForces: process.env.SP_FORCE ? JSON.parse(process.env.SP_FORCE) : undefined,   // outil de dev (vidéo de démo)
    ...options,
  };
  const log = o.log, demo = o.demo, BOOT = crypto.randomBytes(4).toString('hex');
  fs.mkdirSync(o.donnees, { recursive: true });

  // réglages relus à chaud
  const REG_TXT = path.join(o.dossier, 'reglages.txt');
  const lire = () => ({ ...lireReglages(REG_TXT), ...(o.reglagesForces || {}) });
  let REG = lire();
  try { fs.watchFile(REG_TXT, { interval: 2000 }, () => { REG = lire(); file.rejouerMs = REG.rejouerMs; file.libreSous = REG.libreSous; log(`[RÉGLAGES] commentaire ${REG.paliers.commentaire}×${REG.paliers.commentaire} · abonnement ${REG.paliers.abonnement} · cadeaux ${REG.paliers.cadeaux.map((c) => c.pieces + ' pièces = ' + c.taille).join(', ')}`); envoyerTous(msgEtat()); }); } catch {}

  const file = new FilePixel({ horloge: o.horloge, rejouerMs: REG.rejouerMs, libreSous: REG.libreSous });
  let courant = null, finTour = null, pause = false, nTours = 0, theme = 0, lastRoom = null, conn = null, nChats = 0;
  const cumulCadeaux = new Map();   // pièces offertes par personne pendant ce live (un cadeau qui s'ajoute à d'autres peut passer un palier)

  // ---------- photos de profil : récupérées par le serveur (la page ne peut pas les lire directement sur le site de TikTok)
  // Plusieurs adresses par photo (TikTok en donne 2 ou 3) : on essaie dans l'ordre, la première image valide gagne.
  // En-têtes de navigateur : certains serveurs d'images de TikTok refusent une requête « nue ».
  const cacheImg = new Map(), photos = { ok: 0, echec: 0 }; let photosEcran = null, perfEcran = null;
  const chercher = o.chercherImage || (async (src) => {
    const r = await fetch(src, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      Referer: 'https://www.tiktok.com/', Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8' } });
    if (!r.ok) return null;
    return { type: r.headers.get('content-type') || '', data: Buffer.from(await r.arrayBuffer()) };
  });
  const imageValide = (v) => v && v.data && v.data.length > 60 && /^image\/(jpe?g|png|webp|gif|avif)/i.test(v.type || '') ? v : null;
  async function chercherImage(liste) {
    const srcs = [].concat(liste).filter((x) => { try { return IMG_HOTES.test(new URL(x).hostname); } catch { return false; } }).slice(0, 4);
    if (!srcs.length) return null;
    const cle = srcs[0];
    if (cacheImg.has(cle)) return cacheImg.get(cle);
    const p = (async () => { for (const src of srcs) { try { const v = imageValide(await chercher(src)); if (v) return v; } catch {} } return null; })();
    cacheImg.set(cle, p); if (cacheImg.size > 600) cacheImg.delete(cacheImg.keys().next().value);
    const v = await p;
    if (v) photos.ok++; else { photos.echec++; cacheImg.delete(cle); log(`[PHOTO] photo introuvable (${new URL(cle).hostname}) : portrait dessiné à la place`); }
    return v;
  }
  // /img?u=a&u=b… : la page n'a qu'une adresse à charger, le serveur fait les essais
  const imgUrl = (srcs) => { const l = [].concat(srcs || []).filter(Boolean).slice(0, 3); return l.length ? '/img?' + l.map((x) => 'u=' + encodeURIComponent(x)).join('&') : null; };
  const imgListe = (url) => { try { return url && url.startsWith('/img?') ? new URL(url, 'http://x').searchParams.getAll('u') : []; } catch { return []; } };
  const prechauffer = (user) => { const l = imgListe(user && user.avatar); if (l.length) chercherImage(l).catch(() => {}); };
  const imgSrc = (url) => imgListe(url)[0] || null;

  // ---------- photos cachées depuis la régie : la personne garde sa place, avec un portrait dessiné et « anonyme » (retenu d'un live à l'autre)
  const F_MASQUES = path.join(o.donnees, 'photos_cachees.json'); let masques = new Set();
  try { masques = new Set(JSON.parse(fs.readFileSync(F_MASQUES, 'utf8'))); } catch {}
  function masquer(id) {
    id = String(id || (courant && courant.id) || ''); if (!id || id.includes('#')) return false;
    masques.add(id); try { fs.writeFileSync(F_MASQUES, JSON.stringify([...masques].slice(-5000))); } catch (e) { log('[RÉGIE] liste non enregistrée : ' + e.message); }
    const cacher = (e) => { if (e) { e.avatar = null; e.name = 'anonyme'; } };
    cacher(file.trouver(id)); if (courant && courant.id === id) cacher(courant); if (courant && courant.gens) cacher(courant.gens.find((g) => g.id === id)); cacher(historique.find((h) => h.id === id)); cacher(detectives.get(id));
    log('[RÉGIE] photo cachée'); envoyerTous({ type: 'masquer', id }); envoyerFile(); envoyerTous({ type: 'top', liste: top() }); return true;
  }

  // ---------- clé du lien https (Cloudflare) : depuis Internet, la page ne s'ouvre qu'avec ?k=<cle_page.txt>
  let PAGE_KEY = null, pageKeyAt = 0;
  const pageKey = () => { if (Date.now() - pageKeyAt > 3000) { pageKeyAt = Date.now(); try { const k = fs.readFileSync(path.join(o.dossier, 'cle_page.txt'), 'utf8').trim(); PAGE_KEY = k.length >= 8 ? k : null; } catch { PAGE_KEY = null; } } return PAGE_KEY; };
  const fromInternet = (req) => !!(req.headers['cf-connecting-ip'] || req.headers['cf-ray'] || req.headers['x-forwarded-for']);
  const keyOk = (req, u) => { if (!fromInternet(req)) return true; const k = pageKey(); if (!k) return false;
    const ck = /(?:^|;\s*)pk=([^;]+)/.exec(req.headers.cookie || '');
    let ref = null; try { ref = new URL(req.headers.referer || '').searchParams.get('k'); } catch {}
    return u.searchParams.get('k') === k || ref === k || (ck && ck[1] === k); };

  function servirFichier(res, base, rel) {
    let f; try { f = path.join(base, path.normalize(decodeURIComponent(rel))); } catch { res.writeHead(400); return res.end(); }
    if (!f.startsWith(base + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  }
  const MUS_DIR = path.join(o.dossier, 'musique');
  const EXT_MUS = /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i;
  const pistes = () => { try { return fs.readdirSync(MUS_DIR).filter((n) => EXT_MUS.test(n)).sort((a, b) => a.localeCompare(b, 'fr')); } catch { return []; } };
  const etatMusique = () => ({ actif: REG.musique, volume: REG.volumeMusique, pistes: pistes() });
  const envoyerMusique = () => envoyerTous({ type: 'musique', ...etatMusique() });
  // écrit une valeur dans reglages.txt (la ligne existante est remplacée, sinon ajoutée) : la régie garde ses choix
  function ecrireReglage(cle, val) {
    let t = ''; try { t = fs.readFileSync(REG_TXT, 'utf8'); } catch {}
    const re = new RegExp('^([ \\t]*' + cle + '[ \\t]*[=:])[^\\r\\n]*', 'mi');   // jamais \s : il mangerait la fin de ligne (fichiers Windows)
    t = re.test(t) ? t.replace(re, `${cle}=${val}`) : t.replace(/\s*$/, '') + `\r\n${cle}=${val}\r\n`;
    try { fs.writeFileSync(REG_TXT, t); } catch (e) { log('[RÉGIE] reglages.txt non enregistré : ' + e.message); }
    REG = lire(); file.rejouerMs = REG.rejouerMs; file.libreSous = REG.libreSous; envoyerTous(msgEtat());
  }
  const nomPiste = (n) => path.basename(String(n || '')).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 120);
  function lireCorps(req, max) {
    return new Promise((ok, ko) => { const morceaux = []; let n = 0;
      req.on('data', (c) => { n += c.length; if (n > max) { ko(new Error('trop gros')); req.destroy(); } else morceaux.push(c); });
      req.on('end', () => ok(Buffer.concat(morceaux))); req.on('error', ko); });
  }
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  // API de la régie : seulement depuis cet ordinateur (jamais par le lien Internet)
  async function api(req, res, u) {
    if (fromInternet(req)) return json(res, 403, { erreur: 'régie réservée à l\'ordinateur du live' });
    if (u.pathname === '/api/statut') return json(res, 200, { demo, bilan: bilan(), connecte: !!lastRoom && !!conn, compte: o.utilisateur, tours: nTours, chats: nChats, pause,
      consignes: consignes(), courant: courant && { id: courant.id, name: courant.name, taille: courant.taille, avatar: courant.avatar, fusion: courant.pourquoi === 'fusion', revele: !!courant.revele }, file: file.apercu(12), musique: etatMusique(), vitesse: Math.round(REG.vitesse * 100), paliers: REG.paliers, turbo: REG.turbo, rediffusion: REG.rediff, qualite: REG.qualite, perf: perfEcran, afficherCadeaux: REG.afficherCadeaux, webcam: REG.webcam, mascotte: REG.mascotte,
      pistesPerso: pistes().length, photos: { ...photos, ecran: photosEcran },
      ecrans: [...wss.clients].filter((c) => c.pret).length });
    if (u.pathname === '/api/musique' && req.method === 'POST') {
      const nom = nomPiste(u.searchParams.get('nom'));
      if (!EXT_MUS.test(nom)) return json(res, 400, { erreur: 'formats acceptés : mp3, m4a, aac, ogg, opus, wav, flac' });
      try {
        const corps = await lireCorps(req, 80 * 1024 * 1024); if (!corps.length) return json(res, 400, { erreur: 'fichier vide' });
        fs.mkdirSync(MUS_DIR, { recursive: true }); const f = path.join(MUS_DIR, nom);
        fs.writeFileSync(f + '.part', corps); fs.renameSync(f + '.part', f);
        log(`[MUSIQUE] ajoutée : ${nom} (${(corps.length / 1048576).toFixed(1)} Mo)`); envoyerMusique(); return json(res, 200, { ok: true, nom });
      } catch (e) { return json(res, 413, { erreur: 'fichier refusé (80 Mo au plus) : ' + e.message }); }
    }
    if (u.pathname === '/api/musique' && req.method === 'DELETE') {
      const nom = nomPiste(u.searchParams.get('nom')), f = path.join(MUS_DIR, nom);
      if (!EXT_MUS.test(nom) || !fs.existsSync(f)) return json(res, 404, { erreur: 'introuvable' });
      fs.unlinkSync(f); log(`[MUSIQUE] retirée : ${nom}`); envoyerMusique(); return json(res, 200, { ok: true });
    }
    if (u.pathname === '/api/reglage' && req.method === 'POST') {
      let c; try { c = JSON.parse(String(await lireCorps(req, 4096))); } catch { return json(res, 400, { erreur: 'json' }); }
      const permis = { musique: (v) => (v ? 'oui' : 'non'), volume_musique: (v) => Math.max(0, Math.min(100, Math.round(+v || 0))), vitesse: (v) => Math.max(50, Math.min(200, Math.round(+v || 100))), turbo: (v) => (v ? 'oui' : 'non'), rediffusion: (v) => (v ? 'oui' : 'non'), afficher_cadeaux: (v) => (v ? 'oui' : 'non'), webcam: (v) => (v ? 'oui' : 'non'), mascotte: (v) => (v ? 'oui' : 'non'),
        taille_abonnement: (v) => ([16, 24, 32, 48, 64, 80, 96, 112, 128, 160, 200].includes(+v) ? +v : 64),
        qualite: (v) => (/^(auto|haute|moyenne|basse|eco)$/.test(String(v)) ? String(v) : 'auto') };
      if (!(c.cle in permis)) return json(res, 400, { erreur: 'réglage inconnu' });
      ecrireReglage(c.cle, permis[c.cle](c.valeur)); if (/^(musique|volume_musique)$/.test(c.cle)) envoyerMusique(); return json(res, 200, { ok: true });
    }
    if (u.pathname === '/api/action' && req.method === 'POST') {
      let c; try { c = JSON.parse(String(await lireCorps(req, 1024))); } catch { return json(res, 400, { erreur: 'json' }); }
      if (c.action === 'piste_suivante') envoyerTous({ type: 'piste_suivante' });
      else if (c.action === 'retirer') { const e = file.trouver(String(c.id || '')); if (!e || !file.retirer(e.id)) return json(res, 404, { erreur: 'plus dans la file' }); envoyerFile(); log(`[RÉGIE] ${e.name} retiré de la file`); }
      else if (c.action === 'masquer') { if (!masquer(c.id)) return json(res, 404, { erreur: 'personne à l\'écran' }); }
      else regie(c.action);
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { erreur: 'inconnu' });
  }

  const server = http.createServer(async (req, res) => {
    let u; try { u = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
    if (!keyOk(req, u)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Accès refusé : ouvre le lien complet affiché par la fenêtre « Sabre Pixel - lien https » (avec ?k=…).'); }
    if (fromInternet(req) && u.searchParams.get('k') === pageKey()) res.setHeader('Set-Cookie', 'pk=' + pageKey() + '; Path=/; Secure; SameSite=None');
    if (u.pathname === '/img') {
      const v = await chercherImage(u.searchParams.getAll('u'));
      if (!v) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': v.type, 'Cache-Control': 'max-age=3600', 'Access-Control-Allow-Origin': '*' }); return res.end(v.data);
    }
    if (u.pathname.startsWith('/api/')) return api(req, res, u);
    if (u.pathname === '/regie') { if (fromInternet(req)) { res.writeHead(403); return res.end(); } return servirFichier(res, PUB, 'regie.html'); }
    if (u.pathname === '/musique/liste.json') { res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(pistes())); }
    if (u.pathname.startsWith('/musique/')) return servirFichier(res, MUS_DIR, u.pathname.slice('/musique/'.length));
    if (u.pathname.startsWith('/vendor/three/')) return servirFichier(res, THREE_DIR, u.pathname.slice('/vendor/three/'.length));
    if (u.pathname.startsWith('/lib/') && u.pathname === '/lib/file.js') return servirFichier(res, path.join(ICI, 'lib'), 'file.js');
    if (u.pathname === '/regie.html' && fromInternet(req)) { res.writeHead(403); return res.end(); }
    return servirFichier(res, PUB, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
  });
  const wss = new WebSocketServer({ server, verifyClient: (info) => keyOk(info.req, new URL(info.req.url, 'http://x')) });
  const envoyerTous = (m) => { const s = JSON.stringify(m); for (const c of wss.clients) if (c.readyState === 1) c.send(s); };
  const msgEtat = () => ({ type: 'etat', ips: REG.ips, jauge: msgJauge(), top: top(), fusionDans: fusionDans(), sabre: sabre(), boot: BOOT, demo, pause, paliers: REG.paliers, vitesse: REG.vitesse, qualite: REG.qualite, afficherCadeaux: REG.afficherCadeaux, webcam: REG.webcam, mascotte: REG.mascotte, musique: etatMusique(),
    file: file.apercu(5), courant: courant && { ...courant } });
  const envoyerFile = () => envoyerTous({ type: 'file', ...file.apercu(5) });

  wss.on('connection', (ws, req) => {
    ws.send(JSON.stringify(msgEtat()));
    ws.on('message', (b) => {
      let m; try { m = JSON.parse(b); } catch { return; }
      if (m.type === 'pret') { ws.pret = true; if (objectif()) ws.send(JSON.stringify({ type: 'objectif', objectif: objectif() })); if (courant) ws.send(JSON.stringify({ type: 'tour', ...courant })); else lancerSuivant(); }
      else if (m.type === 'fini' && courant && m.id === courant.id) { if (m.photos) photosEcran = { reelles: +m.photos.reelles || 0, dessinees: +m.photos.dessinees || 0 }; terminerTour(); }
      else if (m.type === 'regie' && !fromInternet(req)) regie(m.action);
      else if (m.type === 'erreur') log('[PAGE] ' + String(m.texte).slice(0, 200));
      else if (m.type === 'revele' && courant && m.id === courant.id) courant.revele = true;
      else if (m.type === 'perf') perfEcran = { ips: +m.ips || 0, cible: +m.cible || 30, profil: String(m.profil || '').slice(0, 12), gpu: String(m.gpu || '').slice(0, 160), ms: +m.ms || 0, logiciel: !!m.logiciel, t: Date.now() };
      else if (m.type === 'ecran') log(`Écran connecté : ${m.l}×${m.h}${m.l < 1000 ? ' — règle la source sur 1080 × 1920 dans LIVE Studio' : ' · image nette'}`);
    });
  });

  // ---------- tours
  function lancerSuivant() {
    if (courant || pause) return;
    if (![...wss.clients].some((c) => c.pret && c.readyState === 1)) return;   // pas d'écran : on attend qu'il se connecte
    if (fusionDans() === 0) return lancerFusion();
    const e = file.suivant(); envoyerFile();
    if (!e) { envoyerTous({ type: 'attente' }); prevoirRediff(); return; }
    nRediff = 0;
    nTours++; nDepuisFusion++; const forge = acierSuivi(); theme = themeVote ?? (theme + 1) % THEMES; themeVote = null;
    // méga bloc (jauge de likes pleine) : le prochain bloc passe en grand, cadeau de tout le live
    let feu = false; if (feuEnAttente) { feuEnAttente = false; feu = true; if (REG.tailleFeu > e.taille) e.taille = REG.tailleFeu; envoyerJauge(); }
    // file longue : les tours s'accélèrent un peu pour que tout le monde passe (turbo=non dans reglages.txt pour l'éviter)
    const turbo = REG.turbo ? (file.total >= 15 ? 1.4 : file.total >= 6 ? 1.2 : 1) : 1;
    courant = { id: e.id, name: e.name, avatar: e.avatar, taille: e.taille, theme, matiere: matiereDe(e.id), choisie: voeux.has(e.id), finale: finaleSuivante(), n: nTours, pourquoi: e.pourquoi, turbo, passage: (passages.get(e.id) || 0) + 1, ceinture: ceinture(e.id), devines: [], feu, acier: forge.i, debut: Date.now() };
    log(`[TOUR ${nTours}] ${e.name} · ${e.taille}×${e.taille} (${e.pourquoi}) · reste ${file.total}`);
    voeux.delete(e.id); if (courant.ceinture.neuf) dire(`${e.name} passe CEINTURE ${courant.ceinture.nom} : félicite cette personne.`);
    if (feu) moment('Méga bloc'); else if (courant.finale === 'forme') moment('Métamorphose');
    if (forge.neuf) { moment(`Le sabre évolue : ${forge.nom}`); log(`[SABRE] ${forge.nom}`); dire(`Le sabre vient d'évoluer : ${forge.nom} ! Félicite tout le live.`); envoyerTous({ type: 'acier', ...forge }); }
    envoyerTous({ type: 'tour', ...courant }); envoyerTous({ type: 'fusion_dans', n: fusionDans(), sabre: sabre() });
    if (REG.voteTous > 0 && nTours % REG.voteTous === 0) lancerVote();
    clearTimeout(finTour); finTour = setTimeout(() => { if (courant && courant.id === e.id) { log('[TOUR] pas de fin reçue de la page : suivant'); terminerTour(); } }, o.finTourMaxMs);
  }
  // ---------- le sabre du live : ACIER → JADE → RUBIS → OR → GLACE → AMÉTHYSTE → ARC-EN-CIEL
  let nCoupes = 0, iAcier = 0; const pasAcier = o.pasAcier ?? REG.pasAcier ?? 1;
  const seuilAcier = (i) => Math.ceil(ACIERS[i][0] * pasAcier);
  function acierSuivi() { nCoupes++; const i = ACIERS.findLastIndex((_, k) => nCoupes > seuilAcier(k)), neuf = i > iAcier; iAcier = Math.max(iAcier, i); return { i: iAcier, nom: ACIERS[iAcier][1], neuf }; }
  const sabre = () => ({ i: iAcier, nom: ACIERS[iAcier][1], prochain: ACIERS[iAcier + 1] ? ACIERS[iAcier + 1][1] : null, dans: ACIERS[iAcier + 1] ? seuilAcier(iAcier + 1) + 1 - nCoupes : 0 });
  // ---------- variété : matière (choisie par la personne, sinon à tour de rôle) et finale (jamais deux fois la même de suite)
  const voeux = new Map(), nomsMat = Object.keys(MATIERES); let nMat = 0, nFin = 0;
  const matiereDe = (id) => voeux.get(id) || nomsMat[nMat++ % nomsMat.length];
  const finaleSuivante = () => FINALES[nFin++ % FINALES.length];
  const matiereDemandee = (texte) => { const t = plat(texte); return nomsMat.find((k) => MATIERES[k].test(t)) || null; };
  // ---------- GRANDE FUSION : tous les N tours, les photos des derniers passés forment un seul bloc géant (gratuit, pour tout le monde)
  let nDepuisFusion = 0;
  const fusionDans = () => (REG.fusionTous > 0 ? (historique.length < 4 ? Math.max(1, REG.fusionTous - nDepuisFusion) : Math.max(0, REG.fusionTous - nDepuisFusion)) : null);
  function lancerFusion() {
    nDepuisFusion = 0; nTours++; theme = (theme + 1) % THEMES; const n = historique.length >= 16 ? 4 : historique.length >= 9 ? 3 : 2, gens = historique.slice(-n * n);
    courant = { id: 'fusion#' + nTours, name: 'VOUS TOUS !', avatar: null, gens: gens.map(({ id, name, avatar }) => ({ id, name, avatar })), cases: n, taille: n === 3 ? 96 : 128, theme, matiere: 'laque', finale: 'forme', n: nTours, pourquoi: 'fusion', turbo: 1, acier: iAcier, debut: 0 };
    moment(`Grande fusion, ${gens.length} photos`); log(`[GRANDE FUSION] ${gens.length} personnes`); envoyerTous({ type: 'tour', ...courant }); envoyerTous({ type: 'fusion_dans', n: fusionDans(), sabre: sabre() });
    clearTimeout(finTour); finTour = setTimeout(() => { if (courant && courant.pourquoi === 'fusion') terminerTour(); }, o.finTourMaxMs);
  }
  // ---------- prompteur de la régie : quoi dire maintenant (la présence du créateur est ce qui protège le mieux le live)
  const consignesListe = [];
  const dire = (txt) => { consignesListe.unshift({ t: Date.now(), txt }); if (consignesListe.length > 12) consignesListe.pop(); };
  const RELANCES = ['Lis un commentaire à voix haute et réponds-lui.', 'Demande : « vous venez d\'où ce soir ? »', 'Explique la règle en une phrase : un commentaire, et ta photo est découpée en cubes.', 'Demande quelle matière ils préfèrent : jade, lave, savon…', 'Raconte ce que tu fais aujourd\'hui, dix secondes suffisent.', 'Demande quel décor est le plus beau.', 'Félicite les détectives du classement par leur pseudo.'];
  function consignes() {
    const t = Date.now(), l = [];
    if (courant && courant.pourquoi !== 'fusion' && courant.pourquoi !== 'rediff') l.push(courant.revele ? `Salue ${courant.name} à voix haute${courant.passage > 1 ? ` (${courant.passage}e passage)` : ''}.` : 'Demande : « qui reconnaît cette photo ? »');
    if (courant && courant.pourquoi === 'fusion') l.push('GRANDE FUSION : remercie tout le monde, cite deux ou trois pseudos.');
    if (vote) l.push('Vote en cours : annonce les trois décors.');
    const fd = fusionDans(); if (fd !== null && fd > 0 && fd <= 3) l.push(`Annonce la grande fusion : encore ${fd} photo${fd > 1 ? 's' : ''}.`);
    for (const c of consignesListe) if (t - c.t < 45000 && l.length < 4) l.push(c.txt);
    if (l.length < 4) l.push(RELANCES[Math.floor(t / 25000) % RELANCES.length]);
    return l;
  }
  // ---------- rediffusion : live calme, file vide depuis quelques secondes → on rejoue la photo d'un spectateur
  // qui a déjà joué (vrais spectateurs de ce live uniquement). Un commentaire passe toujours avant.
  // ---------- ceintures : le nombre de passages est retenu d'un live à l'autre (seulement une empreinte du compte, un nombre et une date ;
  // oublié après 120 jours sans venir). C'est la fidélité au jeu qui compte : ni abonnement, ni partage, ni cadeau ne font monter.
  const F_CEINT = path.join(o.donnees, 'ceintures.json'), carnet = new Map(), JOUR = 864e5; let tCeint = null;
  if (!demo) try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(F_CEINT, 'utf8')))) if (Array.isArray(v) && Date.now() - v[1] < 120 * JOUR) carnet.set(k, v); } catch {}
  const empreinte = (id) => crypto.createHash('sha256').update('sabre' + id).digest('hex').slice(0, 16);
  const ecrireCeintures = () => { clearTimeout(tCeint); tCeint = null; if (demo) return; try { fs.writeFileSync(F_CEINT + '.part', JSON.stringify(Object.fromEntries(carnet))); fs.renameSync(F_CEINT + '.part', F_CEINT); } catch (e) { log('[CEINTURES] non enregistrées : ' + e.message); } };
  function ceinture(id, compter = false) {   // rang au passage en cours ; neuf = elle vient de changer
    const k = empreinte(id), av = (carnet.get(k) || [0])[0], n = av + 1, rang = (x) => CEINTURES.findLastIndex((c) => x >= c[0]), i = rang(n);
    if (compter) { carnet.delete(k); carnet.set(k, [n, Date.now()]); if (carnet.size > 20000) carnet.delete(carnet.keys().next().value); if (!tCeint) tCeint = setTimeout(ecrireCeintures, 5000); }
    return { i, nom: CEINTURES[i][1], n, neuf: i > 0 && rang(av) < i, dans: CEINTURES[i + 1] ? CEINTURES[i + 1][0] - n : 0, suivante: CEINTURES[i + 1] ? CEINTURES[i + 1][1] : null };
  }
  // ---------- objectif d'abonnés : simple compteur (le vrai total du compte), sans rien demander ni rien donner en échange
  const suivi = { abonnes: demo ? +(process.env.DEMO_ABONNES ?? 9874) || null : null, nouveaux: 0, pic: 0, debut: Date.now() };
  const objectif = () => (REG.objectif > 0 && suivi.abonnes ? { abonnes: suivi.abonnes, but: REG.objectif } : null);
  const poserAbonnes = (v) => { v = +v; if (Number.isFinite(v) && v > 0) { suivi.abonnes = v; envoyerTous({ type: 'objectif', objectif: objectif() }); } };
  function nouvelAbonne(total) { suivi.nouveaux++; const av = suivi.abonnes; if (+total > 0) suivi.abonnes = +total; else if (av) suivi.abonnes++; if (!suivi.abonnes) return; const p = suivi.abonnes >= 1000 ? 100 : 50; envoyerTous({ type: 'objectif', objectif: objectif() });
    if (av && Math.floor(av / p) < Math.floor(suivi.abonnes / p)) { const n = Math.floor(suivi.abonnes / p) * p; dire(`On vient de passer ${n} abonnés : remercie tout le monde.`); envoyerTous({ type: 'notif', prio: true, texte: `🎉 ${n.toLocaleString('fr')} : merci à vous tous !` }); } }
  // ---------- moments forts : l'heure exacte dans le live (pour retrouver le passage dans la rediffusion et en faire une vidéo courte)
  const F_MOMENTS = path.join(o.donnees, 'moments_forts.txt'), moments = [];
  function moment(texte) { const s = Math.max(0, Math.floor((Date.now() - suivi.debut) / 1000)), t = [s / 3600, (s / 60) % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':'); moments.unshift({ t, texte }); if (moments.length > 30) moments.pop(); if (!demo) fs.appendFile(F_MOMENTS, `${t}  ${texte}\n`, () => {}); }
  const nouveauCarnet = () => { suivi.debut = Date.now(); suivi.nouveaux = 0; suivi.pic = 0; moments.length = 0; if (!demo) fs.appendFile(F_MOMENTS, `\n=== connecté au live le ${new Date().toLocaleString('fr')} (les heures partent d'ici) ===\n`, () => {}); };
  const bilan = () => { const h = Math.max(1 / 6, (Date.now() - suivi.debut) / 36e5), parHeure = suivi.nouveaux / h, reste = suivi.abonnes && REG.objectif ? Math.max(0, REG.objectif - suivi.abonnes) : null; return { abonnes: suivi.abonnes, objectif: REG.objectif, nouveaux: suivi.nouveaux, pic: suivi.pic, parHeure: Math.round(parHeure * 10) / 10, heures: reste !== null && parHeure > 0 ? Math.ceil(reste / parHeure) : null, connus: carnet.size, moments: moments.slice(0, 6) }; };
  const historique = [];   // derniers passés {id, name, avatar}
  let tRediff = null, nRediff = 0;
  function prevoirRediff() {
    clearTimeout(tRediff);
    if (!REG.rediff || demo || nRediff >= 40 || historique.length < 1) return;
    tRediff = setTimeout(() => {
      if (courant || pause || file.total) return;
      if (![...wss.clients].some((c) => c.pret && c.readyState === 1)) return;
      const choix = historique.filter((h) => h.id !== dernierId);
      const h = (choix.length ? choix : historique)[Math.floor(Math.random() * (choix.length || historique.length))];
      nRediff++; nTours++; theme = (theme + 1) % THEMES;
      courant = { id: h.id + '#r' + nTours, name: h.name, avatar: h.avatar, taille: REG.paliers.commentaire, theme, matiere: matiereDe(h.id), finale: finaleSuivante(), n: nTours, pourquoi: 'rediff', turbo: 1, acier: iAcier };
      log(`[REDIFF] ${h.name} (file vide)`);
      envoyerTous({ type: 'tour', ...courant });
      clearTimeout(finTour); finTour = setTimeout(() => { if (courant && courant.pourquoi === 'rediff') terminerTour(); }, o.finTourMaxMs);
    }, o.rediffMs ?? 8000);
  }
  let dernierId = null;
  // ---------- rétention
  const passages = new Map();     // id → nombre de passages sur ce live (« 2e PASSAGE ! »)
  const devineurs = new Map();    // id → nombre de bonnes réponses à « DEVINE QUI ? »
  const plat = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // un commentaire « devine » si, avant la révélation, il contient le pseudo du joueur en cours (ou un mot de 4 lettres et plus de ce pseudo)
  function devine(texte, nom) {
    const t = plat(texte), n = plat(nom); if (!t || n.length < 3 || n === 'anonyme') return false;
    if ((' ' + t + ' ').includes(' ' + n + ' ') || t.replace(/ /g, '').includes(n.replace(/ /g, ''))) return true;
    const mots = new Set(t.split(' ')); return n.split(' ').some((m) => m.length >= 4 && mots.has(m));
  }
  let tBienvenue = 0, tEntree = 0, moyTour = 14000;
  // attente estimée pour la n-ième place : « ~40 s », « ~3 min »
  const attenteTxt = (pos) => { const s = Math.max(10, Math.round(pos * moyTour / 1000)); return s < 60 ? `~${Math.ceil(s / 10) * 10} s` : `~${Math.round(s / 60)} min`; };
  // ---------- jauge de likes « MÉGA BLOC » : les taps de tout le live remplissent la jauge ; pleine → le prochain bloc passe en grand
  let likes = 0, nFeux = 0, feuEnAttente = false, spectateurs = 0, tJauge = 0, tapsJauge = 0, minuterieJauge = null;
  const seuilLikes = () => REG.jaugeLikes > 0 ? REG.jaugeLikes : Math.max(150, Math.min(3000, Math.round(spectateurs * 15 / 50) * 50));
  const msgJauge = () => ({ type: 'jauge', likes, seuil: seuilLikes(), feu: feuEnAttente, taille: REG.tailleFeu });
  function envoyerJauge() {   // au plus ~3 fois par seconde
    clearTimeout(minuterieJauge); const t = Date.now();
    const go = () => { tJauge = Date.now(); envoyerTous({ ...msgJauge(), taps: tapsJauge }); tapsJauge = 0; };
    if (t - tJauge > 330) go(); else minuterieJauge = setTimeout(go, 330 - (t - tJauge));
  }
  function like(user, n = 1) {
    n = Math.max(1, Math.min(500, Math.round(+n || 1))); likes += n; tapsJauge += n;
    const s = seuilLikes();
    if (likes >= s && !feuEnAttente) {
      likes = 0; nFeux++; feuEnAttente = true; log(`[MÉGA BLOC] n°${nFeux} (${s} likes)`);
      envoyerTous({ type: 'feu', n: nFeux, taille: REG.tailleFeu, name: user ? user.name : '', avatar: user ? user.avatar : null });
    } else if (likes >= s) likes = s;   // déjà un méga bloc en attente : la jauge reste pleine
    envoyerJauge();
  }
  // ---------- classement « TOP DÉTECTIVES » (bonnes réponses à « DEVINE QUI ? » pendant ce live)
  const detectives = new Map();   // id → {name, avatar, n}
  const top = () => [...detectives.values()].sort((a, b) => b.n - a.n).slice(0, 3).map(({ name, avatar, n }) => ({ name, avatar, n }));
  // ---------- vote du décor : « PROCHAIN DÉCOR ? écris 1, 2 ou 3 » pendant 20 s
  let vote = null, themeVote = null, nVotes = 0;
  function lancerVote() {
    if (vote) return; const duree = o.voteMs ?? (+process.env.SP_VOTE_MS || 20000);
    const libres = Array.from({ length: THEMES }, (_, i) => (theme + 1 + i + nVotes) % THEMES).filter((i) => i !== theme); nVotes++;
    vote = { choix: libres.slice(0, 3), compte: [0, 0, 0], votants: new Set(), fin: Date.now() + duree };
    envoyerTous({ type: 'vote', choix: vote.choix, compte: vote.compte, resteMs: duree });
    vote.t = setTimeout(finirVote, duree);
  }
  function finirVote() {
    if (!vote) return; let gagnant = null; const c = vote.compte, max = Math.max(...c); clearTimeout(vote.t);
    if (max > 0) { const ex = c.map((x, i) => (x === max ? i : -1)).filter((i) => i >= 0); gagnant = ex[Math.floor(Math.random() * ex.length)]; themeVote = vote.choix[gagnant]; }
    log(`[VOTE] ${c.join(' / ')} → ${themeVote === null ? 'aucun vote' : 'décor ' + NOMS_THEMES[themeVote]}`);
    envoyerTous({ type: 'vote_fin', choix: vote.choix, compte: c, gagnant }); vote = null;
  }
  let tVote = 0;
  function voter(user, texte) {
    const m = String(texte || '').trim().match(/^([123])(?:\D.{0,20})?$/u); if (!vote || !m || vote.votants.has(user.id)) return false;
    vote.votants.add(user.id); vote.compte[+m[1] - 1]++;
    const t = Date.now(); if (t - tVote > 250) { tVote = t; envoyerTous({ type: 'vote', choix: vote.choix, compte: vote.compte, resteMs: Math.max(0, vote.fin - t) }); }
    return true;
  }
  // ---------- « place ? » : la personne demande où elle en est
  const tPlace = new Map();
  const demandePlace = (t) => /^(ma )?(place|position)( \?)?$|^mon tour$|^c est quand$|^quand$|^je suis ou$|^\?+$/.test(plat(t) || (String(t).trim().match(/^\?+$/) ? '?' : ''));
  let tPartage = 0;
  function partage(user) {   // merci, sans récompense (récompenser un partage = engagement « acheté » pour TikTok)
    if (!user) return false; const t = Date.now(); if (t - tPartage < 5000) return false; tPartage = t;
    envoyerTous({ type: 'notif', texte: `🔗 ${user.name} partage le live, merci !`, name: user.name, avatar: user.avatar }); return true;
  }
  function bienvenue(user) {   // un « bienvenue » à l'écran, au plus toutes les 6 s, seulement quand la file est courte
    if (!user || demo && !o.bienvenueDemo) return false; const t = Date.now();
    if (t - tBienvenue < 6000 || file.total >= 12) return false; tBienvenue = t;
    envoyerTous({ type: 'notif', texte: `👋 Bienvenue ${user.name} ! Commente pour passer`, name: user.name, avatar: user.avatar }); return true;
  }
  function terminerTour() {
    if (courant && courant.debut) { const d = Date.now() - courant.debut; if (d > 3000 && d < 60000) moyTour = moyTour * 0.75 + d * 0.25; }
    if (courant && courant.pourquoi !== 'rediff' && courant.pourquoi !== 'fusion') { passages.set(courant.id, (passages.get(courant.id) || 0) + 1); ceinture(courant.id, true); if (passages.size > 5000) passages.delete(passages.keys().next().value); dernierId = courant.id; const i = historique.findIndex((h) => h.id === courant.id); if (i >= 0) historique.splice(i, 1);
      historique.push({ id: courant.id, name: courant.name, avatar: courant.avatar }); if (historique.length > 30) historique.shift(); } clearTimeout(finTour); courant = null; setTimeout(lancerSuivant, 60); }
  function proposer(user, taille, pourquoi, texte) {
    const r = file.ajouter(user, taille, pourquoi);
    if (!r.ok) return r;
    prechauffer(user);   // la photo est téléchargée dès l'entrée dans la file : elle est prête quand son tour arrive
    if (r.monte && texte) envoyerTous({ type: 'notif', texte, name: user.name, avatar: user.avatar, taille });
    envoyerFile();
    if (!courant) lancerSuivant();
    return r;
  }
  let tDoigt = 0;
  function chat(user, texte) {
    if (!user) return null;
    // chaque commentaire fait une petite entaille de lumière sur le bloc : la personne voit tout de suite que le live lui répond (au plus 6 par seconde)
    if (Date.now() - tDoigt > 160) { tDoigt = Date.now(); envoyerTous({ type: 'doigt' }); }
    const voulu = matiereDemandee(texte); if (voulu) { voeux.set(user.id, voulu); if (voeux.size > 3000) voeux.delete(voeux.keys().next().value); }
    // « DEVINE QUI ? » : les 3 premiers qui trouvent le pseudo avant la révélation sont félicités
    if (courant && !courant.revele && courant.pourquoi !== 'rediff' && courant.pourquoi !== 'fusion' && courant.id !== user.id && courant.devines && courant.devines.length < 3
      && !courant.devines.includes(user.id) && devine(texte, courant.name)) {
      courant.devines.push(user.id); const n = (devineurs.get(user.id) || 0) + 1; devineurs.set(user.id, n);
      const premier = top()[0]; detectives.set(user.id, { name: user.name, avatar: user.avatar, n }); if (detectives.size > 3000) detectives.delete(detectives.keys().next().value);
      const nouveauChef = n >= 2 && (!premier || premier.name !== user.name) && top()[0].name === user.name;
      envoyerTous({ type: 'top', liste: top() });
      log(`[DEVINE] ${user.name} a trouvé ${courant.name}`); dire(`Bravo à ${user.name} qui a deviné.`);
      envoyerTous({ type: 'notif', prio: true, texte: nouveauChef ? `👑 ${user.name} prend la tête des détectives (${n}) !` : `🎯 ${user.name} a deviné !` + (n > 1 ? ` (${n})` : ''), name: user.name, avatar: user.avatar });
    }
    voter(user, texte);
    const connu = passages.has(user.id), r = proposer(user, REG.paliers.commentaire, 'commentaire');
    if (r && r.nouveau && !connu && file.total < 25) { const c = ceinture(user.id); dire(c.n > 1 ? `${user.name} est de retour (ceinture ${c.nom.toLowerCase()}) : souhaite-lui la bienvenue.` : `Dis bonjour à ${user.name}, première fois ici.`); }
    // entrée dans la file : « X entre au dojo · n°4 » (au plus une toutes les 2 s, pas quand la file déborde)
    if (r && r.nouveau && file.total < 40 && Date.now() - tEntree > 2000) { tEntree = Date.now(); const pos = file.position(user.id);
      if (pos > 1) envoyerTous({ type: 'notif', texte: `${user.name} ${voulu ? `veut un bloc ${{ metal: 'MÉTAL', neon: 'NÉON' }[voulu] || voulu.toUpperCase()}` : 'entre au dojo'} · n°${pos} · ${attenteTxt(pos)}`, name: user.name, avatar: user.avatar }); }
    else if (demandePlace(texte) && Date.now() - (tPlace.get(user.id) || 0) > 20000) {
      tPlace.set(user.id, Date.now()); if (tPlace.size > 3000) tPlace.delete(tPlace.keys().next().value);
      const pos = file.position(user.id);
      envoyerTous({ type: 'notif', prio: true, texte: courant && courant.id === user.id ? `${user.name} : c'est ton tour !` : pos ? `${user.name} : tu es n°${pos} · ${attenteTxt(pos)}` : `${user.name} : ta photo est déjà passée, recommente dans un moment !`, name: user.name, avatar: user.avatar });
    }
    return r;
  }
  function follow(user) {
    if (!user) return null;
    const t = REG.paliers.abonnement;
    // sans avantage (taille_abonnement = taille_commentaire, réglage par défaut) : un abonnement ne donne RIEN à l'écran
    // (ni place, ni taille) : simple merci. Récompenser un abonnement est vu par TikTok comme de l'engagement « acheté ».
    if (!(t > REG.paliers.commentaire)) { envoyerTous({ type: 'notif', texte: `Merci ${user.name} pour l'abonnement !`, name: user.name, avatar: user.avatar, taille: t }); return { ok: false, raison: 'sans avantage' }; }
    const r = proposer(user, t, 'abonnement', `${user.name} passe en ${t}×${t} !`);
    if (r && r.nouveau) envoyerTous({ type: 'notif', texte: `${user.name} s'abonne : ${t}×${t} !`, name: user.name, avatar: user.avatar, taille: t });
    return r;
  }
  function cadeau(user, pieces, nom = '') {
    if (!user) return null;
    const total = (cumulCadeaux.get(user.id) || 0) + Math.max(1, +pieces || 1); cumulCadeaux.set(user.id, total);
    if (cumulCadeaux.size > 5000) cumulCadeaux.delete(cumulCadeaux.keys().next().value);
    const t = tailleCadeau(total, REG.paliers);
    log(`[CADEAU] ${user.name} : ${nom || 'cadeau'} ${pieces} pièce(s) (total ${total}) → ${t}×${t}`);
    const r = proposer(user, t, 'cadeau', REG.afficherCadeaux ? `${user.name} passe en ${t}×${t} !` : '');
    if (r && r.nouveau) envoyerTous({ type: 'notif', texte: REG.afficherCadeaux ? `Merci ${user.name} : ${t}×${t} !` : `Merci ${user.name} ! 💛`, name: user.name, avatar: user.avatar, taille: t });
    return r;
  }
  function regie(action) {
    if (action === 'pause') { pause = !pause; log(pause ? '[RÉGIE] pause' : '[RÉGIE] reprise'); envoyerTous({ type: 'pause', pause }); if (!pause && !courant) lancerSuivant(); }
    else if (action === 'suivant') { log('[RÉGIE] tour passé'); if (courant) terminerTour(); else lancerSuivant(); }
    else if (action === 'vider') { file.vider(); envoyerFile(); log('[RÉGIE] file vidée'); }
    else if (action === 'musique') envoyerTous({ type: 'musique_bascule' });
    else if (action === 'demo' && !demo) log('[RÉGIE] démo refusée pendant un vrai live : de faux spectateurs à l\'écran seraient pris pour de la triche par TikTok');
  }

  // ---------- TikTok
  const nomPropre = (n) => String(n || '').replace(/[ㅤᅟᅠﾠ￰-￿​-‏⁠-⁯]/g, '').trim();
  function toUser(u) {
    if (!u) return null;
    const handle = u.uniqueId || u.displayId || '', id = handle || String(u.userId || u.id || '') || u.nickname; if (!id) return null;
    const nick = nomPropre(u.nickname), name0 = /[\p{L}\p{N}]/u.test(nick) && nick.length <= 24 ? nick : (/[\p{L}\p{N}]/u.test(handle) ? handle : 'anonyme');
    const listes = [u.avatarLarge, u.avatarMedium, u.avatarThumb, u.profilePicture].map((a) => a?.urlList || a?.url || []);
    const toutes = listes.flat().filter((x) => typeof x === 'string');
    // jpeg d'abord, puis webp/png ; jamais .heic (Chrome ne sait pas l'afficher) ; plus grande photo d'abord (avatarLarge)
    const ok = [...new Set(toutes.filter((x) => /^https:\/\//.test(x) && !/\.heic/i.test(x)))];
    const tri = [...ok.filter((x) => /\.jpe?g/i.test(x)), ...ok.filter((x) => /\.(webp|png)/i.test(x)), ...ok.filter((x) => !/\.(jpe?g|webp|png)/i.test(x))];
    if (masques.has(String(id))) return { id: String(id), name: 'anonyme', avatar: null };
    return { id: String(id), name: isBad(name0) || isBad(handle) ? 'anonyme' : name0, avatar: imgUrl(tri) };
  }
  function lireCadeau(d) {
    const g = d.gift || d.giftDetails || d.extendedGiftInfo || {};
    const type = g.type ?? g.giftType ?? d.giftType;
    if (type === 1 && !d.repeatEnd) return null;   // série en cours : on compte à la fin de la série
    const valeur = +(g.diamondCount ?? d.diamondCount ?? d.extendedGiftInfo?.diamond_count) || 1;
    return { pieces: Math.max(1, valeur * Math.max(1, +d.repeatCount || 1)), nom: g.name || d.giftName || '' };
  }
  const JOURNAL_TT = path.join(o.donnees, 'journal_tiktok.jsonl'); let journalTaille = -1;
  function journalBrut(type, d) {
    if (!REG.journalTiktok) return;
    if (journalTaille < 0) { try { journalTaille = fs.statSync(JOURNAL_TT).size; } catch { journalTaille = 0; } log(`[ESSAI] journal TikTok brut : ${JOURNAL_TT}`); }
    if (journalTaille > 20e6) return;
    let l; try { l = JSON.stringify({ t: new Date().toISOString(), type, d }, (k, v) => (typeof v === 'string' && v.length > 300 ? v.slice(0, 300) + '…' : v)) + '\n'; } catch { return; }
    journalTaille += l.length; fs.appendFile(JOURNAL_TT, l, () => {});
  }
  function aideConnexion(e) {
    const nom = e?.constructor?.name || 'Erreur', msg = String(e?.message || e || ''), t = nom + ' ' + msg, U = o.utilisateur;
    if (U === 'TON_PSEUDO_TIKTOK') return 'pseudo non réglé (lance « Installer et lancer le live.bat » ou écris-le dans pseudo_tiktok.txt)';
    if (/offline|not.*live|isn't online|UserOffline|LIVE has ended/i.test(t)) return `pas en live en ce moment, ou pseudo faux (pseudo_tiktok.txt : « ${U} ») [${nom}]`;
    if (/sign|rate.?limit|429|too many/i.test(t)) return `service de signature saturé ou refusé : crée une clé gratuite sur eulerstream.com et définis EULER_KEY [${nom} : ${msg.slice(0, 100)}]`;
    if (/not.?found|USER_NOT_FOUND|19881007/i.test(t)) return `compte « ${U} » introuvable : vérifie pseudo_tiktok.txt [${nom}]`;
    if (/ENOTFOUND|ECONN|ETIMEDOUT|network|fetch failed/i.test(t)) return `pas d'accès à TikTok (connexion Internet, pare-feu ou VPN ?) [${nom} : ${msg.slice(0, 100)}]`;
    return `${nom} : ${msg.slice(0, 160)}`;
  }
  function live() {
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');
    conn = new TikTokLiveConnection(o.utilisateur, { signApiKey: process.env.EULER_KEY || undefined, enableExtendedGiftInfo: true });
    conn.on(WebcastEvent.CHAT, (d) => { journalBrut('chat', d); const u = toUser(d.user); if (!u) return; nChats++; log(`[CHAT] ${u.name} : ${String(d.comment ?? '').slice(0, 80)}`); chat(u, String(d.comment ?? '')); });
    conn.on(WebcastEvent.MEMBER, (d) => { const u = toUser(d.user); if (u) bienvenue(u); });
    conn.on(WebcastEvent.LIKE, (d) => { like(toUser(d.user), d.likeCount ?? d.count ?? 1); });
    conn.on(WebcastEvent.SHARE, (d) => { const u = toUser(d.user); if (u) { log(`[PARTAGE] ${u.name}`); partage(u); } });
    conn.on(WebcastEvent.ROOM_USER, (d) => { const v = +(d.viewerCount ?? d.totalUser ?? 0); if (v > 0) { spectateurs = v; suivi.pic = Math.max(suivi.pic, v); } });
    conn.on(WebcastEvent.FOLLOW, (d) => { journalBrut('follow', d); const u = toUser(d.user); if (u) { log(`[ABONNÉ] ${u.name}`); nouvelAbonne(d.followCount); follow(u); } });
    conn.on(WebcastEvent.GIFT, (d) => { journalBrut('gift', d); const c = lireCadeau(d); if (c) cadeau(toUser(d.user), c.pieces, c.nom); });
    conn.on(ControlEvent.DISCONNECTED, () => { log('Déconnecté — nouvelle tentative dans 20 s'); setTimeout(essayer, 20000); });
    conn.on(WebcastEvent.STREAM_END, () => log('Live terminé.'));
    async function essayer() {
      try {
        const s = await conn.connect();
        log(`\n✅ CONNECTÉ au live de @${o.utilisateur} (room ${s.roomId}).\n   Écris un commentaire dans ton live : il doit apparaître ici sous la forme [CHAT] … puis [TOUR] ….\n`);
        { const w = s.roomInfo?.data?.owner || s.roomInfo?.owner || {}, f = w.follow_info || w.followInfo || {}; poserAbonnes(f.follower_count ?? f.followerCount); }
        if (s.roomId !== lastRoom) { if (lastRoom) { file.vider(); cumulCadeaux.clear(); envoyerFile(); log('Nouveau live : file remise à zéro'); } lastRoom = s.roomId; nouveauCarnet(); }
      } catch (e) { log(`⏳ Pas connecté au live de @${o.utilisateur} : ${aideConnexion(e)} — nouvel essai dans 20 s`); setTimeout(essayer, 20000); }
    }
    essayer();
  }

  // ---------- démo (sans live) : faux spectateurs qui commentent, s'abonnent, offrent
  function lancerDemo() {
    let i = 0, arrete = false; const minuteries = [];
    let graine = o.graine || 7; const alea = () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };
    const user = (k) => ({ id: 'demo-' + k, name: DEMO_NOMS[k % DEMO_NOMS.length] + (k >= DEMO_NOMS.length ? String(k) : ''), avatar: null });
    const plus = (ms, f) => minuteries.push(setTimeout(() => { if (!arrete) f(); }, ms));
    const boucle = () => {
      if (arrete) return;
      const k = i++, r = alea();
      like(user(k % 9), 4 + Math.floor(alea() * 12));   // des taps
      if (vote && alea() < 0.8) chat(user(k), String(1 + Math.floor(alea() * alea() * 3)));   // un faux spectateur vote
      else if (r < 0.14 && courant && courant.pourquoi !== 'rediff') chat(user(k), 'c\'est ' + courant.name + ' !');   // un faux spectateur devine
      else if (r < 0.70) chat(user(k), alea() < 0.35 ? nomsMat[Math.floor(alea() * nomsMat.length)] : '');
      else if (r < 0.85) { nouvelAbonne(); follow(user(k)); }
      else cadeau(user(k), [1, 5, 30, 99, 100, 199][Math.floor(alea() * 6)], 'cadeau de démo');
      plus(900 + alea() * 1600, boucle);
    };
    for (let k = 0; k < 4; k++) chat(user(i++));
    plus(1000, boucle);
    return () => { arrete = true; minuteries.forEach(clearTimeout); };
  }
  let demoArret = null;

  function demarrer() {
    return new Promise((ok) => server.listen(o.port, () => {
      const port = server.address().port;
      log(`Sabre Pixel prêt : http://localhost:${port}  ${demo ? '(MODE DÉMO)' : '(live @' + o.utilisateur + ')'}`);
      if (o.live) { if (demo) { if (o.demoAuto) demoArret = lancerDemo(); } else live(); }
      ok(port);
    }));
  }
  function arreter() {
    if (tCeint) ecrireCeintures();
    if (demoArret) demoArret(); clearTimeout(finTour); clearTimeout(minuterieJauge); if (vote) clearTimeout(vote.t); try { fs.unwatchFile(REG_TXT); } catch {}
    try { conn && conn.disconnect && conn.disconnect(); } catch {}
    for (const c of wss.clients) try { c.terminate(); } catch {}
    return new Promise((ok) => { wss.close(); server.close(() => ok()); });
  }
  return { demarrer, arreter, masquer, consignes, fusionDans, ceinture, ecrireCeintures, nouvelAbonne, poserAbonnes, bilan, moment, chat, follow, cadeau, regie, bienvenue, devine, like, partage, lancerVote, finirVote, attenteTxt, jauge: msgJauge, top, courantPublic: () => courant, file, server, wss, reglages: () => REG, courant: () => courant, imgSrc, toUser, lireCadeau };
}

function lirePseudo() {
  try { const p = fs.readFileSync(path.join(ICI, 'pseudo_tiktok.txt'), 'utf8').trim().replace(/^@/, ''); if (p) return p; } catch {}
  return 'TON_PSEUDO_TIKTOK';
}

module.exports = { creerServeur, lireReglages, DEMO_NOMS };
if (require.main === module) {
  const s = creerServeur();
  s.demarrer();
  process.on('SIGINT', () => s.arreter().then(() => process.exit(0)));
}
