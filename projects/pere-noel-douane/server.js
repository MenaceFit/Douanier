// Le Poste-Frontière du Père Noël — serveur du live.
// Chaque commentaire TikTok = une demande d'entrée au village. Le serveur tient la file, tire le verdict (ADMIS / REFOULÉ)
// au sort dès l'arrivée, fait écrire le poste et la réplique (Claude si une clé est présente, sinon moteur local),
// fait dire la raison (voix du lutin) et la réplique (voix du Père Noël) par Piper, et pousse tout à la page
// (1080×1920, capturée par TikTok LIVE Studio). Un cadeau ne change JAMAIS le verdict : il déplace dans la file,
// donne un rôle cosmétique ou déclenche un effet visuel.
// Usage : node server.js            -> se connecte au live de @TT_USER (pseudo_tiktok.txt)
//         node server.js --demo     -> faux commentaires, likes, cadeaux, abonnements (sans live)
// Les tests chargent ce fichier comme un module (creerServeur) avec une horloge, un dossier et des options injectés.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const { WebSocketServer } = require('ws');
const { isBad, simple, estGrave } = require('./lib/filtre');
const { Moments } = require('./lib/moments');
const { Banque } = require('./lib/banque');
const { creerTirage, ecrireLocal, propre, sansEmoji, lettres, mulberry32, PART_REFUS } = require('./lib/verdicts');
const claude = require('./lib/claude');
const { Voix } = require('./lib/voix');
const { creerMusique } = require('./lib/musique');
const { FileAttente, EFFETS_FILE } = require('./lib/file');
const { Compteurs } = require('./lib/compteurs');
const { EFFETS, LIBELLES, chargerCadeaux, effetDe, lireCadeau, creerMotsCles } = require('./lib/cadeaux');

const ICI = __dirname, PUB = path.join(ICI, 'public'), VOIX_DIR = path.join(ICI, 'voix_live');
const THREE_DIR = path.join(ICI, 'node_modules', 'three');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' };
const VEHICULES = ['voiturette', 'traineau', 'motoneige'];
const fnv = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const oui = v => !/^(non|no|off|0|false)$/i.test(String(v).trim());
const attendre = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
// nom prononçable par la voix (sinon on ne le dit pas)
const prononcer = n => { const p = String(n || '').replace(/[_.\d]+/g, ' ').replace(/[^\p{L}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim(); return (p.match(/\p{L}/gu) || []).length >= 2 && p.length <= 20 ? p : ''; };

// ---------- réglages (reglages.txt, relu à chaque modification, sans relancer)
const REG_DEFAUT = { part_refus: Math.round(PART_REFUS * 100), palier_likes: 10000, nuit_magique_secondes: 20, voix: 'oui', ia: 'auto', modele: claude.DEFAULT_MODEL, nouvelle_demande_minutes: 3, heure_de_pointe: 40, journal_tiktok: 'non', moments: 'oui', voix_pere_noel: 'auto', places_abonnement: 0 };
function lireReglages(fichier) {
  const r = { ...REG_DEFAUT };
  try { for (const l of fs.readFileSync(fichier, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([a-z_]+)\s*[=:]\s*(.*?)\s*$/i); if (m && !l.trim().startsWith('#') && m[1].toLowerCase() in r) r[m[1].toLowerCase()] = m[2]; } } catch {}
  const num = (v, d, a, b) => { const x = +v; return Number.isFinite(x) && String(v).trim() !== '' ? Math.max(a, Math.min(b, x)) : d; };
  return { partRefus: num(r.part_refus, 40, 0, 100) / 100, palier: Math.round(num(r.palier_likes, 10000, 100, 1e9)), nuitMs: num(r.nuit_magique_secondes, 20, 5, 120) * 1000,
    voix: oui(r.voix), ia: oui(r.ia), modele: /^claude-[a-z0-9.-]+$/i.test(r.modele) ? r.modele : claude.DEFAULT_MODEL, rejugeMs: num(r.nouvelle_demande_minutes, 3, 0, 120) * 60000,
    pointe: Math.round(num(r.heure_de_pointe, 40, 0, 300)), journalTiktok: oui(r.journal_tiktok), moments: oui(r.moments),
    voixPn: /^piper$/i.test(String(r.voix_pere_noel).trim()) ? 'piper' : 'auto', placesAbo: Math.round(num(r.places_abonnement, 0, 0, 300)) };
}

// ---------- phrases fixes du Père Noël (file vide : une toutes les 20 s)
const ATTENTE = [
  'Le poste est ouvert ! Écris en commentaire pourquoi tu veux entrer au village.',
  'Personne à la barrière ? Je vais compter les flocons, alors. Un. Deux. Trop.',
  'Écris pourquoi tu viens. Je lis tout. Je refuse beaucoup, mais je lis tout.',
  'Mes lutins s\'ennuient. Un visiteur, vite, en commentaire !',
  'La barrière est fraîchement repeinte. Qui veut la voir se lever ?',
  'Écris « neige » dans le chat, et regarde le ciel.',
  'Ho ho ho ! Le tampon est encreur, le café est chaud. J\'attends.',
  'Une bonne raison, et tu entres. Une mauvaise, et tu entres peut-être aussi. C\'est moi qui vois.',
  'Écris « renne » si tu veux voir passer un de mes rennes.',
  'Le village est tout près. Il suffit d\'une raison, en commentaire.',
];

// ---------- démo : raisons réalistes, pseudos inventés
const DEMO_NOMS = ['Inès_rose', 'karim.officiel', 'Lou 🌸', 'theo_mtl', 'Yasmine', 'nathan.prd', 'Sofia ✨', 'Mehdi93', 'clara.lune', 'Rayan', 'Jade_08', 'adam.bzh',
  'Léa', 'zakaria_x', 'Manon', 'Hugo.lgl', 'Maëlys', 'samy_dz', 'Chloé 🎀', 'Noah', 'emma.vbn', 'Ilyes', 'Romane', 'tom_tom', 'Anaïs', 'Bilal', 'lola.ptt', 'Enzo_13',
  'Camille', 'Nour ⭐', 'Lucas', 'Sarah', 'Wassim', 'Zoé', 'Axel.ski', 'Lina', 'Mathis', 'Jeanne', 'Kenza', 'Gabin'];
const DEMO_RAISONS = ['je veux voir la neige ❄️', 'je viens manger des bûches', 'j\'ai été très sage cette année promis', 'pour voir les rennes',
  'je suis le meilleur', 'j\'ai pas de raison', 'je veux devenir lutin', 'pour mes enfants 🥰', 'je veux une ps5 stp 🙏', 'pour faire une bataille de boules de neige',
  'j\'ai froid laisse moi entrer', 'je cherche mon chat', 'je viens livrer des chocolats', 'pour dormir au chaud', 'je veux faire du traîneau',
  'mon papi adore Noël', 'je suis là pour le chocolat chaud', 'je veux rencontrer le père noël en vrai', 'pour chanter des chants de Noël', 'je viens de loin 🚀',
  'j\'ai eu 16 en maths', 'je veux faire un bonhomme de neige ⛄', 'je veux juste regarder', 'pour la fête !', 'je suis perdu',
  'je veux travailler à l\'atelier', 'j\'ai apporté des cookies 🍪', 'je viens voir les lutins', 'pour emballer des cadeaux', 'je suis un renne déguisé',
  'il neige ! ❄', 'je suis ton plus grand fan', 'je veux voir les aurores', 'je viens pour les décorations', 'pour skier',
  'ho ho ho', 'j\'ai perdu mon bonnet', 'je veux goûter les pains d\'épices', 'je fais du patin', 'pour rire un peu 😂',
  'je viens avec ma mamie', 'je veux le plus gros cadeau', 'parce que c\'est Noël', 'je suis en vacances', 'pour décorer le sapin 🎄',
  'je veux voir le renne au nez rouge', 'j\'ai rangé ma chambre', 'pour réchauffer mes pieds', 'je veux devenir chef des lutins', 'je ramène la neige',
  'j\'adore les guirlandes', 'je suis le cousin d\'un lutin', 'je veux du chocolat', 'je cherche du travail', 'je viens dire bonjour 👋',
  'je veux voir la fabrique de jouets', 'parce que', 'pour les marshmallows', 'je suis très gentil', 'je veux construire un igloo'];

function creerServeur(options = {}) {
  const o = {
    dossier: ICI, donnees: process.env.DONNEES_DIR || ICI, port: process.env.PORT !== undefined ? +process.env.PORT : 8765,
    demo: process.argv.includes('--demo'), utilisateur: process.env.TT_USER || 'TON_PSEUDO_TIKTOK', horloge: Date.now, log: console.log,
    voix: !process.env.SANS_VOIX, graine: process.env.GRAINE ? +process.env.GRAINE : null, attentePretMs: +process.env.ATTENTE_PRET_MS || 1500,
    claudeDelaiMs: +process.env.CLAUDE_DELAI_MS || 4000, demoAuto: process.env.DEMO_STOP !== '0', live: true, ...options,
  };
  const log = o.log, maintenant = o.horloge, demo = o.demo;
  fs.mkdirSync(o.donnees, { recursive: true });

  // réglages
  const REG_TXT = path.join(o.dossier, 'reglages.txt');
  const lire = () => ({ ...lireReglages(REG_TXT), ...(o.reglagesForces || {}) });   // reglagesForces : tests uniquement
  let REG = lire();
  const surReglages = () => { REG = lire(); log(`[RÉGLAGES] ${Math.round(REG.partRefus * 100)} % de refoulés · palier ${REG.palier} likes · voix ${REG.voix ? 'oui' : 'non'} · IA ${REG.ia ? 'auto' : 'non'} · heure de pointe ${REG.pointe || 'jamais'}${REG.journalTiktok ? ' · journal TikTok brut' : ''} · abonnement ${REG.placesAbo ? '+' + REG.placesAbo + ' places' : 'sans bonus'}`); if (typeof envoyerRegie === 'function') { envoyerRegie(); envoyerAbo(); } };
  // part de refoulés réglée depuis la régie : réécrit la ligne part_refus= de reglages.txt (le reste du fichier est gardé)
  function ecrireRefus(pc) {
    pc = Math.max(0, Math.min(100, Math.round(+pc))); if (!Number.isFinite(pc)) return;
    let t = ''; try { t = fs.readFileSync(REG_TXT, 'utf8'); } catch {}
    const re = /^[ \t]*part_refus[ \t]*[=:][^\r\n]*/m, fin = t.includes('\r\n') ? '\r\n' : '\n';   // fichier Windows (CRLF) : fins de ligne gardées
    t = re.test(t) ? t.replace(new RegExp(re.source, 'gm'), `part_refus=${pc}`) : t + (t && !t.endsWith('\n') ? fin : '') + `part_refus=${pc}${fin}`;
    try { fs.writeFileSync(REG_TXT, t); } catch (e) { log('[RÉGIE] reglages.txt illisible : ' + e.message); }
    surReglages();
  }
  fs.watchFile(REG_TXT, { interval: 3000 }, surReglages);

  // Claude (facultatif) : ANTHROPIC_API_KEY, « ant auth login », ou cle_claude.txt (jamais dans le dépôt)
  let cleFichier = ''; try { cleFichier = claude.lireCle(fs.readFileSync(path.join(o.dossier, 'cle_claude.txt'), 'utf8')); } catch {}
  const profilAnt = !!process.env.ANTHROPIC_PROFILE || fs.existsSync(path.join(os.homedir(), '.config', 'anthropic'));
  const CLIENT = 'client' in o ? o.client : process.env.SANS_IA ? null
    : process.env.CLAUDE_FAUX_SERVEUR ? claude.makeClient({ apiKey: 'test', baseURL: process.env.CLAUDE_FAUX_SERVEUR })
    : claude.hasClaudeKey() ? claude.makeClient() : cleFichier ? claude.makeClient({ apiKey: cleFichier }) : profilAnt ? claude.makeClient() : null;
  let iaPanne = 0;   // < 0 : échecs d'affilée ; > 0 : pause jusqu'à cette heure ; Infinity : clé refusée (fin du live)

  // voix locale (deux locuteurs : jessica = le lutin qui lit la raison, pierre = le Père Noël)
  const voix = o.voixObjet || new Voix({ dossier: o.dossier, log });
  if (o.voix && !o.voixObjet) voix.demarrer();
  const dureeWav = f => { try { const b = fs.readFileSync(f); const sr = b.readUInt32LE(24), br = b.readUInt32LE(28); let i = 12;
    while (i + 8 <= b.length) { const id = b.toString('ascii', i, i + 4), n = b.readUInt32LE(i + 4); if (id === 'data') return Math.min(n, b.length - i - 8) / (br || sr * 2); i += 8 + n + (n & 1); } } catch {} return 0; };
  const cacheFixe = new Map();
  async function direFixe(texte, locuteur = 'pierre') {   // phrases fixes : synthétisées une fois, gardées sur le disque
    if (!REG.voix) return null; const h = 'f' + crypto.createHash('sha1').update('v2|' + locuteur + '|' + texte).digest('hex').slice(0, 12);
    if (cacheFixe.has(h)) return cacheFixe.get(h);
    const f = path.join(VOIX_DIR, h + '.wav');
    if (fs.existsSync(f)) { const d = dureeWav(f); if (d > 0.2) { const v = { url: `/voix_live/${h}.wav`, duree: +d.toFixed(2) }; cacheFixe.set(h, v); return v; } }
    const r = await voix.dire(texte, 6000, locuteur); if (!r.ok) return null;
    try { fs.renameSync(path.join(VOIX_DIR, path.basename(r.url)), f); } catch { return { url: r.url, duree: r.duree }; }
    const v = { url: `/voix_live/${h}.wav`, duree: r.duree }; cacheFixe.set(h, v); return v;
  }
  // voix ElevenLabs du Père Noël (si les phrases enregistrées sont là et voix_pere_noel=auto) ; sinon Piper
  const banque = o.banque || new Banque({ dossier: path.join(o.dossier, 'voix_elevenlabs'), log });
  const banqueOk = () => REG.voix && REG.voixPn !== 'piper' && banque.dispo > 0;
  const direVar = async (texte, locuteur, ms = 5000) => { if (!REG.voix || !texte || !lettres(texte)) return null; if (voix.attendrePret) await voix.attendrePret(8000);
    const r = await voix.dire(texte, ms, locuteur); return r.ok ? { url: r.url, duree: r.duree } : null; };

  // ---------- état du poste
  const graine = o.graine ?? (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  const tirage = creerTirage({ graine, partRefus: () => REG.partRefus });
  const file = new FileAttente({ horloge: maintenant, placesAbonnement: () => REG.placesAbo });   // le verdict est tiré dans chat(), un cran par commentaire accepté
  const prefixe = demo ? 'demo_' : '';
  if (demo && !o.garderDemo) for (const n of ['compteurs.json', 'jour.json']) try { fs.unlinkSync(path.join(o.donnees, prefixe + n)); } catch {}
  const compteurs = new Compteurs({ dossier: o.donnees, prefixe, horloge: maintenant, depart: demo ? { numero: 698, villageois: 412, refoules: 285 } : null });
  if (demo && !o.garderDemo && !compteurs.chef()) {   // démo : une journée déjà commencée (rôles, généreux, compteurs d'effets)
    Object.assign(compteurs.j.effets, { lutin_chef: 2, plus_1: 37, en_tete: 6, plus_5: 14, avalanche: 3 });
    compteurs.don({ id: 'demo-g1', name: 'Maëlys' }, 1460); compteurs.don({ id: 'demo-g2', name: 'karim.officiel' }, 830); compteurs.don({ id: 'demo-g3', name: 'Chloé 🎀' }, 312);
    compteurs.j.lutins['demo-g1'] = { name: 'Maëlys', avatar: null, ms: 41 * 60000 };
    compteurs.lutinChef({ id: 'demo-g2', name: 'karim.officiel', avatar: null });
    compteurs.j.visites['demo-5'] = { n: 2, refus: 2 }; compteurs.j.visites['demo-1'] = { n: 1, refus: 0 };   // deux habitués : RÉCIDIVISTE, 2ᵉ visite
  }
  // moments forts (clips) : notés pendant le vrai live (moments/), et en démo à part (moments_demo/) ; jamais pendant les tests
  const moments = new Moments({ dossier: path.join(o.donnees, demo ? 'moments_demo' : 'moments'), voixDir: VOIX_DIR, horloge: maintenant, log,
    actif: () => REG.moments && (o.moments ?? o.live) });
  const conf = { cadeaux: chargerCadeaux(path.join(o.dossier, 'cadeaux.json')) };
  const motsCles = creerMotsCles(path.join(o.dossier, 'mots_cles.json'), maintenant);
  // bannis.txt : un pseudo par ligne (réglé depuis la régie ou à la main) ; leurs commentaires sont ignorés
  const BANNIS_TXT = path.join(o.dossier, 'bannis.txt'), cleNom = n => String(n || '').trim().replace(/^@/, '').toLowerCase();
  let bannis = new Set();
  const lireBannis = () => { try { bannis = new Set(fs.readFileSync(BANNIS_TXT, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(cleNom)); } catch { bannis = new Set(); } };
  const ecrireBannis = () => { try { fs.writeFileSync(BANNIS_TXT, '# Pseudos bannis du poste (un par ligne). Leurs commentaires sont ignorés. Modifiable ici ou depuis la régie.\n' + [...bannis].join('\n') + '\n'); } catch (e) { log('[RÉGIE] bannis.txt : ' + e.message); } };
  const estBanni = u => !!u && [u.id, u.handle, u.name].some(x => x && bannis.has(cleNom(x)));
  lireBannis(); fs.watchFile(BANNIS_TXT, { interval: 3000 }, lireBannis);
  const lus = new Map();          // id -> heure du dernier passage à la barrière (nouvelle demande après quelques minutes)
  const recentes = [];
  const intermedes = [];          // annonces du Père Noël jouées entre deux visiteurs (nouveau lutin en chef, nuit magique)
  let courant = null, jidSeq = 0, pause = false, enCours = false, derniereActivite = Date.now(), derniereAttente = 0, iAttente = 0;
  let likes = demo ? (process.env.DEMO_LIKES !== undefined ? +process.env.DEMO_LIKES || 0 : 9400) : 0;
  const objectifApres = l => (Math.floor(l / REG.palier) + 1) * REG.palier;
  let objectif = objectifApres(likes), nuitJusqu = 0, likesEnvoi = 0, likesMinuterie = null;

  // ---------- serveur HTTP
  let PAGE_KEY = null, pageKeyAt = 0;
  const pageKey = () => { if (Date.now() - pageKeyAt > 3000) { pageKeyAt = Date.now(); try { const k = fs.readFileSync(path.join(o.dossier, 'cle_page.txt'), 'utf8').trim(); PAGE_KEY = k.length >= 8 ? k : null; } catch { PAGE_KEY = null; } } return PAGE_KEY; };
  const fromInternet = req => !!(req.headers['cf-connecting-ip'] || req.headers['cf-ray'] || req.headers['x-forwarded-for']);
  const paramK = s => { try { return new URL(s, 'http://x').searchParams.get('k'); } catch { return null; } };
  const keyOk = (req, u) => { if (!fromInternet(req)) return true; const k = pageKey(); if (!k) return false;
    const ck = /(?:^|;\s*)pk=([^;]+)/.exec(req.headers.cookie || '');
    return u.searchParams.get('k') === k || paramK(req.headers.referer || '') === k || (!!ck && ck[1] === k); };
  // avatars et icônes de cadeaux TikTok : même origine (sinon le canvas est « sali »), gardés en mémoire
  const IMG_HOTES = /(^|\.)(tiktokcdn|tiktokcdn-us|tiktokcdn-eu|ibyteimg|muscdn|byteimg)\.com$/;
  const cacheImg = new Map();
  async function chercherImage(src) {
    let host = ''; try { host = new URL(src).hostname; } catch {}
    if (!IMG_HOTES.test(host)) return null;
    if (cacheImg.has(src)) return cacheImg.get(src);
    const p = (async () => { try { const r = await fetch(src, { signal: AbortSignal.timeout(5000) }); if (!r.ok) return null;
      return { type: r.headers.get('content-type') || 'image/jpeg', data: Buffer.from(await r.arrayBuffer()) }; } catch { return null; } })();
    cacheImg.set(src, p); if (cacheImg.size > 400) cacheImg.delete(cacheImg.keys().next().value);
    const v = await p; if (!v) cacheImg.delete(src); return v;
  }
  const imgUrl = src => src ? '/img?u=' + encodeURIComponent(src) : null;
  const imgSrc = url => { try { return url && url.startsWith('/img?') ? new URL(url, 'http://x').searchParams.get('u') : null; } catch { return null; } };
  let musique;
  function servirFichier(res, base, rel) {
    let f; try { f = path.join(base, path.normalize(decodeURIComponent(rel))); } catch { res.writeHead(400); return res.end(); }
    if (!f.startsWith(base + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  }
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!keyOk(req, u)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Accès refusé : ouvre le lien complet affiché par la fenêtre « Poste-Frontiere - lien https » (avec ?k=…).'); }
    if (fromInternet(req) && u.searchParams.get('k') === pageKey()) res.setHeader('Set-Cookie', 'pk=' + pageKey() + '; Path=/; Secure; SameSite=None');
    if (u.pathname === '/save' && req.method === 'POST' && !fromInternet(req)) {   // enregistrement de test (vidéo de démo)
      const out = path.join(o.donnees, 'enregistrements'); fs.mkdirSync(out, { recursive: true });
      const f = path.join(out, `live_${Date.now()}.webm`), w = fs.createWriteStream(f);
      req.pipe(w); return w.on('finish', () => { log('Enregistré :', f); res.end(f); });
    }
    if (u.pathname === '/img') {
      const v = await chercherImage(u.searchParams.get('u') || '');
      if (!v) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': v.type, 'Cache-Control': 'max-age=3600' }); return res.end(v.data);
    }
    if (u.pathname.startsWith('/voix_live/')) {
      const n = path.basename(u.pathname), f = path.join(VOIX_DIR, n);
      if (!/^[a-z0-9_-]+\.wav$/i.test(n) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' }); return fs.createReadStream(f).pipe(res);
    }
    if (u.pathname.startsWith('/voix_elevenlabs/phrases/')) {
      const n = path.basename(u.pathname), f = path.join(o.dossier, 'voix_elevenlabs', 'phrases', n);
      if (!/^[\w-]+\.(mp3|wav|ogg)$/i.test(n) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(n).toLowerCase()] || 'audio/mpeg', 'Cache-Control': 'max-age=86400' }); return fs.createReadStream(f).pipe(res);
    }
    if (u.pathname.startsWith('/vendor/three/')) return servirFichier(res, THREE_DIR, u.pathname.slice('/vendor/three/'.length));
    if (u.pathname === '/regie') return servirFichier(res, PUB, 'regie.html');
    if (musique.servir(req, res, u)) return;
    servirFichier(res, PUB, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
  });
  const wss = new WebSocketServer({ server, verifyClient: info => keyOk(info.req, new URL(info.req.url, 'http://x')) });
  const send = obj => { moments.noter(obj); const s = JSON.stringify(obj); wss.clients.forEach(c => c.readyState === 1 && c.send(s)); };
  musique = o.sansMusique ? { radioPage: () => ({ actif: true, volume: 35, titres: true, pistes: [] }), radioMsg() {}, servir: () => false, arreter() {} } : creerMusique({ dossier: o.dossier, send, log });

  // ---------- messages vers la page
  // heure de pointe : la file déborde (≥ heure_de_pointe), le poste accélère ; s'arrête quand elle redescend sous 60 %
  let pointe = false;
  function majPointe() {
    const seuil = REG.pointe, avant = pointe;
    if (!seuil) pointe = false; else if (!pointe && file.total >= seuil) pointe = true; else if (pointe && file.total < seuil * 0.6) pointe = false;
    if (pointe !== avant) { log(pointe ? `[POINTE] ⚡ ${file.total} personnes dans la file : heure de pointe, le poste accélère` : '[POINTE] la file redescend : rythme normal'); if (typeof envoyerRegie === 'function') setImmediate(envoyerRegie); }
    return pointe;
  }
  const msgFile = () => ({ type: 'file', visibles: file.visibles(6), total: file.total, pointe: majPointe() });
  const msgRegie = () => ({ type: 'regie_etat', partRefus: Math.round(REG.partRefus * 100), bannis: [...bannis].slice(-50), total: file.total, pointe, pause });
  const envoyerRegie = () => send(msgRegie());
  const envoyerAbo = () => send({ type: 'abonnement', places: REG.placesAbo });
  // « @léa : 23ᵉ place » : annoncé à qui entre dans la file hors des 6 pseudos affichés (au plus un toutes les 1,5 s : le dernier gagne)
  let placeMin = null, placeAttente = null;
  function annoncerPlace(user, cadeau = false) {
    const envoi = (id, name, kdo) => { const pos = file.position(id); if (pos) send({ type: 'place', name, position: pos, total: file.total, cadeau: kdo }); };
    if (cadeau) return envoi(user.id, user.name, true);
    if (file.position(user.id) <= 6) return;
    if (placeMin) { placeAttente = user; return; }
    envoi(user.id, user.name, false);
    const suite = () => { placeMin = null; if (placeAttente) { const u = placeAttente; placeAttente = null; if (file.position(u.id) > 6) { envoi(u.id, u.name, false); placeMin = setTimeout(suite, 1500); } } };
    placeMin = setTimeout(suite, 1500);
  }
  const msgCompteurs = () => ({ type: 'compteurs', ...compteurs.compteurs() });
  const msgLikes = () => ({ type: 'likes', total: likes, objectif, palier: REG.palier });
  const msgRole = (annonce = false) => ({ type: 'role', chef: compteurs.chef(), annonce });
  const msgMeilleur = () => { const m = compteurs.meilleur(); return { type: 'meilleur', meilleur: m ? { name: m.name, avatar: m.avatar, minutes: Math.round(m.ms / 60000) } : null }; };
  const msgTop = () => ({ type: 'top', top: compteurs.top(3).map(g => ({ name: g.name, avatar: g.avatar, pieces: g.pieces })) });
  const etat = () => ({ type: 'etat', boot: BOOT, demo, pause, ...compteurs.compteurs(), likes: msgLikes(), file: msgFile(), chef: compteurs.chef(), meilleur: msgMeilleur().meilleur,
    top: msgTop().top, abonnement: REG.placesAbo, nuit: Math.max(0, nuitJusqu - Date.now()), radio: musique.radioPage(), courant: !!courant, regie: msgRegie() });
  const BOOT = Date.now();

  // ---------- utilisateurs
  const nomPropre = n => String(n || '').replace(/[ㅤᅟᅠﾠ￰-￿​-‏⁠-⁯]/g, '').trim();
  function toUser(u) {
    if (!u) return null;
    const handle = u.uniqueId || u.displayId || '', id = handle || String(u.userId || u.id || '') || u.nickname; if (!id) return null;
    const nick = nomPropre(u.nickname), name0 = /[\p{L}\p{N}]/u.test(nick) && nick.length <= 24 ? nick : (/[\p{L}\p{N}]/u.test(handle) ? handle : 'un_lutin');
    const l = (u.avatarThumb || u.avatarMedium || u.avatarLarge || u.profilePicture)?.urlList || (u.avatarThumb || u.avatarMedium)?.url || [];
    const src = (Array.isArray(l) ? l : []).find(x => /\.jpe?g|\.webp|\.png/.test(x)) || (Array.isArray(l) ? l[0] : null);
    return { id: String(id), name: isBad(name0) || isBad(handle) ? 'un_lutin' : name0, handle, avatar: imgUrl(src) };
  }

  // ---------- préparation d'un visiteur : réplique (Claude 4 s max, sinon local) + deux voix
  function iaDispo() {
    if (!CLIENT || !REG.ia || iaPanne === Infinity) return false;
    if (iaPanne > 0) { if (Date.now() < iaPanne) return false; iaPanne = 0; }
    return true;
  }
  const recentsPostes = [];
  const chefCitable = item => { const c = compteurs.chef(); return c && c.id !== item.id && c.name !== item.name ? prononcer(c.name) || null : null; };   // jamais le visiteur lui-même
  const local = (item, raison, verdict) => ecrireLocal({ raison, verdict, lutinChef: chefCitable(item), eviter: [...recentes, ...recentsPostes] });
  async function ecrire(item, raison, verdict, grave) {
    const chefNom = chefCitable(item);
    if (!grave && iaDispo()) {
      try {
        const r = await claude.ecrireClaude(CLIENT, { raison, verdict, recentes, lutinChef: chefNom, deja: compteurs.deja(item.id), model: REG.modele, timeoutMs: o.claudeDelaiMs });
        iaPanne = 0; return r;
      } catch (e) {
        const st = e.status;
        if (st === 401 || st === 403) { iaPanne = Infinity; log('[IA] ✖ Clé Claude refusée (401) : plus d\'appel à Claude pendant ce live, moteur local. Vérifie cle_claude.txt ou « ant auth login ».'); }
        else { iaPanne = iaPanne < 0 ? iaPanne - 1 : -1; if (iaPanne <= -3) { iaPanne = Date.now() + 300000; log('[IA] ⚠ 3 échecs d\'affilée : moteur local pendant 5 min.'); } }
        if (st === 404) log(`[IA] ⚠ Modèle « ${REG.modele} » introuvable : vérifie la ligne modele= de reglages.txt.`);
        log(`[IA] réponse locale (${e.refus ? 'refus du modèle' : String(e.message || e).slice(0, 120)})`);
      }
    }
    return local(item, raison, verdict);
  }
  async function preparer(item, { rapide = false } = {}) {
    const raison = item.raison, grave = estGrave(raison), verdict = grave ? 'admis' : item.verdict;
    const aDire = sansEmoji(raison);
    const pV1 = direVar(aDire, 'jessica', rapide ? 1200 : 5000);
    if (item.avatar) chercherImage(imgSrc(item.avatar)).catch(() => {});
    const b = banqueOk() ? banque.choisir({ raison, verdict, grave, chef: !!chefCitable(item) }) : null;
    if (b) {   // phrase enregistrée : pas d'appel à Claude (sa réplique ne pourrait pas être dite par cette voix)
      const l = local(item, raison, verdict);
      return { ...l, replique: b.replique, chute: b.chute, verdict: b.verdict, grave: grave || l.grave, source: 'elevenlabs', raison, voix_raison: await pV1, voix_pn: b.voix };
    }
    const r = rapide ? local(item, raison, verdict) : await ecrire(item, raison, verdict, grave);
    const [v1, v2] = await Promise.all([pV1, direVar(`${r.replique} ${r.chute}`, 'pierre', rapide ? 1500 : 5000)]);
    return { ...r, raison, voix_raison: v1, voix_pn: v2 };
  }
  function precharger() {   // le visiteur suivant est préparé pendant que le courant passe : pas d'attente à la barrière
    const q = file.items[0]; if (!q || (q.prep && q.prep.raison === q.raison)) return;
    q.prep = { raison: q.raison, p: preparer(q).catch(e => { log('[prép] ' + e.message); return null; }) };
  }

  // ---------- commentaires = demandes d'entrée
  function chat(user, texte) {
    if (!user || !user.id) return null;
    const t = propre(texte).slice(0, 200);
    if (t.length < 2 || t.length > 120 || isBad(t)) return null;
    derniereActivite = Date.now();
    const mc = motsCles.detecter(t);
    if (mc) { log(`[MOT-CLÉ] ${user.name} : ${mc.effet}`); send({ type: 'effet', effet: 'mot_cle', mot: mc.effet, name: user.name }); }
    const verdict = tirage();   // tiré AVANT toute règle qui dépend de la file : un cadeau ne peut pas décaler la suite des verdicts
    if (estBanni(user)) return null;   // tiré avant : bannir quelqu'un ne décale pas les verdicts des autres
    if (courant && courant.id === user.id) return null;
    const vu = lus.get(user.id); if (vu && Date.now() - vu < REG.rejugeMs && !file.trouver(user.id)) return null;
    const r = file.ajouter(user, t, { verdict }); if (!r) return null;
    if (r.nouveau) log(`[DEMANDE] ${user.name} : ${t.slice(0, 80)}  (file : ${file.total})${r.jetons.length ? ' · jeton de cadeau appliqué : ' + r.jetons.join(', ') : ''}`);
    send(msgFile()); if (r.nouveau) annoncerPlace(user); precharger(); boucle();
    return r;
  }

  // ---------- cadeaux TikTok
  async function cadeau(user, { nom = '', pieces = 1, image = null } = {}) {
    if (!user) return null;
    const effet = effetDe(conf.cadeaux, { nom, pieces });
    const effets = compteurs.effet(effet); compteurs.don(user, pieces);
    log(`[CADEAU] ${user.name} · ${nom || 'cadeau'} (${pieces} pièce${pieces > 1 ? 's' : ''}) → ${LIBELLES[effet]}`);
    send({ type: 'effet', effet: 'cadeau', cle: effet, compte: effets[effet], id: user.id, name: user.name, avatar: user.avatar });
    send(msgTop());
    if (effet in EFFETS_FILE) {
      const r = file.cadeau(user, effet);
      if (r.applique) { log(`   ${user.name} passe n°${r.position} dans la file`); send(msgFile()); annoncerPlace(user, true); precharger(); }
      else if (r.jeton) log(`   ${user.name} n'est pas dans la file : jeton de 10 min pour son prochain commentaire`);
    } else if (effet === 'avalanche') {
      send({ type: 'effet', effet: 'avalanche', name: user.name, ms: 4000 });
    } else if (effet === 'lutin_chef') {
      compteurs.lutinChef(user); send(msgRole(true)); send(msgMeilleur());
      const n = prononcer(user.name);
      intermedes.push({ type: 'annonce', texte: `Nouveau lutin en chef : @${user.name} !`, dit: n ? `Nouveau lutin en chef : ${n} !` : 'Nouveau lutin en chef !', fixe: !n, banque: 'lutin_chef', nom: user.name });
      boucle();
    }
    return effet;
  }

  // ---------- likes : total officiel envoyé par TikTok ; un palier atteint = NUIT MAGIQUE (cosmétique)
  function like(n, total) {
    n = Math.max(1, Math.min(Math.round(+n) || 1, 5000)); const t = Math.round(+total) || 0;
    likes = t > 0 ? Math.max(likes, t) : likes + n;
    if (likes >= objectif) {
      objectif = objectifApres(likes); nuitJusqu = Date.now() + REG.nuitMs;
      log(`[LIKES] ${likes} likes : NUIT MAGIQUE pendant ${REG.nuitMs / 1000} s !`);
      send({ type: 'effet', effet: 'nuit_magique', ms: REG.nuitMs, likes });
      intermedes.unshift({ type: 'annonce', texte: 'Ho ho ho ! Nuit magique au village !', dit: 'Ho ho ho ! Nuit magique au village !', fixe: true, banque: 'nuit_magique' });
      boucle();
    }
    if (!likesMinuterie) likesMinuterie = setTimeout(() => { likesMinuterie = null; send(msgLikes()); }, Math.max(0, 250 - (Date.now() - likesEnvoi)));
  }
  // abonnement : notification + REG.placesAbo places dans la file (une fois par personne et par jour ; jeton de 10 min
  // si la personne n'a pas encore commenté). Comme un cadeau, ça ne change jamais le verdict.
  function follow(user) {
    if (!user) return; log(`[ABONNÉ] ${user.name}`);
    const n = REG.placesAbo, bonus = n > 0 && !estBanni(user) && compteurs.premierAbonnement(user.id);
    send({ type: 'notif', name: user.name, avatar: user.avatar, texte: `${user.name} rejoint le village ! ❤`, places: bonus ? n : 0 });
    if (!bonus) return;
    const r = file.cadeau(user, 'abonnement');
    if (r.applique) { log(`   +${n} places : ${user.name} passe n°${r.position} dans la file`); send(msgFile()); annoncerPlace(user, true); precharger(); }
    else if (r.jeton) log(`   ${user.name} n'est pas encore dans la file : +${n} places à son prochain commentaire (10 min)`);
  }

  // ---------- boucle du poste : un visiteur à la fois, la page dit « fini »
  const pagesPretes = () => [...wss.clients].some(c => c.readyState === 1 && c.pret);
  function envoyerVisiteur(item, prep) {
    moments.etatAvant(etat());   // l'écran juste avant ce visiteur : point de départ d'un clip
    const num = compteurs.numeroSuivant(), cpt = compteurs.verdict(prep.verdict), h = fnv(item.name), vis = compteurs.visite(item, prep.verdict);
    const jid = ++jidSeq; courant = { jid, id: item.id, name: item.name, debut: Date.now(), max: 25000 };
    lus.set(item.id, Date.now()); if (lus.size > 5000) lus.delete(lus.keys().next().value);
    recentes.push(prep.replique); if (recentes.length > 8) recentes.shift();
    recentsPostes.push(prep.poste); if (recentsPostes.length > 8) recentsPostes.shift();
    log(`[VISITEUR] n°${String(num).padStart(5, '0')} ${item.name} → ${prep.verdict === 'admis' ? 'ADMIS' : 'REFOULÉ'}${prep.grave ? ' (sujet grave : 3114)' : ''} · ${prep.source}${prep.voix_pn ? '' : ' · sans voix'} · ${prep.poste} · ${prep.replique} ${prep.chute}`);
    send({ type: 'visiteur', jid, num, pseudo: item.name, avatar: item.avatar, raison: item.raison, poste: prep.poste, verdict: prep.verdict, replique: prep.replique,
      chute: prep.chute, grave: !!prep.grave, voix_raison: prep.voix_raison, voix_pn: prep.voix_pn, vehicule: VEHICULES[h % 3], teinte: (h >>> 2) % 6,
      variante: (h >>> 5) % 16, source: prep.source, compteurs: cpt, nuit: Date.now() < nuitJusqu,
      visite: vis.n, recidiviste: !prep.grave && vis.n > 1 && vis.refusAvant > 0 });
    send(msgFile());
  }
  async function jouerIntermede(it) {
    const b = it.banque && banqueOk() ? banque.annonce(it.banque) : null;
    if (b) { const jid = ++jidSeq; courant = { jid, debut: Date.now(), max: 12000 }; return send({ type: 'parle', jid, genre: it.type, texte: it.nom ? `${b.texte} · @${it.nom}` : b.texte, voix: b.voix, attendre: true }); }
    const v = it.fixe ? await direFixe(it.dit) : await direVar(it.dit, 'pierre', 3000);
    const jid = ++jidSeq; courant = { jid, debut: Date.now(), max: 12000 };
    send({ type: 'parle', jid, genre: it.type, texte: it.texte, voix: v, attendre: true });
  }
  async function boucle() {
    if (enCours) return; enCours = true;
    try {
      if (courant && Date.now() - courant.debut > courant.max) { log('[sécurité] la page n\'a pas répondu : on passe au suivant'); courant = null; }
      if (courant || pause || !pagesPretes()) return;
      if (intermedes.length) return await jouerIntermede(intermedes.shift());
      if (!file.total) return attente();
      const item = file.prochain();
      let prep = item.prep && item.prep.raison === item.raison ? await attendre(item.prep.p, o.attentePretMs) : null;
      if (!prep) { log('[prép] visiteur pas prêt à temps : moteur local'); prep = await preparer(item, { rapide: true }); }
      if (pause) { file.items.unshift(item); return; }
      envoyerVisiteur(item, prep);
      precharger();
    } catch (e) { log('[erreur] ' + (e.stack || e.message)); }
    finally { enCours = false; }
  }
  async function attente() {   // file vide : le Père Noël parle de temps en temps
    if (Date.now() - derniereActivite < 6000 || Date.now() - derniereAttente < 20000) return;
    derniereAttente = Date.now();
    const b = banqueOk() ? banque.annonce('attente') : null;
    if (b) return send({ type: 'parle', genre: 'attente', texte: b.texte, voix: b.voix, attendre: false });
    const texte = ATTENTE[iAttente++ % ATTENTE.length];
    const v = await direFixe(texte);
    send({ type: 'parle', genre: 'attente', texte, voix: v, attendre: false });
  }
  const minuterieBoucle = setInterval(boucle, 300);
  const minuterieMeilleur = setInterval(() => { if (compteurs.verifierMinuit()) { log('[MINUIT] nouveau jour : compteurs du jour remis à zéro'); send(msgTop()); } send(msgMeilleur()); }, 30000);
  const minuterieAttente = setTimeout(() => { if (REG.voix) (async () => { for (const t of [...ATTENTE, 'Ho ho ho ! Nuit magique au village !', 'Nouveau lutin en chef !']) await direFixe(t); })().catch(() => {}); }, 2500);

  // ---------- régie (clavier de la page ou /regie) : pause, suivant, démo
  let demoArret = null;
  function regie(action, m = {}) {
    if (action === 'pause') { pause = !pause; log(pause ? '[RÉGIE] ⏸ pause : la barrière attend' : '[RÉGIE] ▶ reprise'); send({ type: 'etat_pause', pause }); envoyerRegie(); boucle(); }
    else if (action === 'refus') { ecrireRefus(m.valeur); log(`[RÉGIE] part de refoulés : ${Math.round(REG.partRefus * 100)} % (pour les prochains commentaires)`); }
    else if (action === 'bannir') {
      const n = cleNom(m.nom).slice(0, 40); if (!n) return;
      bannis.add(n); ecrireBannis();
      for (const it of [...file.items]) if (estBanni(it)) file.retirer(it.id);
      log(`[RÉGIE] 🚫 ${n} banni : ses commentaires sont ignorés`); send(msgFile());
      if (courant && courant.id && estBanni({ id: courant.id, name: courant.name })) { send({ type: 'passer', jid: courant.jid }); courant = null; boucle(); }
      envoyerRegie();
    }
    else if (action === 'debannir') { const n = cleNom(m.nom); if (bannis.delete(n)) { ecrireBannis(); log(`[RÉGIE] ${n} n'est plus banni`); } envoyerRegie(); }
    else if (action === 'suivant') { if (courant) { log('[RÉGIE] ⏭ visiteur suivant'); send({ type: 'passer', jid: courant.jid }); courant = null; } boucle(); }
    else if (action === 'demo' && !demo) log('[RÉGIE] démo refusée pendant un vrai live : de faux visiteurs à l\'écran seraient pris pour de la triche par TikTok');
    else if (action === 'demo') { if (demoArret) { demoArret(); demoArret = null; log('[RÉGIE] démo arrêtée'); } else { demoArret = lancerDemo(); log('[RÉGIE] démo lancée'); } }
    else if (action === 'musique') { log('[RÉGIE] musique : coupée ou remise sur l\'écran'); send({ type: 'musique_bascule' }); }
  }

  // ---------- contrôle de l'écran capturé (taille, fluidité)
  function ecran(ws, m) {
    const pw = Math.round((+m.w || 0) * (+m.dpr || 1)), ph = Math.round((+m.h || 0) * (+m.dpr || 1)), cle = pw + 'x' + ph;
    if (!pw || !ph || ws.ecran === cle) return; ws.ecran = cle;
    if (Math.abs(pw / ph - 1080 / 1920) < 0.02 && pw >= 1070) log(`🖥  Écran connecté : ${pw}×${ph} (vertical, pleine définition) : image nette ✔${m.webgl === false ? ' · ⚠ 3D indisponible : décor fixe' : ''}`);
    else log(`⚠  Écran connecté : ${pw}×${ph}. Ce n'est pas du 1080×1920 : la page est réduite, puis LIVE Studio l'agrandit = IMAGE FLOUE.\n` +
      `   → LIVE Studio : clic droit sur la source « Lien » → Propriétés → « Résolution personnalisée » : largeur 1080, hauteur 1920 ; puis « Ajuster à l'écran ».`);
  }
  function perf(ws, m) {
    const fps = +m.fps || 0, t = Date.now();
    if (fps && fps < 24 && t - (ws.perfAlerte || 0) > 60000) { ws.perfAlerte = t;
      log(`⚠  L'écran du live saccade : ${fps} images/s.${m.mem ? ` Mémoire de la page : ${m.mem} Mo.` : ''}\n   → ferme les programmes lourds ; LIVE Studio : encodeur matériel ; la page réduit déjà les effets toute seule.`); }
    else if (fps >= 24 && !ws.perfOk) { ws.perfOk = true; log(`🖥  Fluidité de l'écran : ${fps} images/s ✔`); }
  }
  wss.on('connection', ws => {
    ws.send(JSON.stringify(etat()));
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.type === 'pret') {   // page (re)chargée : si c'est la seule, le visiteur en cours est perdu, on passe au suivant
        const autres = [...wss.clients].some(c => c !== ws && c.readyState === 1 && c.pret);
        ws.pret = true; if (courant && !autres) courant = null; return boucle();
      }
      if (m.type === 'fini') { moments.terminer(m.jid); if (courant && m.jid === courant.jid) { courant = null; derniereActivite = Date.now(); boucle(); } return; }
      if (m.type === 'regie') return regie(String(m.action || ''), m);
      if (m.type === 'ecran') return ecran(ws, m);
      if (m.type === 'perf') return perf(ws, m);
      if (m.type === 'radio') return musique.radioMsg(m);
      if (m.type === 'erreur') return log('[PAGE] ' + String(m.texte || '').slice(0, 300));
    });
  });

  // ---------- connexion au live TikTok
  let conn = null, lastRoom = null, nChats = 0;
  function aideConnexion(e) {
    const nom = e?.constructor?.name || 'Erreur', msg = String(e?.message || e || ''), t = nom + ' ' + msg, U = o.utilisateur;
    if (U === 'TON_PSEUDO_TIKTOK') return 'pseudo non réglé (lance « Installer et lancer le live.bat » ou écris-le dans pseudo_tiktok.txt)';
    if (/offline|not.*live|isn't online|UserOffline|LIVE has ended/i.test(t)) return `pas en live en ce moment, ou pseudo faux (pseudo_tiktok.txt : « ${U} ») [${nom}]`;
    if (/sign|rate.?limit|429|too many/i.test(t)) return `service de signature saturé ou refusé : crée une clé gratuite sur eulerstream.com et définis EULER_KEY [${nom} : ${msg.slice(0, 100)}]`;
    if (/not.?found|USER_NOT_FOUND|19881007/i.test(t)) return `compte « ${U} » introuvable : vérifie pseudo_tiktok.txt [${nom}]`;
    if (/ENOTFOUND|ECONN|ETIMEDOUT|network|fetch failed/i.test(t)) return `pas d'accès à TikTok (connexion Internet, pare-feu ou VPN ?) [${nom} : ${msg.slice(0, 100)}]`;
    return `${nom} : ${msg.slice(0, 160)}`;
  }
  // journal_tiktok=oui : chaque événement reçu de TikTok est écrit tel quel dans journal_tiktok.jsonl (diagnostic ; 20 Mo max)
  const JOURNAL_TT = path.join(o.donnees, 'journal_tiktok.jsonl'); let journalTaille = -1;
  function journalBrut(type, d) {
    if (!REG.journalTiktok) return;
    if (journalTaille < 0) { try { journalTaille = fs.statSync(JOURNAL_TT).size; } catch { journalTaille = 0; } log(`[ESSAI] journal TikTok brut : ${JOURNAL_TT}`); }
    if (journalTaille > 20e6) return;
    let l; try { l = JSON.stringify({ t: new Date().toISOString(), type, d }, (k, v) => typeof v === 'string' && v.length > 300 ? v.slice(0, 300) + '…' : v) + '\n'; } catch { return; }
    journalTaille += l.length; fs.appendFile(JOURNAL_TT, l, () => {});
  }
  function live() {
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');
    conn = new TikTokLiveConnection(o.utilisateur, { signApiKey: process.env.EULER_KEY || undefined, enableExtendedGiftInfo: true });
    conn.on(WebcastEvent.CHAT, d => { journalBrut('chat', d); const u = toUser(d.user); if (!u) return; nChats++; const t = String(d.comment ?? d.content ?? '');
      log(`[CHAT] ${u.name} : ${t.slice(0, 80)}`); chat(u, t); });
    conn.on(WebcastEvent.LIKE, d => { journalBrut('like', d); like(d.count ?? d.likeCount, d.total ?? d.totalLikeCount); });
    conn.on(WebcastEvent.FOLLOW, d => { journalBrut('follow', d); follow(toUser(d.user)); });
    conn.on(WebcastEvent.GIFT, d => { journalBrut('gift', d); const c = lireCadeau(d); if (!c) return; cadeau(toUser(d.user), c).catch(e => log('[cadeau] ' + e.message)); });
    conn.on(ControlEvent.DISCONNECTED, () => { log('Déconnecté — nouvelle tentative dans 20 s'); setTimeout(essayer, 20000); });
    conn.on(WebcastEvent.STREAM_END, () => log('Live terminé.'));
    async function essayer() {
      try {
        const s = await conn.connect();
        log(`\n✅ CONNECTÉ au live de @${o.utilisateur} (room ${s.roomId}).\n   Écris un commentaire dans ton live : il doit apparaître ici sous la forme [CHAT] … dans les secondes qui suivent.\n`);
        if (s.roomId !== lastRoom) {
          if (lastRoom) { file.vider(); lus.clear(); send(msgFile()); log('Nouveau live : file remise à zéro'); }
          const ri = conn.roomInfo?.data || conn.roomInfo || {}; const lc = Math.round(+(ri.like_count ?? ri.stats?.like_count ?? 0)) || 0;
          if (lc) { likes = lc; objectif = objectifApres(likes); send(msgLikes()); }
          lastRoom = s.roomId;
        }
      } catch (e) { log(`⏳ Pas connecté au live de @${o.utilisateur} : ${aideConnexion(e)} — nouvel essai dans 20 s`); setTimeout(essayer, 20000); }
    }
    essayer();
  }
  const minuterieBilan = setInterval(() => { if (lastRoom) { const c = compteurs.compteurs(); log(`… ${nChats} commentaire(s) · ${file.total} dans la file · ${c.villageois} villageois / ${c.refoules} refoulés · ${likes} likes`); } }, 120000);

  // ---------- mode démo : commentaires, likes, abonnements, cadeaux de chaque tranche, mots-clés
  function lancerDemo() {
    const rnd = mulberry32(o.graine ?? 7), minuteries = [], rythme = Math.max(0.5, +process.env.DEMO_RYTHME || 3.2);
    let k = 0, arrete = false;
    const plus = (ms, f) => minuteries.push(setTimeout(() => { if (!arrete) f(); }, ms));
    const user = i => { const n = DEMO_NOMS[i % DEMO_NOMS.length] + (i >= DEMO_NOMS.length ? String(i) : ''); return { id: 'demo-' + i, name: n, handle: n, avatar: null }; };
    const comment = () => { const u = user(k), r = DEMO_RAISONS[(k * 7 + 3) % DEMO_RAISONS.length]; k++; chat(u, r); };
    for (let i = 0; i < 9; i++) plus(150 + i * 120, comment);
    // mots-clés HUSS et ALLÔ DOUDOU dans les premiers visiteurs (effet à l'arrivée du commentaire, puis à la lecture pour d'autres)
    plus(11000, () => chat(user(900), 'huss huss je viens danser avec les lutins'));
    plus(17000, () => chat(user(901), 'allô doudou ? je veux voir le sapin'));
    const tick = () => { if (arrete || (process.env.DEMO_STOP && k >= +process.env.DEMO_STOP)) return; comment(); plus((rythme * (0.55 + rnd() * 0.9)) * 1000, tick); };
    plus(rythme * 1000 + 1200, tick);
    const likesTick = () => { like(rnd() < 0.08 ? 150 + Math.floor(rnd() * 250) : 8 + Math.floor(rnd() * 40), 0); plus(350, likesTick); };
    plus(500, likesTick);
    // cadeaux : un de chaque tranche, puis au hasard ; donateurs pris dans la file (ils avancent) ou hors file (jeton)
    const dons = [[5000, 'Rose', 1, 'plus_1'], [9500, 'Bonnet', 10, 'plus_5'], [13000, 'Flocon', 199, 'avalanche'], [19000, 'Étoile', 30, 'en_tete'], [27000, 'Couronne', 1000, 'lutin_chef']];
    for (const [t, nom, p] of dons) plus(t, () => { const q = file.items[Math.min(file.total - 1, 3 + Math.floor(rnd() * 4))]; cadeau(q ? { id: q.id, name: q.name, avatar: q.avatar } : user(500 + Math.floor(rnd() * 30)), { nom, pieces: p }); });
    const donsAuHasard = () => { const p = [1, 1, 1, 5, 10, 30, 99, 199, 1000][Math.floor(rnd() * 9)]; const q = file.items[Math.floor(rnd() * Math.max(1, file.total))];
      cadeau(q ? { id: q.id, name: q.name, avatar: q.avatar } : user(600 + k), { nom: '', pieces: p }); plus(9000 + rnd() * 12000, donsAuHasard); };
    plus(40000, donsAuHasard);
    // abonnés : souvent quelqu'un qui attend loin dans la file (on le voit gagner ses places), sinon un nouveau
    const abonnes = () => { const q = file.total > 8 && rnd() < 0.6 ? file.items[6 + Math.floor(rnd() * (file.total - 6))] : null;
      follow(q ? { id: q.id, name: q.name, avatar: q.avatar } : user(300 + Math.floor(rnd() * 40))); plus(7000 + rnd() * 6000, abonnes); };
    plus(3500, abonnes);
    return () => { arrete = true; minuteries.forEach(clearTimeout); };
  }

  // ---------- lien https Cloudflare (lien.js) : affiché ici aussi, et signalé s'il change
  const LIEN_TXT = path.join(o.dossier, 'lien_live.txt'); let lienVu = '';
  const lienMaj = () => { let l = ''; try { l = fs.readFileSync(LIEN_TXT, 'utf8').trim(); } catch {} if (!l || l === lienVu) return;
    const avant = lienVu; lienVu = l; log(avant ? `[LIEN] ⚠ NOUVEAU lien Cloudflare : recolle-le dans LIVE Studio → ${l}` : `[LIEN] Lien Cloudflare du live : ${l}`); };

  function demarrer() {
    return new Promise(res => server.listen(o.port, () => {
      const port = server.address().port;
      if (o.live) fs.watchFile(LIEN_TXT, { interval: 2000 }, lienMaj), lienMaj();
      const ia = !REG.ia ? 'moteur local (ia=non)' : CLIENT ? `Claude (${REG.modele}, effort bas, repli automatique) + moteur local en secours` : 'moteur local (pas de clé Claude : gratuit)';
      log(`Poste-Frontière prêt : http://localhost:${port}  ${demo ? '(MODE DÉMO)' : '(live @' + o.utilisateur + ')'}\n   Répliques : ${ia} · ${Math.round(REG.partRefus * 100)} % de refoulés`);
      if (o.live) { if (demo) { if (o.demoAuto) demoArret = lancerDemo(); } else live(); }
      res(port);
    }));
  }
  function arreter() {
    clearInterval(minuterieBoucle); clearInterval(minuterieMeilleur); clearInterval(minuterieBilan); clearTimeout(minuterieAttente); clearTimeout(likesMinuterie);
    fs.unwatchFile(REG_TXT, surReglages); fs.unwatchFile(LIEN_TXT, lienMaj); fs.unwatchFile(BANNIS_TXT, lireBannis); clearTimeout(placeMin); motsCles.arreter(); musique.arreter();
    if (demoArret) demoArret(); try { conn && conn.disconnect(); } catch {}
    if (!o.voixObjet) try { voix.arreter(); } catch {}
    compteurs.persister();
    for (const c of wss.clients) try { c.terminate(); } catch {}
    return new Promise(r => { wss.close(); server.close(() => r()); });
  }
  return { demarrer, arreter, chat, cadeau, like, follow, regie, file, compteurs, server, wss, etat: () => ({ courant, pause, likes, objectif, nuitJusqu, intermedes: intermedes.length }), reglages: () => REG, preparer };
}

module.exports = { creerServeur, lireReglages, ATTENTE, DEMO_RAISONS, DEMO_NOMS, VEHICULES, fnv };

if (require.main === module) {
  const lire = f => { try { return fs.readFileSync(path.join(ICI, f), 'utf8').split(/\r?\n/).map(l => l.trim()).find(l => l && !l.startsWith('#')) || ''; } catch { return ''; } };
  const tt = (process.env.TT_USER || lire('pseudo_tiktok.txt')).replace(/^@/, '');
  const s = creerServeur({ utilisateur: tt || 'TON_PSEUDO_TIKTOK' });
  s.demarrer();
  const fin = () => { s.compteurs.persister(); process.exit(0); };
  process.on('SIGINT', fin); process.on('SIGTERM', fin);
}
