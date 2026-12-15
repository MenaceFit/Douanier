// Moments forts du live, pour en faire des clips (scripts/clips.js, « Faire les clips.bat »).
// Pendant le live, chaque message envoyé à l'écran est noté dans moments/AAAA-MM-JJ/journal.jsonl ({t, m}), avec, juste
// avant chaque visiteur, l'état de l'écran ({t, etat}). Chaque passage reçoit une note quand il se termine ({t, moment}) :
//   RÉCIDIVISTE +2 · 3ᵉ visite ou plus +1 · réplique de Claude +1 · mot-clé +1 · cadeau +1 · lutin en chef +2 ·
//   avalanche +3 · nuit magique +3. Sujet grave (3114) : jamais de clip.
// Les voix (voix_live/*.wav, effacées au fil du live) des passages notés 2 ou plus sont copiées dans moments/…/voix/.
// Le journal ne garde qu'un message de likes toutes les 2 s ; 60 Mo par jour au plus ; dossiers de plus de 14 jours effacés.
const fs = require('fs'), path = require('path');

const IGNORES = new Set(['regie_etat', 'etat_pause', 'perf']);
const POINTS = { recidiviste: 2, habitue: 1, claude: 1, mot_cle: 1, cadeau: 1, lutin_chef: 2, avalanche: 3, nuit_magique: 3 };
const jourDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

class Moments {
  constructor({ dossier, voixDir, horloge = Date.now, log = () => {}, actif = () => true, maxOctets = 60e6, garderJours = 14 }) {
    Object.assign(this, { dossier, voixDir, horloge, log, actif, maxOctets, garderJours });
    this.jour = null; this.taille = 0; this.courant = null; this.dernierLikes = 0; this.plein = false;
  }
  dossierJour() {
    const j = jourDe(this.horloge());
    if (j !== this.jour) {
      this.jour = j; this.plein = false;
      const d = path.join(this.dossier, j); fs.mkdirSync(path.join(d, 'voix'), { recursive: true });
      try { this.taille = fs.statSync(path.join(d, 'journal.jsonl')).size; } catch { this.taille = 0; }
      this.menage();
    }
    return path.join(this.dossier, j);
  }
  menage() {   // dossiers de jours trop anciens
    try {
      const limite = jourDe(this.horloge() - this.garderJours * 864e5);
      for (const n of fs.readdirSync(this.dossier)) if (/^\d{4}-\d\d-\d\d$/.test(n) && n < limite) fs.rmSync(path.join(this.dossier, n), { recursive: true, force: true });
    } catch {}
  }
  ligne(o) {
    if (this.plein) return;
    const d = this.dossierJour(); let l; try { l = JSON.stringify({ t: this.horloge(), ...o }) + '\n'; } catch { return; }
    if (this.taille + l.length > this.maxOctets) { this.plein = true; this.log(`[MOMENTS] journal du jour plein (${Math.round(this.maxOctets / 1e6)} Mo) : plus de moments notés aujourd'hui`); return; }
    this.taille += l.length;
    try { fs.appendFileSync(path.join(d, 'journal.jsonl'), l); } catch (e) { this.plein = true; this.log('[MOMENTS] écriture impossible : ' + e.message); }
  }
  // état de l'écran juste avant un visiteur : le clip démarre de là
  etatAvant(etat) { if (this.actif()) this.ligne({ etat }); }
  noter(m) {
    if (!this.actif() || !m || IGNORES.has(m.type)) return;
    if (m.type === 'likes') { const t = this.horloge(); if (t - this.dernierLikes < 2000) return; this.dernierLikes = t; }
    if (m.type === 'visiteur') {
      this.terminer();
      const raisons = [];
      if (m.recidiviste) raisons.push('recidiviste'); else if (m.visite >= 3) raisons.push('habitue');
      if (m.source === 'claude') raisons.push('claude');
      this.courant = { jid: m.jid, pseudo: m.pseudo, verdict: m.verdict, grave: !!m.grave, raisons, voix: [m.voix_raison, m.voix_pn].filter(Boolean).map((v) => v.url), copiees: new Set() };
    }
    this.ligne({ m });
    const c = this.courant; if (!c || m.type === 'visiteur') return this.copierSiFort();
    if (m.type === 'parle' && m.voix && m.voix.url) c.voix.push(m.voix.url);   // annonce jouée dans la foulée : dans le clip aussi
    if (m.type === 'effet') {
      const r = m.effet === 'cadeau' ? 'cadeau' : m.effet;
      if (POINTS[r] && !c.raisons.includes(r)) c.raisons.push(r);
    } else if (m.type === 'role' && m.annonce && !c.raisons.includes('lutin_chef')) c.raisons.push('lutin_chef');
    this.copierSiFort();
  }
  score(c) { return c.grave ? -1 : c.raisons.reduce((s, r) => s + (POINTS[r] || 0), 0); }
  copierSiFort() {
    const c = this.courant; if (!c || this.score(c) < 2) return;
    const d = path.join(this.dossierJour(), 'voix');
    for (const u of c.voix) {
      if (!String(u).startsWith('/voix_live/')) continue;   // voix ElevenLabs : fichiers permanents, rien à garder
      const n = path.basename(String(u)); if (c.copiees.has(n) || !/^[a-z0-9_-]+\.wav$/i.test(n)) continue; c.copiees.add(n);
      // copie synchrone (≈ 130 Ko, une fraction de ms) : un échec est connu tout de suite et retenté à la fin du passage
      try { fs.copyFileSync(path.join(this.voixDir, n), path.join(d, n)); } catch (e) { c.copiees.delete(n); this.log(`[MOMENTS] voix pas encore gardée (${n}) : ${e.code || e.message}`); }
    }
  }
  // fin du passage (la page a dit « fini », ou le visiteur suivant arrive) : note du moment
  terminer(jid) {
    const c = this.courant; if (!c || (jid !== undefined && jid !== c.jid)) return;
    this.copierSiFort(); this.courant = null;   // nouvel essai pour une copie ratée
    if (this.actif()) this.ligne({ moment: { jid: c.jid, pseudo: c.pseudo, verdict: c.verdict, grave: c.grave, score: this.score(c), raisons: c.raisons } });
  }
}

// ---------- lecture d'un journal (scripts/clips.js, tests)
function lireJournal(fichier) {
  const lignes = [];
  for (const l of fs.readFileSync(fichier, 'utf8').split('\n')) { if (!l.trim()) continue; try { lignes.push(JSON.parse(l)); } catch {} }
  return lignes;
}
// les meilleurs moments : note ≥ 2, jamais un sujet grave ni un pseudo banni ; les plus forts d'abord, puis les plus récents
function meilleursMoments(lignes, { nombre = 5, bannis = new Set() } = {}) {
  const banni = (p) => bannis.has(String(p || '').trim().replace(/^@/, '').toLowerCase());
  return lignes.filter((l) => l.moment && !l.moment.grave && l.moment.score >= 2 && !banni(l.moment.pseudo))
    .sort((a, b) => b.moment.score - a.moment.score || b.t - a.t).slice(0, nombre).map((l) => l.moment);
}
// messages d'un clip : l'état de l'écran, puis tout ce qui arrive du visiteur jusqu'au suivant (15 s au plus) ; heures relatives
function extraireClip(lignes, jid) {
  const iv = lignes.findIndex((l) => l.m && l.m.type === 'visiteur' && l.m.jid === jid); if (iv < 0) return null;
  let ie = iv - 1; while (ie >= 0 && !lignes[ie].etat) { if (lignes[ie].m && lignes[ie].m.type === 'visiteur') { ie = -1; break; } ie--; }
  const t0 = lignes[iv].t - 400, out = [];
  if (ie >= 0) out.push({ t: 0, m: { ...lignes[ie].etat, type: 'etat' } });
  for (let i = iv; i < lignes.length; i++) {
    const l = lignes[i]; if (!l.m) continue;
    if (i > iv && (l.m.type === 'visiteur' || l.t - lignes[iv].t > 15000)) break;
    if (l.m.type === 'etat') continue;
    out.push({ t: Math.max(1, l.t - t0), m: l.m });
  }
  return out;
}

module.exports = { Moments, POINTS, lireJournal, meilleursMoments, extraireClip, jourDe };
