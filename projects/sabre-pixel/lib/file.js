// File d'attente du Sabre Pixel. Même fichier pour le serveur (require) et pour la page (mode vidéo : <script>).
// Chaque entrée = une personne et la taille de sa photo en pixels (64×64, 96×96…).
// Ordre : la plus grande taille d'abord, puis l'ordre d'arrivée. Un cadeau ou un abonnement fait MONTER la taille
// (jamais descendre) et donc avancer dans la file.
(function (racine) {
  const PALIERS_DEFAUT = { commentaire: 64, abonnement: 96, petitCadeau: 80,
    cadeaux: [{ pieces: 1, taille: 80 }, { pieces: 10, taille: 96 }, { pieces: 30, taille: 128 }, { pieces: 100, taille: 160 }, { pieces: 199, taille: 200 }] };

  // taille obtenue pour un cadeau de `pieces` pièces (cumul d'une série de cadeaux compris)
  function tailleCadeau(pieces, p = PALIERS_DEFAUT) {
    let t = p.petitCadeau;
    for (const c of [...p.cadeaux].sort((a, b) => a.pieces - b.pieces)) if (pieces >= c.pieces) t = c.taille;
    return t;
  }

  class FilePixel {
    // libreSous : si moins de libreSous personnes attendent, on peut repasser tout de suite en commentant (live calme)
    constructor({ horloge = Date.now, rejouerMs = 10 * 60000, max = 500, libreSous = 0 } = {}) {
      this.horloge = horloge; this.rejouerMs = rejouerMs; this.max = max; this.libreSous = libreSous;
      this.entrees = []; this.joue = new Map(); this.n = 0;
    }
    get total() { return this.entrees.length; }
    trouver(id) { return this.entrees.find((e) => e.id === id) || null; }
    trier() { this.entrees.sort((a, b) => b.taille - a.taille || a.ordre - b.ordre); }
    // pourquoi : 'commentaire' (refusé si déjà joué il y a peu), 'abonnement', 'cadeau' (toujours accepté)
    ajouter(user, taille, pourquoi = 'commentaire') {
      if (!user || !user.id) return { ok: false, raison: 'sans id' };
      const e = this.trouver(user.id);
      if (e) {
        if (user.avatar) e.avatar = user.avatar;   // la plus récente (les adresses de TikTok expirent)
        if (taille <= e.taille) return { ok: false, raison: 'deja', entree: e };
        e.taille = taille; this.trier(); return { ok: true, monte: true, entree: e };
      }
      const t = this.joue.get(user.id);
      if (pourquoi === 'commentaire' && t !== undefined && this.entrees.length >= this.libreSous && this.horloge() - t < this.rejouerMs) return { ok: false, raison: 'recent' };
      if (this.entrees.length >= this.max) {   // file pleine : on remplace la dernière entrée seulement si on est plus grand
        const der = this.entrees[this.entrees.length - 1];
        if (!der || der.taille >= taille) return { ok: false, raison: 'pleine' };
        this.entrees.pop();
      }
      const n = { id: user.id, name: user.name, avatar: user.avatar || null, taille, ordre: this.n++, pourquoi };
      this.entrees.push(n); this.trier();
      return { ok: true, nouveau: true, entree: n };
    }
    suivant() {
      const e = this.entrees.shift() || null;
      if (e) { this.joue.set(e.id, this.horloge()); if (this.joue.size > 5000) this.joue.delete(this.joue.keys().next().value); }
      return e;
    }
    position(id) { const i = this.entrees.findIndex((e) => e.id === id); return i < 0 ? 0 : i + 1; }
    retirer(id) { const i = this.entrees.findIndex((e) => e.id === id); if (i >= 0) this.entrees.splice(i, 1); return i >= 0; }
    vider() { this.entrees = []; }
    apercu(n = 5) { return { prochains: this.entrees.slice(0, n).map(({ id, name, avatar, taille }) => ({ id, name, avatar, taille })), total: this.entrees.length }; }
  }

  // grilles successives : chaque morceau est coupé en 2 × 2 (1 → 4 → 16 → 64 …), les facteurs impairs d'abord (96 = 3 × 32).
  // Chaque grille tombe exactement sur la précédente : un morceau est toujours coupé en morceaux entiers.
  function grilles(taille) {
    const f = []; let n = taille; for (let p = 3; n > 1 && p <= n; p += 2) while (n % p === 0) { f.push(p); n /= p; }
    let q = taille / f.reduce((a, b) => a * b, 1); while (q > 1) { f.push(2); q /= 2; }
    const r = [1]; for (const k of f) r.push(r[r.length - 1] * k); return r;
  }

  const api = { FilePixel, PALIERS_DEFAUT, tailleCadeau, grilles };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SabreFile = api;
})(typeof window !== 'undefined' ? window : globalThis);
