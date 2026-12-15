// File d'attente du poste-frontière : un commentaire = une demande d'entrée au village.
// - Une seule place par personne : un nouveau commentaire de quelqu'un qui attend met à jour sa raison, sans lui faire
//   perdre sa place (ni son verdict, fixé à l'arrivée). Le tirage avance d'un cran à CHAQUE commentaire : la suite des
//   verdicts ne dépend que de la suite des commentaires, jamais des cadeaux.
// - 300 personnes au maximum : au-delà, sortent d'abord ceux qui ne se sont plus manifestés depuis le plus longtemps
//   (dernier commentaire le plus ancien : ils ont sans doute quitté le live). Qui recommente garde sa place.
// - Cadeaux : +1 place, +5 places, passe en tête ; abonnement : +20 places (réglable). Si la personne n'est pas dans la
//   file, un jeton de priorité l'attend 10 min et s'applique à son prochain commentaire. Ni un cadeau ni un abonnement
//   ne touchent JAMAIS au verdict (champ `verdict`, fixé à l'arrivée par le tirage, jamais modifié ici).
// Horloge injectable (tests).

const EFFETS_FILE = { plus_1: 1, plus_5: 5, en_tete: Infinity, abonnement: 20 };

class FileAttente {
  constructor({ max = 300, jetonMs = 10 * 60000, horloge = Date.now, tirage = null, placesAbonnement = 20 } = {}) {
    this.max = max; this.jetonMs = jetonMs; this.horloge = horloge; this.tirage = tirage;
    this.pas = { ...EFFETS_FILE }; this.abo = placesAbonnement;   // nombre, ou fonction relue à chaque abonnement (reglages.txt)
    this.items = [];          // ordre de passage : items[0] = le prochain
    this.jetons = new Map();  // id -> [{effet, expire}]
    this.seq = 0;
  }
  get total() { return this.items.length; }
  trouver(id) { return this.items.find(i => i.id === id) || null; }
  position(id) { const i = this.items.findIndex(x => x.id === id); return i < 0 ? 0 : i + 1; }

  // user = {id, name, avatar} ; renvoie {item, nouveau, jetons:[effets appliqués]} ou null si refusé
  ajouter(user, raison, extra = {}) {
    if (!user || !user.id || !raison) return null;
    const tire = this.tirage ? this.tirage() : undefined;   // un tirage par commentaire reçu (nouveau ou mise à jour)
    const deja = this.trouver(user.id);
    if (deja) { deja.raison = raison; deja.maj = this.horloge(); if (user.avatar) deja.avatar = user.avatar; return { item: deja, nouveau: false, jetons: [] }; }
    // verdict fixé à l'arrivée (tiré par le serveur ou ici) : un cadeau, qui ne fait que déplacer, ne peut pas le changer
    const item = { id: user.id, name: user.name, avatar: user.avatar || null, raison, arrivee: this.horloge(), ordre: ++this.seq, ...extra };
    if (item.verdict === undefined) item.verdict = tire;
    this.items.push(item);
    const actif = (x) => Math.max(x.arrivee, x.maj || 0);
    while (this.items.length > this.max) {          // sort celui qui ne s'est plus manifesté depuis le plus longtemps
      let k = 0; for (let i = 1; i < this.items.length; i++) if (actif(this.items[i]) < actif(this.items[k]) || (actif(this.items[i]) === actif(this.items[k]) && this.items[i].ordre < this.items[k].ordre)) k = i;
      this.items.splice(k, 1);
    }
    if (!this.trouver(user.id)) return null;
    const appliques = [];
    for (const j of this.prendreJetons(user.id)) { this.avancer(user.id, j.effet); appliques.push(j.effet); }
    return { item, nouveau: true, jetons: appliques };
  }
  // déplace la personne selon l'effet ; renvoie true si elle est dans la file
  avancer(id, effet) {
    const i = this.items.findIndex(x => x.id === id); if (i < 0) return false;
    const pas = effet === 'abonnement' ? this.placesAbonnement : this.pas[effet]; if (!pas) return true;
    const [it] = this.items.splice(i, 1);
    this.items.splice(pas === Infinity ? 0 : Math.max(0, i - pas), 0, it);
    return true;
  }
  // cadeau de file : appliqué tout de suite, ou gardé en jeton 10 min pour le prochain commentaire
  cadeau(user, effet) {
    if (!(effet in this.pas) || (effet === 'abonnement' && !this.placesAbonnement) || !user || !user.id) return { applique: false, jeton: false };
    if (this.avancer(user.id, effet)) return { applique: true, jeton: false, position: this.position(user.id) };
    const l = this.jetons.get(user.id) || []; l.push({ effet, expire: this.horloge() + this.jetonMs }); this.jetons.set(user.id, l);
    return { applique: false, jeton: true };
  }
  // nombre de places gagnées en s'abonnant (0 = rien)
  get placesAbonnement() { const v = typeof this.abo === 'function' ? this.abo() : this.abo; return Math.max(0, Math.round(+v) || 0); }
  prendreJetons(id) {
    const l = (this.jetons.get(id) || []).filter(j => j.expire > this.horloge()); this.jetons.delete(id);
    return l;
  }
  purgerJetons() { const t = this.horloge(); for (const [id, l] of this.jetons) { const k = l.filter(j => j.expire > t); if (k.length) this.jetons.set(id, k); else this.jetons.delete(id); } }
  prochain() { return this.items.shift() || null; }
  retirer(id) { const i = this.items.findIndex(x => x.id === id); if (i >= 0) this.items.splice(i, 1); }
  visibles(n = 6) { return this.items.slice(0, n).map(i => ({ id: i.id, name: i.name })); }
  vider() { this.items.length = 0; this.jetons.clear(); }
}

module.exports = { FileAttente, EFFETS_FILE };
