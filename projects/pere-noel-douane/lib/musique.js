// Musique du live (reprise du Peintre Gentleman) : par défaut la musique originale du poste (public/assets/audio, créée pour ce live) ;
// si le dossier « musique » contient des fichiers de l'utilisateur (MP3 conseillé), la page les joue à la place, en aléatoire et en boucle, son seul (aucun lecteur ni clip à l'écran). radio.txt : « volume=35 »,
// « titres=non » (cacher le nom du morceau), « non » pour couper. musique/playlist.txt : la liste voulue ; le serveur dit lesquels manquent.
const fs = require('fs'), path = require('path');

function creerMusique({ dossier, send, log = console.log }) {
  const RADIO_TXT = path.join(dossier, 'radio.txt'), MUS_DIR = path.join(dossier, 'musique'), MUS_LISTE = path.join(MUS_DIR, 'playlist.txt');
  const MUS_EXT = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.webm': 'audio/webm' };
  try { fs.mkdirSync(MUS_DIR, { recursive: true }); } catch {}
  try {   // radio.txt absent, ou ancienne version (lien YouTube) : on écrit le modèle en gardant le volume et le « non »
    const ancien = fs.existsSync(RADIO_TXT) ? fs.readFileSync(RADIO_TXT, 'utf8') : null;
    if (ancien === null || /youtu/i.test(ancien)) {
      const vol = ancien && ancien.match(/^\s*volume\s*[=:]\s*(\d+)/im), non = ancien && /^\s*(non|off|aucune?|coup[ée]e?)\s*$/im.test(ancien);
      fs.writeFileSync(RADIO_TXT, ['# Musique du live : la musique originale du poste (créée pour ce live, libre de droits) ; si le dossier « musique » contient tes MP3,',
        '# ce sont eux qui passent, en aléatoire et en boucle. Son seul : pas de clip à l\'écran.',
        '# Volume de 0 à 100. « titres=non » cache le nom du morceau à l\'écran. Écris « non » sur une ligne pour couper la musique.',
        '# Pris en compte en quelques secondes, sans relancer le live.', ...(non ? ['non'] : []), 'volume=' + (vol ? vol[1] : 35), 'titres=oui', ''].join('\r\n'));
    }
  } catch {}
  function lireRadio() {
    let lignes = []; try { lignes = fs.readFileSync(RADIO_TXT, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')); } catch {}
    if (process.env.RADIO) lignes.push(process.env.RADIO);
    if (process.env.RADIO_VOLUME) lignes.push('volume=' + process.env.RADIO_VOLUME);
    const r = { actif: true, volume: 35, titres: true };
    for (const l of lignes) {
      const v = l.match(/^volume\s*[=:]\s*(\d+)/i); if (v) { r.volume = Math.max(0, Math.min(100, +v[1])); continue; }
      const t = l.match(/^titres?\s*[=:]\s*(\S+)/i); if (t) { r.titres = !/^(non|off|0|false)$/i.test(t[1]); continue; }
      if (/^(non|off|aucune?|coup[ée]e?|0)$/i.test(l)) r.actif = false; else if (/^(oui|on)$/i.test(l)) r.actif = true;
    }
    return r;
  }
  // titre et artiste lus dans les étiquettes ID3 du MP3 (sinon : le nom du fichier)
  function id3(f) {
    const fd = fs.openSync(f, 'r');
    try {
      const h = Buffer.alloc(10); fs.readSync(fd, h, 0, 10, 0);
      if (h.toString('latin1', 0, 3) !== 'ID3') return {};
      const ver = h[3], ss = (b, o) => ((b[o] & 127) << 21) | ((b[o + 1] & 127) << 14) | ((b[o + 2] & 127) << 7) | (b[o + 3] & 127);
      const b = Buffer.alloc(Math.min(ss(h, 6), 1 << 20)); fs.readSync(fd, b, 0, b.length, 10);
      const txt = d => { if (!d.length) return ''; const e = d[0]; let x = d.subarray(1), s;
        if (e === 1 || e === 2) { let be = e === 2; if (x[0] === 0xff && x[1] === 0xfe) x = x.subarray(2); else if (x[0] === 0xfe && x[1] === 0xff) { x = x.subarray(2); be = true; }
          x = Buffer.from(x.subarray(0, x.length & ~1)); if (be) x.swap16(); s = x.toString('utf16le'); }
        else s = x.toString(e === 3 ? 'utf8' : 'latin1');
        return s.replace(/\0+$/, '').replace(/\0/g, ', ').trim(); };
      const r = {}, ids = ver === 2 ? { TT2: 'titre', TP1: 'artiste' } : { TIT2: 'titre', TPE1: 'artiste' };
      let p = (ver !== 2 && h[5] & 0x40) ? (ver === 4 ? ss(b, 0) : b.readUInt32BE(0) + 4) : 0;
      const hl = ver === 2 ? 6 : 10;
      while (p + hl <= b.length && b[p] !== 0) {
        const id = b.toString('latin1', p, p + (ver === 2 ? 3 : 4));
        const sz = ver === 2 ? b.readUIntBE(p + 3, 3) : ver === 4 ? ss(b, p + 4) : b.readUInt32BE(p + 4);
        if (sz <= 0 || p + hl + sz > b.length) break;
        if (ids[id]) r[ids[id]] = txt(b.subarray(p + hl, p + hl + sz));
        p += hl + sz;
      }
      return r;
    } finally { fs.closeSync(fd); }
  }
  const tagsCache = new Map();
  function scanMusique() {
    let noms = []; try { noms = fs.readdirSync(MUS_DIR); } catch {}
    return noms.filter(n => MUS_EXT[path.extname(n).toLowerCase()]).sort((a, b) => a.localeCompare(b, 'fr')).map(n => {
      const f = path.join(MUS_DIR, n); let st; try { st = fs.statSync(f); } catch { return null; }
      if (!st.isFile() || st.size < 20000) return null;
      const k = n + '|' + st.size + '|' + st.mtimeMs;
      if (!tagsCache.has(k)) { let tg = {}; if (path.extname(n).toLowerCase() === '.mp3') try { tg = id3(f); } catch {} tagsCache.set(k, tg); }
      const tg = tagsCache.get(k), base = path.basename(n, path.extname(n)).replace(/_/g, ' ').replace(/^\s*(\d{1,3}\s*[-.)]\s*|0\d\s+)/, '').replace(/\s+/g, ' ').trim();
      return { f: n, t: (tg.titre ? (tg.artiste ? tg.artiste + ' – ' + tg.titre : tg.titre) : base.replace(/\s+-\s+/, ' – ')).slice(0, 90), k: `${tg.artiste || ''} ${tg.titre || ''} ${base}`, e: [tg.titre, base] };
    }).filter(Boolean);
  }
  const normMus = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function lireListe() { try { return fs.readFileSync(MUS_LISTE, 'utf8').split(/\r?\n/).map(l => l.replace(/^[\s*•·\-–—]+/, '').trim()).filter(l => l && !l.startsWith('#')); } catch { return []; } }
  function manquants(pistes) {   // morceaux de playlist.txt introuvables dans le dossier (titre dans le nom ou les étiquettes ; artiste exigé si le titre est court)
    const sacs = pistes.map(p => normMus(p.k)), exacts = new Set(pistes.flatMap(p => p.e.map(normMus)));   // exact : fichier « Ciel.mp3 »
    return lireListe().filter(l => {
      const m = l.split(/\s+[–—-]\s+/), titre = normMus(m.length > 1 ? m.slice(1).join(' ') : l);
      const noms = (m.length > 1 ? m[0] : '').split(/\s+(?:&|x|et|feat\.?|ft\.?)\s+|,/i).map(normMus).filter(a => a.length >= 3);
      return titre && !exacts.has(titre) && !sacs.some(s => s.includes(titre) && (titre.length >= 6 || !noms.length || noms.some(a => s.includes(a))));
    });
  }
  let radio = lireRadio(), pistes = scanMusique(), sigMus = '', dernierTitre = '', dernierTitreAt = 0;
  const radioPage = () => ({ ...radio, pistes: pistes.map(({ f, t }) => ({ f, t })) });
  function bilanMusique() {
    const liste = lireListe(), m = manquants(pistes), fm = path.join(MUS_DIR, 'manquants.txt');
    if (!pistes.length) log(`[MUSIQUE] musique originale du poste (créée pour ce live, libre de droits) · volume ${radio.volume}${radio.actif ? '' : ' · COUPÉE (radio.txt)'} · pour tes propres morceaux : dossier « musique »`);
    else log(`[MUSIQUE] ${pistes.length} morceau${pistes.length > 1 ? 'x' : ''} dans le dossier · volume ${radio.volume}${radio.actif ? '' : ' · COUPÉE (radio.txt ou choix du lanceur)'}` +
      (liste.length ? ` · playlist : ${liste.length - m.length}/${liste.length}` + (m.length ? (m.length <= 8 ? ` (manquent : ${m.join(' ; ')})` : ' (manquants listés dans musique/manquants.txt)') : ' ✔') : ''));
    try { if (m.length && pistes.length) fs.writeFileSync(fm, ['Morceaux de playlist.txt pas encore trouvés dans le dossier musique :', ...m, ''].join('\r\n')); else if (fs.existsSync(fm)) fs.unlinkSync(fm); } catch {}
  }
  function majMusique(forcer) {
    const p = scanMusique(); let lm = 0; try { lm = fs.statSync(MUS_LISTE).mtimeMs; } catch {}
    const sig = JSON.stringify([p.map(x => [x.f, x.t]), lm]); if (sig === sigMus && !forcer) return;
    const change = JSON.stringify(p.map(x => [x.f, x.t])) !== JSON.stringify(pistes.map(x => [x.f, x.t]));
    sigMus = sig; pistes = p; bilanMusique(); if (change || forcer) send({ type: 'radio', radio: radioPage() });
  }
  majMusique(); const minuterie = setInterval(majMusique, 5000);
  const surRadio = () => { const r = lireRadio(); if (JSON.stringify(r) === JSON.stringify(radio)) return;
    radio = r; log(`[MUSIQUE] radio.txt modifié : ${r.actif ? 'volume ' + r.volume + (r.titres ? '' : ', titres cachés') : 'musique coupée'}`); send({ type: 'radio', radio: radioPage() }); };
  fs.watchFile(RADIO_TXT, { interval: 3000 }, surRadio);
  const arreter = () => { clearInterval(minuterie); fs.unwatchFile(RADIO_TXT, surRadio); };
  function radioMsg(o) {
    if (o.etat === 'titre' && o.titre && (o.titre !== dernierTitre || Date.now() - dernierTitreAt > 600000)) { dernierTitre = o.titre; dernierTitreAt = Date.now(); log(`[MUSIQUE] ♪ ${String(o.titre).slice(0, 90)}`); }
    if (o.etat === 'erreur') log(`[MUSIQUE] morceau passé, illisible : ${String(o.f || '').slice(0, 90)} (fichier abîmé ou format non pris en charge : préfère le MP3)`);
    if (o.etat === 'bloque') log('[MUSIQUE] ⚠ le navigateur bloque le son automatique : pas de musique ni de voix tant qu\'on n\'a pas cliqué. Dans LIVE Studio, clique une fois sur la source « Lien » (mode Interagir) ou ouvre la page dans Chrome et clique dessus.');
    if (o.etat === 'panne') log('[MUSIQUE] ⚠ aucun morceau du dossier ne se lit : vérifie les fichiers (MP3 conseillé). Nouvel essai dans 1 min.');
  }
  // lecture d'un morceau par plages (avance rapide, reprise) : renvoie true si la requête a été traitée
  function servir(req, res, u) {
    if (!u.pathname.startsWith('/musique/')) return false;
    let n = ''; try { n = decodeURIComponent(u.pathname.slice(9)); } catch {}
    const p = pistes.find(x => x.f === n), f = p && path.join(MUS_DIR, p.f); let st = null; try { st = f && fs.statSync(f); } catch {}
    if (!st) { res.writeHead(404); res.end(); return true; }
    const type = MUS_EXT[path.extname(f).toLowerCase()], m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      const a = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (a > b) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
      fs.createReadStream(f, { start: a, end: b }).pipe(res); return true;
    }
    res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
    fs.createReadStream(f).pipe(res); return true;
  }
  return { radioPage, radioMsg, servir, majMusique, arreter };
}
module.exports = { creerMusique };
