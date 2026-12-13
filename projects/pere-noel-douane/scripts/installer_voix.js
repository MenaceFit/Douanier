// Télécharge la voix du poste (une seule fois) : modèle Piper français « fr_FR-upmc-medium » (locuteurs « jessica » et « pierre »,
// corpus UPMC, licence CC-BY-SA 4.0), depuis le dépôt officiel des voix Piper sur Hugging Face (rhasspy/piper-voices).
// Usage : node scripts/installer_voix.js      (lancé par « Installer et lancer le live.bat »)
// Les fichiers vont dans voix/ ; leur empreinte SHA-256 est vérifiée (fichier abîmé ou modifié = refusé).
// Code de sortie : 0 = voix prête, 1 = échec (le live marche quand même, sans la voix).
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const DOSSIER = path.join(__dirname, '..', 'voix');
const BASE = process.env.VOIX_BASE || 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/upmc/medium/';
const FICHIERS = [
  { nom: 'fr_FR-upmc-medium.onnx.json', taille: 6307, sha256: 'ee6df9a4ee72b042c0f8dc666bf3045c8a0c126c71b7bc5e45d2c61bcbdf8954' },
  { nom: 'fr_FR-upmc-medium.onnx', taille: 76753841, sha256: '5fb1f33170653efe62f5d209d7c89743c5402e24e6010cb0b66cd39ec836e315' },
];

const empreinte = (f) => new Promise((ok, ko) => {
  const h = crypto.createHash('sha256');
  fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', ko);
});
const present = async (x) => {
  const f = path.join(DOSSIER, x.nom);
  try { return fs.statSync(f).size === x.taille && (await empreinte(f)) === x.sha256; } catch { return false; }
};

async function telecharger(x) {
  const res = await fetch(BASE + x.nom, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${x.nom} : téléchargement impossible (HTTP ${res.status})`);
  const tmp = path.join(DOSSIER, x.nom + '.part'), out = fs.createWriteStream(tmp), h = crypto.createHash('sha256');
  let recu = 0, dernier = -1;
  try {
    for await (const morceau of res.body) {
      recu += morceau.length; h.update(morceau);
      out.write(morceau);   // sans attendre « drain » : une pause ici peut faire planter fetch si le serveur ferme la connexion
      const pct = Math.floor(recu / x.taille * 100);
      if (x.taille > 1e6 && pct !== dernier && pct % 10 === 0) { dernier = pct; process.stdout.write(`\r    ${pct} %   `); }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  } catch (e) { out.destroy(); fs.rmSync(tmp, { force: true }); throw e; }
  if (x.taille > 1e6) process.stdout.write('\n');
  if (h.digest('hex') !== x.sha256) { fs.rmSync(tmp, { force: true }); throw new Error(`${x.nom} : fichier reçu abîmé (${recu} octets, empreinte différente). Réessaie.`); }
  fs.renameSync(tmp, path.join(DOSSIER, x.nom));
}

(async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const manquants = [];
  for (const x of FICHIERS) if (!(await present(x))) manquants.push(x);
  if (!manquants.length) { console.log('  [OK] Voix du poste (lutin + Pere Noel) deja installee'); return; }
  try {
    const s = fs.statfsSync(DOSSIER), libre = Number(s.bavail) * Number(s.bsize) / 1e6;
    if (libre < 120) throw new Error(`pas assez de place sur le disque (${Math.round(libre)} Mo libres, il en faut 120)`);
  } catch (e) { if (/place/.test(e.message)) { console.log('  [X] ' + e.message); process.exitCode = 1; return; } }
  console.log('  ... telechargement de la voix du poste (77 Mo, une seule fois) ...');
  try {
    for (const x of manquants) await telecharger(x);
    console.log('  [OK] Voix du poste (lutin + Pere Noel) installee');
  } catch (e) {
    const cause = e.cause ? ` (${e.cause.code || e.cause.message})` : '';
    console.log('  [X] ' + (e.message === 'fetch failed' ? 'connexion a Hugging Face impossible' : e.message) + cause +
      '\n      Internet, pare-feu ou antivirus ? Le live marchera sans la voix (texte seulement). Relance plus tard pour reessayer.');
    process.exitCode = 1;
  }
})();
