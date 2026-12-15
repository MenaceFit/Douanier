// Compteurs persistants du poste-frontière (fichiers locaux, ignorés par git) :
// - compteurs.json : numéro du prochain visiteur, VILLAGEOIS et REFOULÉS cumulés (jamais remis à zéro) ;
// - jour.json : effets de cadeaux du jour, les plus généreux du jour (top 3), temps cumulé de chaque Lutin en chef
//   (le plus long cumul = MEILLEUR LUTIN), visites de chaque personne (n-ième visite, refus déjà reçus), abonnés déjà
//   récompensés (+N places une seule fois par jour). Remis à zéro à minuit (heure locale du PC).
// Horloge injectable (tests : minuit simulé). Écriture atomique (fichier temporaire puis renommage).
const fs = require('fs'), path = require('path');
const { EFFETS } = require('./cadeaux');

const jourDe = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function lire(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
function ecrire(f, o) { try { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o, null, 1)); fs.renameSync(tmp, f); } catch {} }

class Compteurs {
  constructor({ dossier, prefixe = '', horloge = Date.now, depart = null } = {}) {
    this.horloge = horloge;
    this.fC = path.join(dossier, prefixe + 'compteurs.json'); this.fJ = path.join(dossier, prefixe + 'jour.json');
    const c = lire(this.fC) || depart || {};
    this.c = { numero: Math.max(1, +c.numero || 1), villageois: Math.max(0, +c.villageois || 0), refoules: Math.max(0, +c.refoules || 0) };
    const j = lire(this.fJ);
    this.j = j && j.jour === jourDe(horloge()) ? this.normJour(j) : this.jourVide();
    if (!j) this.sauver();
  }
  jourVide() { return { jour: jourDe(this.horloge()), effets: Object.fromEntries(EFFETS.map(e => [e, 0])), genereux: {}, lutins: {}, chef: null, visites: {}, abonnes: {} }; }
  normJour(j) { const v = this.jourVide(); return { ...v, ...j, effets: { ...v.effets, ...(j.effets || {}) }, genereux: j.genereux || {}, lutins: j.lutins || {}, visites: j.visites || {}, abonnes: j.abonnes || {} }; }
  sauver() { ecrire(this.fC, this.c); ecrire(this.fJ, this.j); }
  // minuit passé ? -> remise à zéro du jour (le Lutin en chef en poste le reste, son compteur repart de minuit)
  verifierMinuit() {
    const t = this.horloge(); if (jourDe(t) === this.j.jour) return false;
    const chef = this.j.chef; this.j = this.jourVide();
    if (chef) { this.j.chef = { ...chef, depuis: t }; this.j.lutins[chef.id] = { name: chef.name, avatar: chef.avatar, ms: 0 }; }
    this.sauver(); return true;
  }
  numeroSuivant() { const n = this.c.numero; this.c.numero++; this.sauver(); return n; }
  verdict(v) { if (v === 'admis') this.c.villageois++; else this.c.refoules++; this.sauver(); return this.compteurs(); }
  compteurs() { return { villageois: this.c.villageois, refoules: this.c.refoules, numero: this.c.numero }; }
  effet(e) { this.verifierMinuit(); if (e in this.j.effets) { this.j.effets[e]++; this.sauver(); } return this.j.effets; }
  effets() { return { ...this.j.effets }; }
  // vrai la première fois du jour seulement : se désabonner puis se réabonner ne redonne pas de places
  premierAbonnement(id) { this.verifierMinuit(); if (!id || this.j.abonnes[id]) return false; this.j.abonnes[id] = 1; this.sauver(); return true; }
  don(user, pieces) {
    this.verifierMinuit(); if (!user || !user.id) return this.top();
    const g = this.j.genereux[user.id] || { name: user.name, avatar: user.avatar || null, pieces: 0 };
    g.pieces += Math.max(0, Math.round(+pieces) || 0); g.name = user.name; if (user.avatar) g.avatar = user.avatar;
    this.j.genereux[user.id] = g; this.sauver(); return this.top();
  }
  // passage à la barrière : renvoie {n: n-ième visite du jour, refusAvant: refus déjà reçus aujourd'hui} (le verdict, lui, est déjà tiré)
  visite(user, verdict) {
    this.verifierMinuit(); if (!user || !user.id) return { n: 1, refusAvant: 0 };
    const V = this.j.visites, v = V[user.id] || { n: 0, refus: 0 }, avant = v.refus;
    v.n++; if (verdict !== 'admis') v.refus++; delete V[user.id]; V[user.id] = v;   // en dernier : les plus anciennes sortent d'abord
    const ids = Object.keys(V); if (ids.length > 20000) for (const id of ids.slice(0, ids.length - 20000)) delete V[id];
    this.sauver(); return { n: v.n, refusAvant: avant };
  }
  deja(id) { const v = this.j.visites[id]; return v ? { n: v.n, refus: v.refus } : null; }   // avant le passage (pour la réplique)
  top(n = 3) { return Object.entries(this.j.genereux).map(([id, g]) => ({ id, ...g })).sort((a, b) => b.pieces - a.pieces).slice(0, n); }
  // nouveau Lutin en chef : le temps de l'ancien est ajouté à son cumul du jour
  lutinChef(user) {
    this.verifierMinuit(); const t = this.horloge();
    this.cloreChef(t);
    this.j.chef = { id: user.id, name: user.name, avatar: user.avatar || null, depuis: t };
    if (!this.j.lutins[user.id]) this.j.lutins[user.id] = { name: user.name, avatar: user.avatar || null, ms: 0 };
    this.sauver(); return this.j.chef;
  }
  cloreChef(t) { const ch = this.j.chef; if (!ch) return; const l = this.j.lutins[ch.id] || (this.j.lutins[ch.id] = { name: ch.name, avatar: ch.avatar, ms: 0 }); l.ms += Math.max(0, t - ch.depuis); ch.depuis = t; }
  chef() { return this.j.chef ? { id: this.j.chef.id, name: this.j.chef.name, avatar: this.j.chef.avatar } : null; }
  // Meilleur lutin = plus long cumul du jour (le temps du chef en poste compte jusqu'à maintenant)
  meilleur() {
    this.verifierMinuit(); const t = this.horloge(); let best = null;
    for (const [id, l] of Object.entries(this.j.lutins)) {
      const ms = l.ms + (this.j.chef && this.j.chef.id === id ? Math.max(0, t - this.j.chef.depuis) : 0);
      if (!best || ms > best.ms) best = { id, name: l.name, avatar: l.avatar, ms };
    }
    return best;
  }
  persister() { if (this.j.chef) this.cloreChef(this.horloge()); this.sauver(); }
}

module.exports = { Compteurs, jourDe };
