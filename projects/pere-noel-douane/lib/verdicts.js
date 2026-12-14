// Verdict + moteur local du Poste-Frontière du Pôle Nord (sans Internet ni IA).
// Le VERDICT est tiré au sort par le serveur, à l'arrivée de la demande dans la file, avec un générateur pseudo-aléatoire
// à graine : rien d'autre (ni le texte, ni Claude, ni un cadeau TikTok) ne le choisit. Seule exception : un sujet grave
// donne toujours ADMIS (douceur, 3114).
const { simple, isBad, estGrave } = require('./filtre');

const PART_REFUS = 0.40;   // mesuré sur la référence : 283 refus / 701 candidats
const CHUTES = {
  admis: ['Entre !', 'Bienvenue !', 'Passe !', 'File au chaud !'],
  refoule: ['Dehors !', 'Demi-tour !', 'Au charbon !', 'Raté !'],
};
const MAX_POSTE = 26, MAX_REPLIQUE = 70;

// générateur pseudo-aléatoire à graine (mulberry32) : même graine = même suite de tirages
function mulberry32(graine) {
  let a = (graine >>> 0) || 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// tirage(): 'admis' | 'refoule' ; partRefus peut être une fonction (réglage relu en direct)
function creerTirage({ graine = Date.now(), partRefus = PART_REFUS } = {}) {
  const rnd = mulberry32(graine);
  return () => rnd() < (typeof partRefus === 'function' ? partRefus() : partRefus) ? 'refoule' : 'admis';
}

// ---------- thèmes : [nom, regex sur le texte simplifié (sans accents)]
const THEMES = [
  ['rien', /(pas de raison|aucune raison|sans raison|pour rien|je sais pas|\bjsp\b|comme ca|^\s*rien\b|\bnul\b)/],
  ['ego', /(le meilleur|la meilleure|le plus beau|la plus belle|\bgoat\b|\bboss\b|\broi\b|\breine\b|je suis fort|trop fort|\bbg\b|legende)/],
  ['noel', /\b(pere noel|rudolph|rudolf|lutins?|traineau|hotte|cheminee|mere noel|elfe)\b/],
  ['cadeau', /\b(cadeaux?|jouets?|ps5|ps4|playstation|iphone|telephone|console|switch|velo|tablette|airpods|xbox|robux|v.?bucks|argent|sous|thunes?)\b/],
  ['manger', /\b(manger|mange|bouffer|diner|dejeuner|gouter|repas|faim|buches?|chocolats?|bonbons?|gateaux?|crepes?|raclette|fondue|pizza|kebab|frites|tacos|biscuits?|cuisiner?)\b/],
  ['neige', /\b(neige|flocons?|ski|skier|luge|froid|glace|bonhomme|igloo|patiner|patinoire|hiver)\b/],
  ['famille', /\b(maman|mere|papa|pere|soeur|frere|cousins?|cousines?|tata|tonton|mamie|papi|famille|enfants?|fils|fille|bebe|parents)\b/],
  ['amour', /\b(amour|amoureux|amoureuse|copine|copain|cherie|cheri|crush|mariage|marier|bisous?|coeur|ma femme|mon mari)\b/],
  ['travail', /\b(travail|travailler|bosser|boulot|job|metier|stage|usine|livrer|livreur|cuisinier|patron|emploi|taff?)\b/],
  ['ecole', /\b(ecole|college|lycee|fac|cours|profs?|devoirs?|maths?|notes?|bac|brevet|controles?|exams?)\b/],
  ['dormir', /\b(dormir|dodo|sieste|lit|fatigue|fatiguee?|repos|reposer|vacances|chill)\b/],
  ['jouer', /\b(jouer|joue|jeux?|foot|football|fortnite|minecraft|roblox|match|gagner|basket|sport)\b/],
  ['animaux', /\b(chiens?|chats?|rennes?|lapins?|chevaux|cheval|animal|animaux|pingouins?|ours|hamster|poney)\b/],
  ['fete', /\b(fete|feter|anniversaire|anniv|soiree|reveillon|danser|danse|chanter|musique|chorale|karaoke)\b/],
  ['voir', /\b(voir|visiter|regarder|decouvrir|rencontrer|passer)\b/],
  ['rire', /(mdr|ptdr|\bxd\b|\blol\b|haha|blague|rigoler|rire)/],
  ['salut', /\b(bonjour|bonsoir|coucou|salut|saluer|hello|hey|wesh)\b/],   // en dernier : « salut, je veux manger » reste « manger »
];

const POSTES = {
  rien: ['Testeur de portes', 'Compteur de rien', 'Gardien du vide', 'Souffleur de bougies'],
  ego: ["Polisseur d'ego", 'Miroir officiel', 'Roi des congères', 'Statue de neige'],
  noel: ['Stagiaire de la hotte', 'Ramoneur de cheminées', 'Brosseur de rennes', 'Doubleur de lutins'],
  cadeau: ['Emballeur de vide', 'Testeur de jouets', 'Plieur de papier cadeau', 'Compteur de rubans'],
  manger: ['Goûteur de bûches', 'Gardien du chocolat', 'Démouleur de cookies', 'Touilleur de vin chaud'],
  neige: ['Compteur de flocons', 'Sculpteur de congères', 'Pelleteur en chef', 'Lisseur de neige'],
  famille: ['Gardien de chaussons', 'Raconteur de contes', 'Distributeur de câlins', 'Chauffeur de tartines'],
  amour: ['Facteur de bisous', 'Accrocheur de gui', 'Poète du verglas', 'Gardien des cœurs'],
  travail: ['Contremaître des lutins', 'Livreur de traîneau', 'Tamponneur stagiaire', 'Trieur de lettres'],
  ecole: ['Professeur de neige', 'Correcteur de lettres', 'Bibliothécaire du froid', 'Recteur des lutins'],
  dormir: ['Testeur de couettes', 'Gardien de la sieste', 'Compteur de moutons', 'Bouillotte officielle'],
  jouer: ['Arbitre de boules de neige', 'Capitaine de luge', 'Champion de bataille', 'Testeur de toupies'],
  animaux: ['Brosseur de rennes', 'Nourrisseur de pingouins', 'Promeneur de chiens', 'Dresseur de flocons'],
  fete: ['Ambianceur de chalet', 'Démêleur de guirlandes', 'Souffleur de cotillons', 'Chef de chorale'],
  voir: ['Guide du village', 'Observateur de sapins', 'Contrôleur de vitrines', 'Guetteur de traîneau'],
  salut: ["Agent d'accueil", 'Portier du village', 'Sonneur de clochettes', 'Serreur de moufles'],
  rire: ['Bouffon du village', 'Chatouilleur de lutins', 'Rigolo assermenté', 'Clown des neiges'],
  question: ['Répondeur automatique', 'Chercheur de réponses', 'Point d\'interrogation', 'Enquêteur polaire'],
  emoji: ['Traducteur d\'émojis', 'Peintre de hiéroglyphes', 'Décodeur officiel', 'Colleur de stickers'],
  court: ['Rédacteur express', 'Économe de mots', 'Télégraphiste du froid', 'Lutin minimaliste'],
  autre: ['Démêleur de guirlandes', 'Cireur de traîneau', 'Accrocheur d\'étoiles', 'Gardien des moufles', 'Testeur de sucres d\'orge', 'Ramasseur de paillettes'],
};

// {Mot} = le mot du commentaire auquel le Père Noël s'accroche, avec une majuscule
// répliques qui s'accrochent au mot du visiteur, quel que soit le thème (variété : jamais deux fois la même de suite)
const GENERIQUES = {
  admis: ['{Mot} ? Argument recevable.', '{Mot} ? Le tampon est d\'accord.', '{Mot} ? Bon. Ça passe.', '{Mot} ? J\'aime bien ce mot.',
    '{Mot} ? Mes rennes ont voté oui.', '{Mot} ? Le règlement ne dit pas non.', '{Mot} ? Ça sent bon le chocolat chaud.',
    '{Mot} ? D\'accord, mais tu essuies tes bottes.', '{Mot} ? Le village manquait de ça.', '{Mot} ? Bonne réponse. Par hasard.',
    '{Mot} ? Je note ça dans mon grand cahier.', '{Mot} ? Les lutins applaudissent. Moi aussi.'],
  refoule: ['{Mot} ? Pas convaincu.', '{Mot} ? Même mon renne rigole.', '{Mot} ? Le règlement dit non.', '{Mot} ? Revois ta copie.',
    '{Mot} ? Le tampon a dit non. Pas moi.', '{Mot} ? Ça ne passe pas la barrière.', '{Mot} ? Mes lutins ont froncé les sourcils.',
    '{Mot} ? Reviens avec une meilleure excuse.', '{Mot} ? Pas aujourd\'hui. Ni demain.', '{Mot} ? Formulaire incomplet.',
    '{Mot} ? J\'ai déjà entendu mieux. Ce matin.', '{Mot} ? Le village est complet pour ça.'],
};

const REPLIQUES = {
  rien: {
    admis: ['Pas de raison ? Moi non plus. Ça nous fait un point commun.', 'Aucune raison ? Au moins, tu es honnête.'],
    refoule: ['Pas de raison ? Pas de cheminée.', 'Rien ? Alors je te donne rien aussi.'],
  },
  ego: {
    admis: ['{Mot} ? Bon. Il faut bien quelqu\'un pour faire briller le village.', 'Le meilleur ? On va vérifier ça de près.'],
    refoule: ['Le meilleur ici, c\'est moi. J\'ai la barbe.', '{Mot} ? Ton ego ne passe pas la barrière.'],
  },
  noel: {
    admis: ['{Mot} ? Tu connais du monde ici, toi.', 'On parle de mon équipe ? Ça me touche.'],
    refoule: ['{Mot} ? On ne mentionne pas mes collègues sans rendez-vous.', 'Mes lutins ne te connaissent pas. Louche.'],
  },
  cadeau: {
    admis: ['{Mot} ? C\'est moi qui distribue, mais d\'accord.', 'Un {mot} ? Les lutins ont du travail pour toi.'],
    refoule: ['{Mot} ? Le village n\'est pas un magasin.', 'Tu viens réclamer ? Mauvaise file.'],
  },
  manger: {
    admis: ['{Mot} ? Enfin quelqu\'un de sérieux.', '{Mot} ? Les bûches t\'attendent. Une seule.'],
    refoule: ['{Mot} ? Le buffet est réservé aux rennes.', '{Mot} ? Tu as déjà des miettes sur la barbe.'],
  },
  neige: {
    admis: ['La neige ? Elle t\'attend depuis octobre.', '{Mot} ? Bon… ça passe pour cette fois.'],
    refoule: ['{Mot} ? Il y en a aussi chez toi, regarde mieux.', '{Mot} ? La neige a dit non. Je respecte.'],
  },
  famille: {
    admis: ['Pour les petits ? Mon cœur fond.', '{Mot} ? La famille, c\'est sacré au village.'],
    refoule: ['{Mot} ? Ta famille m\'a écrit. Pas la même version.', '{Mot} ? Elle n\'est pas sur ma liste.'],
  },
  amour: {
    admis: ['{Mot} ? Mon gui est prêt depuis des semaines.', 'L\'amour ? Bon, je fonds. Un peu.'],
    refoule: ['{Mot} ? Le gui est en rupture de stock.', '{Mot} ? Mes rennes trouvent ça trop mignon. Suspect.'],
  },
  travail: {
    admis: ['{Mot} ? Parfait, les lutins sont en grève.', 'Travailler ? Tu commences tout de suite.'],
    refoule: ['{Mot} ? On a déjà trop de stagiaires.', '{Mot} ? Ton CV sent le chocolat chaud.'],
  },
  ecole: {
    admis: ['{Mot} ? Un cerveau au village, ça manquait.', 'L\'école ? Tu as gagné une récréation.'],
    refoule: ['{Mot} ? Retourne réviser, la barrière t\'attendra.', '{Mot} ? Zéro pointé à la frontière.'],
  },
  dormir: {
    admis: ['{Mot} ? Le village est champion de la sieste.', '{Mot} ? Il reste un chalet bien chaud.'],
    refoule: ['{Mot} ? On dort pas au poste-frontière.', '{Mot} ? Tu vas ronfler, je le sens.'],
  },
  jouer: {
    admis: ['{Mot} ? La bataille de boules de neige commence.', '{Mot} ? Il nous manquait un joueur.'],
    refoule: ['{Mot} ? Tu triches, mes lutins l\'ont vu.', '{Mot} ? Partie terminée avant de commencer.'],
  },
  animaux: {
    admis: ['{Mot} ? Mes rennes adorent la compagnie.', 'Les animaux ? Rudolph vote pour toi.'],
    refoule: ['{Mot} ? Mes rennes sont jaloux, désolé.', '{Mot} ? Pas de papiers pour lui.'],
  },
  fete: {
    admis: ['{Mot} ? Le village avait besoin d\'ambiance.', 'Faire la fête ? Je sors les guirlandes.'],
    refoule: ['{Mot} ? Le village se couche à 19 h.', '{Mot} ? Trop de bruit pour mes oreilles.'],
  },
  voir: {
    admis: ['{Mot} ? Bon… ça passe pour cette fois.', '{Mot} ? Regarde bien, c\'est gratuit.'],
    refoule: ['{Mot} ? Il y a une webcam pour ça.', '{Mot} ? Tu verras ça de l\'autre côté.'],
  },
  salut: {
    admis: ['{Mot} ! Quelqu\'un de poli, enfin.', '{Mot} à toi aussi. La politesse ouvre.'],
    refoule: ['{Mot} ? Et au revoir.', '{Mot} ! Joli bonjour, mauvaise raison.'],
  },
  rire: {
    admis: ['Tu rigoles ? Ici on aime les rigolos.', 'Ton rire est passé avant toi. Je suis.'],
    refoule: ['Tu rigoles ? Moi aussi. Mais toi, tu restes dehors.', '{Mot} ? Ma barbe ne rit pas.'],
  },
  question: {
    admis: ['Une question ? La réponse est oui. Rare.', 'C\'est moi qui pose les questions. Bon, oui.'],
    refoule: ['Une question ? La réponse est non.', 'Je réponds aux questions en avril.'],
  },
  emoji: {
    admis: ['Des dessins ? Je n\'ai rien compris, mais j\'aime.', 'Joli dessin. Je l\'accroche au sapin.'],
    refoule: ['Des hiéroglyphes ? Mes lunettes ont démissionné.', 'Des petits dessins ? Il faut des mots ici.'],
  },
  court: {
    admis: ['Court et efficace. Je respecte.', 'Pas un mot de trop. Mes lutins adorent.'],
    refoule: ['C\'est tout ? Mon renne écrit plus long.', 'Trois lettres ? J\'ai à peine mis mes lunettes.'],
  },
  autre: {
    admis: ['{Mot} ? Bon… ça passe pour cette fois.', '{Mot} ? N\'importe quoi. J\'adore.', '{Mot} ? Mes lutins ont voté oui.', '{Mot} ? Tu m\'es sympathique, va.'],
    refoule: ['{Mot} ? Ça ne veut rien dire !', '{Mot} ? J\'ai relu deux fois. Pire.', '{Mot} ? Courageux. Mais non.', '{Mot} ? Mes lutins ont voté non.'],
  },
};

// sujet grave : jamais de blague
const GRAVE = {
  postes: ['Invité d\'honneur', 'Gardien du coin du feu', 'Ami du village'],
  repliques: ['Viens au chaud. Ici, tu n\'es pas seul.', 'Je t\'ouvre grand. Prends soin de toi.', 'Entre. Il y a une place pour toi près du feu.'],
};

const VIDES = new Set(['les', 'des', 'une', 'pour', 'avec', 'dans', 'mais', 'que', 'qui', 'est', 'suis', 'tres', 'trop', 'plus', 'moi', 'toi', 'pere', 'noel', 'cette', 'annee', 'tout', 'tous', 'bien',
  'fait', 'faire', 'avoir', 'etre', 'veux', 'voudrais', 'veut', 'vouloir', 'viens', 'vient', 'venir', 'entrer', 'rentrer', 'village', 'stp', 'svp', 'merci', 'jai', 'parce', 'comme', 'alors', 'aussi',
  'encore', 'mon', 'mes', 'ton', 'tes', 'son', 'ses', 'leur', 'leurs', 'nos', 'vos', 'sur', 'par', 'pas', 'car', 'donc', 'quoi', 'vous', 'nous', 'ils', 'elle', 'elles', 'cest', 'ici', 'aller', 'vais', 'peux']);

const pioche = (l, rnd = Math.random) => l[Math.floor(rnd() * l.length) % l.length];
const propre = t => String(t || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const lettres = t => (String(t).match(/\p{L}/gu) || []).length;
const sansEmoji = t => propre(String(t || '').replace(/[\p{Extended_Pictographic}\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, ' '));
const majuscule = m => !m ? m : /\d/.test(m) ? m.toLocaleUpperCase('fr') : m[0].toLocaleUpperCase('fr') + m.slice(1);

// mot du commentaire dans sa forme écrite, à partir d'un mot trouvé dans le texte simplifié
function motOriginal(texte, trouve) {
  if (!trouve) return null;
  const mots = sansEmoji(texte).split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean);
  const cible = simple(trouve).trim().split(/\s+/).sort((a, b) => b.length - a.length)[0];   // « le meilleur » -> « meilleur »
  const exact = mots.find(m => simple(m) === cible); if (exact) return exact;
  const deb = mots.find(m => simple(m).startsWith(cible)); return deb || null;
}
// mot le plus marquant (pour s'y accrocher) : le plus long qui n'est pas un mot vide
function motCle(texte) {
  const mots = sansEmoji(texte).split(/[^\p{L}\p{N}'’-]+/u).map(m => m.replace(/^['’-]+|['’-]+$/g, ''))
    .filter(m => m.length >= 3 && m.length <= 14 && !VIDES.has(simple(m).replace(/['’-]/g, '')) && !isBad(m) && /\p{L}/u.test(m));
  if (!mots.length) return null;
  return mots.sort((a, b) => b.length - a.length)[0];
}
function analyser(texte) {
  const n = simple(sansEmoji(texte));
  if (estGrave(texte)) return { theme: 'grave' };
  if (!lettres(texte)) return { theme: 'emoji' };
  for (const [nom, re] of THEMES) { const m = n.match(re); if (m) { const t = m[1] || m[0]; return { theme: nom, mot: motOriginal(texte, t) || null }; } }
  if (/\?\s*$/.test(n)) return { theme: 'question' };
  if (lettres(texte) < 5) return { theme: 'court' };
  return { theme: 'autre' };
}

function remplir(modele, mot) {
  if (!mot) return modele.includes('{') ? null : modele;
  const m = mot.slice(0, 14);
  return modele.replace('{Mot}', majuscule(m)).replace('{mot}', m.toLocaleLowerCase('fr'));
}

// -> {poste, replique, chute, grave, source:'local', theme}
// eviter : postes et répliques récents (pas deux fois la même phrase de suite) ; lutinChef : nom prononçable, ou null
function ecrireLocal({ raison, verdict, rnd = Math.random, lutinChef = null, eviter = [] }) {
  const frais = l => { const f = l.filter(x => !eviter.includes(x)); return f.length ? f : l; };
  const { theme, mot: m1 } = analyser(raison);
  if (theme === 'grave') return { poste: pioche(frais(GRAVE.postes), rnd), replique: pioche(frais(GRAVE.repliques), rnd), chute: 'Bienvenue !', verdict: 'admis', grave: true, source: 'local', theme };
  const mot = m1 || motCle(raison);
  const poste = pioche(frais(POSTES[theme] || POSTES.autre), rnd);
  let candidats = REPLIQUES[theme][verdict].map(x => remplir(x, mot)).filter(x => x && x.length <= MAX_REPLIQUE);
  if (!candidats.length) candidats = REPLIQUES.autre[verdict].map(x => remplir(x, mot || 'Ça')).filter(x => x && x.length <= MAX_REPLIQUE);
  const generiques = mot ? GENERIQUES[verdict].map(x => remplir(x, mot)).filter(x => x && x.length <= MAX_REPLIQUE) : [];
  const fraisSpec = candidats.filter(x => !eviter.includes(x));
  let replique = pioche(fraisSpec.length && rnd() < 0.5 ? fraisSpec : frais([...candidats, ...generiques]), rnd);
  if (lutinChef && rnd() < 0.15) {
    const c = String(lutinChef).slice(0, 18), r = verdict === 'admis' ? `Mon lutin en chef ${c} est d'accord.` : `Mon lutin en chef ${c} dit non.`;
    if (r.length <= MAX_REPLIQUE) replique = r;
  }
  return { poste, replique, chute: pioche(CHUTES[verdict], rnd), verdict, grave: false, source: 'local', theme };
}

const compter = () => {
  const p = new Set(Object.values(POSTES).flat()).size;
  let a = GENERIQUES.admis.length, r = GENERIQUES.refoule.length; for (const t of Object.values(REPLIQUES)) { a += t.admis.length; r += t.refoule.length; }
  return { postes: p, admis: a, refoule: r };
};

module.exports = { PART_REFUS, CHUTES, MAX_POSTE, MAX_REPLIQUE, mulberry32, creerTirage, THEMES, POSTES, REPLIQUES, GENERIQUES, GRAVE, analyser, motCle, ecrireLocal, propre, sansEmoji, lettres, compter };
