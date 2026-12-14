// Découpe les fichiers ElevenLabs (un fichier = un bloc de voix_elevenlabs/repliques.json) phrase par phrase.
//   node scripts/decouper_elevenlabs.js [dossier des fichiers reçus = voix_elevenlabs/recus] [--sortie dossier = voix_elevenlabs]
//                                       [--coupes recus/coupes.json]   (repères de scripts/aligner_elevenlabs.py, facultatif)
// Fichiers acceptés : 01.mp3, 02.wav… (le numéro du bloc au début du nom ; mp3, wav, m4a, ogg, flac).
// Sortie : voix_elevenlabs/phrases/<id>.mp3 (ex. 17-3.mp3) et voix_elevenlabs/index.json, lus par lib/banque.js.
//
// Coupe : les phrases d'un bloc sont séparées par des silences. On choisit les (n − 1) silences qui donnent les durées
// de phrase les plus proches de la longueur de leur texte (programmation dynamique : un long silence compte pour une
// coupure, une phrase trois fois trop longue ou trop courte est pénalisée), puis on rogne chaque phrase (50 ms de marge).
// Avec --coupes (reconnaissance vocale) : la coupure i doit tomber dans l'intervalle entendu entre la phrase i et la
// suivante (pénalité forte sinon) ; s'il n'y a aucun silence dedans, on coupe au point le plus calme de l'intervalle.
// Niveau : chaque bloc est ramené à −16,5 LUFS (celui de la voix locale), crête ≤ −1 dBFS.
// Mesures seulement : un bloc douteux est signalé (alertes dans index.json) pour être vérifié ou régénéré.
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');

const DIR = path.join(__dirname, '..'), EL = path.join(DIR, 'voix_elevenlabs');
const opt = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const COUPES = opt('--coupes') ? JSON.parse(fs.readFileSync(path.resolve(opt('--coupes')), 'utf8')) : null;
const argSortie = process.argv.indexOf('--sortie'), OUT = argSortie > 0 ? path.resolve(process.argv[argSortie + 1]) : EL;
const POS = process.argv.slice(2).filter((x, i, l) => !x.startsWith('--') && !(i > 0 && l[i - 1].startsWith('--')));
const RECUS = path.resolve(POS[0] || path.join(EL, 'recus')), SORTIE = path.join(OUT, 'phrases');
const SR = 44100, TRAME = 0.01, CIBLE_LUFS = -16.5;
const essayer = (m) => { try { return require(m); } catch { return null; } };
const FFMPEG = (() => { const s = essayer('ffmpeg-static'); if (s && fs.existsSync(s)) return s; return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 ? 'ffmpeg' : null; })();

function decoder(f) {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status) throw new Error('lecture impossible : ' + String(r.stderr).slice(0, 200));
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length / 4);
}
function lufs(f) {   // loudness intégrée (EBU R128) mesurée par ffmpeg
  const r = spawnSync(FFMPEG, ['-nostats', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...String(r.stderr).matchAll(/\bI:\s*(-?[\d.]+) LUFS/g)].pop(); return m ? +m[1] : null;
}
const caracteres = (t) => (String(t).replace(/\[[^\]]*\]/g, '').match(/[\p{L}\p{N}]/gu) || []).length;
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

// enveloppe en dB par trame de 10 ms, et silences intérieurs (au moins minS secondes)
function silences(x, minS) {
  const n = Math.floor(TRAME * SR), db = [];
  for (let i = 0; i + n <= x.length; i += n) { let q = 0; for (let k = i; k < i + n; k++) q += x[k] * x[k]; db.push(10 * Math.log10(q / n + 1e-12)); }
  const fond = pct(db, 0.08), parole = pct(db, 0.9), seuil = Math.max(fond + 12, parole - 32);
  const fort = db.map((d) => d > seuil), debut = fort.indexOf(true), fin = fort.lastIndexOf(true);
  const runs = [];
  for (let i = debut, a = -1; i <= fin; i++) {
    if (!fort[i] && a < 0) a = i;
    if (fort[i] && a >= 0) { if ((i - a) * TRAME >= minS) runs.push({ a: a * TRAME, b: i * TRAME }); a = -1; }
  }
  return { runs, debut: debut * TRAME, fin: (fin + 1) * TRAME, fort, seuil, db };
}
// choix des n − 1 coupures : meilleure note (longs silences, durées proches de l'attendu)
// guide[i] = {a, b, sur} : intervalle entendu entre la phrase i et la suivante (ou null)
function guider(s, guide) {
  if (!guide) return s.runs;
  const runs = [...s.runs];
  for (const g of guide) {
    if (!g || !g.sur || runs.some((r) => r.b > g.a - 0.08 && r.a < g.b + 0.08)) continue;
    const i0 = Math.floor(Math.min(g.a, (g.a + g.b) / 2 - 0.1) / TRAME), i1 = Math.ceil(Math.max(g.b, (g.a + g.b) / 2 + 0.1) / TRAME);
    let k = i0; for (let i = i0; i <= i1 && i < s.db.length; i++) if (s.db[i] < s.db[k]) k = i;
    runs.push({ a: k * TRAME, b: (k + 1) * TRAME });   // pas de vrai silence : le point le plus calme de l'intervalle
  }
  return runs.filter((r) => r.a > s.debut && r.b < s.fin).sort((x, y) => x.a - y.a);
}
function couper(runs, debut, fin, poids, guide = null) {
  const n = poids.length, K = runs.length;
  if (n === 1) return { coupes: [] };
  if (K < n - 1) return null;
  const total = poids.reduce((a, b) => a + b, 0), attendu = poids.map((w) => (fin - debut) * w / total);
  const mil = runs.map((r) => (r.a + r.b) / 2);
  const seg = (t0, t1, i) => -2.5 * Math.log(Math.max(0.05, t1 - t0) / attendu[i]) ** 2;   // durée loin de l'attendu : pénalité
  const sil0 = (k) => Math.log(Math.max(0.01, runs[k].b - runs[k].a) / 0.15);               // long silence : bonne coupure
  const pres = (i, k) => {                                                                   // loin de l'intervalle entendu : pénalité
    const g = guide && guide[i]; if (!g) return 0;
    const d = Math.max(0, runs[k].a - g.b - 0.08, g.a - 0.08 - runs[k].b);
    return -((d / 0.2) ** 2) * (g.sur ? 6 : 2);
  };
  const sil = (k, i) => sil0(k) + pres(i, k);
  // M[i][k] : meilleure note quand la phrase i finit au silence k (P : silence de la coupure précédente)
  const M = [...Array(n - 1)].map(() => new Array(K).fill(-Infinity)), P = [...Array(n - 1)].map(() => new Array(K).fill(-1));
  for (let k = 0; k < K; k++) M[0][k] = seg(debut, mil[k], 0) + sil(k, 0);
  for (let i = 1; i < n - 1; i++) for (let k = i; k < K; k++) for (let j = i - 1; j < k; j++) {
    const v = M[i - 1][j] + seg(mil[j], mil[k], i) + sil(k, i); if (v > M[i][k]) { M[i][k] = v; P[i][k] = j; }
  }
  let best = -Infinity, kb = -1;
  for (let k = n - 2; k < K; k++) { const v = M[n - 2][k] + seg(mil[k], fin, n - 1); if (v > best) { best = v; kb = k; } }
  if (kb < 0) return null;
  const ks = []; for (let i = n - 2, k = kb; i >= 0; i--) { ks.unshift(k); k = P[i][k]; }
  return { coupes: ks.map((k) => runs[k]) };
}
function rogner(x, a, b, fort) {   // [a, b] en secondes, rogné aux trames fortes, 50 ms avant, 120 ms après
  let i = Math.floor(a / TRAME), j = Math.ceil(b / TRAME) - 1;
  while (i < j && !fort[i]) i++; while (j > i && !fort[j]) j--;
  const s = Math.max(0, Math.round((i * TRAME - 0.05) * SR)), e = Math.min(x.length, Math.round(((j + 1) * TRAME + 0.12) * SR));
  const seg = x.subarray(s, e); seg.extrait = [+(s / SR).toFixed(3), +(e / SR).toFixed(3)]; return seg;
}
function encoder(seg, gain, f) {
  const fondu = Math.min(seg.length, Math.round(0.008 * SR)), y = Float32Array.from(seg, (v) => v * gain);
  for (let i = 0; i < fondu; i++) { y[i] *= i / fondu; y[y.length - 1 - i] *= i / fondu; }   // pas de clic aux coupures
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', f], { input: Buffer.from(y.buffer) });
  if (r.status) throw new Error('encodage : ' + String(r.stderr).slice(0, 200));
  return y.length / SR;
}

(function main() {
  if (!FFMPEG) throw new Error('ffmpeg introuvable (module ffmpeg-static : npm install)');
  if (!fs.existsSync(RECUS)) throw new Error(`dossier introuvable : ${RECUS} (mets-y 01.mp3, 02.mp3…)`);
  const banque = JSON.parse(fs.readFileSync(path.join(EL, 'repliques.json'), 'utf8'));
  const fichiers = fs.readdirSync(RECUS).filter((n) => /^\d{1,2}(\D.*)?\.(mp3|wav|m4a|ogg|flac)$/i.test(n));
  const parBloc = {}; for (const n of fichiers) { const b = String(parseInt(n, 10)).padStart(2, '0'); if (!parBloc[b] || n.length < parBloc[b].length) parBloc[b] = n; }
  fs.mkdirSync(SORTIE, { recursive: true });
  let ancien = {}; try { ancien = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')).phrases || {}; } catch {}
  const index = { genere: new Date().toISOString(), cible_lufs: CIBLE_LUFS, phrases: { ...ancien }, alertes: [] };
  let ok = 0, nbPhrases = 0;
  for (const b of banque.blocs) {
    const nom = parBloc[b.bloc]; if (!nom) continue;
    const f = path.join(RECUS, nom), x = decoder(f), n = b.phrases.length, poids = b.phrases.map((p) => caracteres(p.texte_elevenlabs) + 6);
    const g = COUPES && COUPES[b.bloc], guide = g && g.coupes && g.coupes.length === n - 1 ? g.coupes : null;
    if (g && g.alerte) index.alertes.push({ bloc: b.bloc, alerte: 'reconnaissance vocale : ' + g.alerte });
    let s, c = null;
    for (const minS of guide ? [0.06] : [0.15, 0.1, 0.06]) { s = silences(x, minS); c = couper(guider(s, guide), s.debut, s.fin, poids, guide); if (c) break; }
    // deux méthodes indépendantes : avec la reconnaissance vocale et avec les silences seuls ; un désaccord = à écouter
    if (guide && c) {
      let s0, c0 = null; for (const minS of [0.15, 0.1, 0.06]) { s0 = silences(x, minS); c0 = couper(s0.runs, s0.debut, s0.fin, poids); if (c0) break; }
      const mid = (r) => (r.a + r.b) / 2, ecarts = [];
      c.coupes.forEach((r, i) => {
        const gi = guide[i], hors = gi ? Math.max(0, r.a - gi.b, gi.a - r.b) : 0;
        if (gi && gi.sur && hors > 0.05) index.alertes.push({ bloc: b.bloc, alerte: `coupure ${i + 1} à ${hors.toFixed(2)} s de l'intervalle entendu (${b.phrases[i].id} / ${b.phrases[i + 1].id}) : écouter` });
        if (c0 && Math.abs(mid(c0.coupes[i]) - mid(r)) > 0.3) ecarts.push(`${b.phrases[i].id}|${b.phrases[i + 1].id} (${mid(c0.coupes[i]).toFixed(2)} → ${mid(r).toFixed(2)} s)`);
      });
      if (ecarts.length) { (index.corrigees ??= []).push({ bloc: b.bloc, coupures: ecarts }); console.log(`  ↺ bloc ${b.bloc} : coupure déplacée par la reconnaissance vocale : ${ecarts.join(', ')}`); }
    }
    if (!c) { index.alertes.push({ bloc: b.bloc, alerte: `${s.runs.length + 1} morceaux trouvés pour ${n} phrases : pauses trop courtes, régénère le bloc` }); console.log(`  ✖ bloc ${b.bloc} (${nom}) : phrases collées, régénère-le`); continue; }
    const L = lufs(f); let gain = L === null ? 1 : 10 ** ((CIBLE_LUFS - L) / 20);
    let crete = 0; for (const v of x) crete = Math.max(crete, Math.abs(v)); if (crete * gain > 0.89) gain = 0.89 / crete;   // ≤ −1 dBFS
    const bornes = [s.debut, ...c.coupes.map((r) => (r.a + r.b) / 2), s.fin], durees = [];
    for (let i = 0; i < n; i++) {
      const id = b.phrases[i].id, seg = rogner(x, bornes[i], bornes[i + 1], s.fort);
      const d = encoder(seg, gain, path.join(SORTIE, id + '.mp3'));
      // extrait : début et fin (secondes) dans le fichier reçu, pour vérifier un bloc à la main
      index.phrases[id] = { fichier: `phrases/${id}.mp3`, duree: +d.toFixed(2), bloc: b.bloc, extrait: seg.extrait }; durees.push(d); nbPhrases++;
    }
    // contrôle : durée par lettre de chaque phrase comparée à la médiane du bloc
    const r = durees.map((d, i) => d / poids[i]), med = pct(r, 0.5), bizarres = r.map((v, i) => [i, v / med]).filter(([, q]) => q > 2 || q < 0.45);
    if (bizarres.length) index.alertes.push({ bloc: b.bloc, alerte: 'durée inhabituelle : ' + bizarres.map(([i, q]) => `${b.phrases[i].id} (×${q.toFixed(1)})`).join(', ') });
    ok++;
    console.log(`  ${bizarres.length ? '⚠' : '✓'} bloc ${b.bloc} (${nom}) : ${n} phrases · ${durees.map((d) => d.toFixed(1)).join(' / ')} s · ${L === null ? '?' : L.toFixed(1)} LUFS → ${CIBLE_LUFS}`);
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`\n${ok} bloc(s) découpé(s), ${nbPhrases} phrase(s) → ${SORTIE}${index.alertes.length ? `\n⚠ ${index.alertes.length} alerte(s) : voir index.json` : ''}`);
  const manque = banque.blocs.filter((b) => !parBloc[b.bloc]).map((b) => b.bloc);
  if (manque.length) console.log(`Blocs pas encore reçus : ${manque.join(', ')} (le live prend la voix locale pour ces cas)`);
})();
