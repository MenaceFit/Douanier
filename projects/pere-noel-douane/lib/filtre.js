// Filtre anti-grossièretés (repris du Peintre Gentleman) : pseudos et commentaires. FR, EN, arabe translittéré, autres langues.
const BAD = ['pute', 'putain', 'salope', 'connard', 'connasse', 'encule', 'enculer', 'batard', 'fdp', 'ntm', 'nique', 'niquer', 'tamere', 'ta mere', 'pd', 'pede', 'tapette', 'bougnoul', 'negro', 'negre', 'bite', 'couille', 'chatte', 'branle', 'suce', 'sucer',
  'ta gueule', 'ftg', 'enfoire', 'salaud', 'pouffiasse', 'abruti', 'debile', 'cretin', 'merde',
  'fuck', 'fck', 'shit', 'bitch', 'dick', 'cock', 'pussy', 'cunt', 'nigga', 'nigger', 'whore', 'slut', 'porn', 'sex', 'nazi', 'hitler',
  'zebi', 'zeb', 'nik', 'nikmok', 'nikomok', 'qahba', 'kahba', '9ahba', 'sharmouta', 'charmouta', 'zamel', 'zemel', 'miboun', 'hmar',
  'kurva', 'anyad', 'puta', 'puto', 'mierda', 'cabron', 'cazzo', 'merda', 'vaffanculo', 'scheisse', 'fotze', 'hure', 'blyat', 'suka', 'pizda', 'kurwa', 'orospu', 'sik', 'amk'];
const norm = t => String(t || '').normalize('NFKC').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/[5$]/g, 's');
// mots cherchés seulement en DÉBUT de mot (sinon « unique », « technique », « panique », « la mer dans »… seraient bloqués)
const DEBUT = new Set(['nique', 'niquer', 'merda']);
const isBad = t => { const n = norm(t).replace(/pique[\s-]*nique/g, 'piquenic'), flat = n.replace(/[^a-z]/g, ''), words = n.split(/[^a-z0-9]+/);
  return BAD.some(b => DEBUT.has(b) ? words.some(w => w.startsWith(b))
    : b.length <= 4 ? words.includes(b.replace(' ', '')) || (b.includes(' ') && n.includes(b)) : flat.includes(b.replace(' ', ''))); };
// texte sans accents ni majuscules, ponctuation conservée (pour les mots-clés du moteur local)
const simple = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae');   // « sœur » = « soeur »
module.exports = { BAD, norm, isBad, simple };

// Sujets graves (suicide, violence, harcèlement, deuil, maladie, détresse) : jamais de blague. Le verdict devient ADMIS,
// la réponse est douce et l'écran affiche « Besoin de parler ? 3114 (24h/24) ».
const GRAVE = /\b(suicid\w*|me tuer|me suicider|en finir|plus envie de vivre|envie de mourir|veux mourir|mourir|mort|morte|morts|deced\w*|enterrement|deuil|malade|maladie|cancer|hopital|harcel\w*|(?:me|nous|m) (?:frappe\w*|bat|battent|tape\w*)|(?:suis|est|ete|etre|etais|etait) (?:frappee?s?|battue?s?)|viol|violee?s?|violer|violences?|agress\w*|tabass\w*|depress\w*|scarif\w*|triste|tristesse|pleure|pleurer|(?:suis|sens|tout|toute|reste|vis|vit|etre) seule?|orphelin\w*|abandonn\w*)\b/;
const estGrave = t => { const n = simple(t).replace(/mort(e|s)? de rire|mdr|ptdr/g, ' ').replace(/[’']/g, ' '); return GRAVE.test(n); };
module.exports.GRAVE = GRAVE;
module.exports.estGrave = estGrave;
