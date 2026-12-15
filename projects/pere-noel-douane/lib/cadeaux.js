// Cadeaux TikTok -> effet (cadeaux.json : par nom, sinon par tranche de pièces) + mots-clés du chat (mots_cles.json).
// Les effets ne touchent jamais au verdict : place dans la file, rôle cosmétique, effets visuels.
const fs = require('fs'), path = require('path');
const { simple } = require('./filtre');

const EFFETS = ['lutin_chef', 'avalanche', 'en_tete', 'plus_5', 'plus_1'];   // ordre des lignes du panneau : du plus gros effet au plus petit
const LIBELLES = { lutin_chef: 'DEVENIR LUTIN EN CHEF', plus_1: '+1 PLACE', en_tete: 'PASSE EN TÊTE', plus_5: '+5 PLACES', avalanche: 'AVALANCHE' };
const DEFAUT = { par_nom: {}, tranches: [{ min: 1, max: 4, effet: 'plus_1' }, { min: 5, max: 29, effet: 'plus_5' }, { min: 30, max: 99, effet: 'en_tete' }, { min: 100, max: 999, effet: 'avalanche' }, { min: 1000, effet: 'lutin_chef' }] };

function lireJson(f, defaut) { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return defaut; } }

function chargerCadeaux(fichier) {
  const c = lireJson(fichier, DEFAUT);
  const par_nom = {}; for (const [k, v] of Object.entries(c.par_nom || {})) if (EFFETS.includes(v)) par_nom[simple(k).trim()] = v;
  const tranches = (Array.isArray(c.tranches) ? c.tranches : DEFAUT.tranches).filter(t => EFFETS.includes(t.effet) && +t.min >= 0);
  return { par_nom, tranches: tranches.length ? tranches : DEFAUT.tranches };
}
// pièces = diamondCount × repeatCount ; renvoie le nom d'effet
function effetDe(conf, { nom = '', pieces = 1 } = {}) {
  const n = simple(nom).trim(); if (n && conf.par_nom[n]) return conf.par_nom[n];
  const p = Math.max(1, Math.round(+pieces) || 1);
  const t = conf.tranches.find(t => p >= +t.min && (t.max === undefined || t.max === null || p <= +t.max));
  return t ? t.effet : (p >= 1000 ? 'lutin_chef' : 'plus_1');
}
// événement « gift » du connecteur (v2) -> {pieces, nom, image} ou null si série en cours (on compte à repeatEnd)
function lireCadeau(d) {
  const g = d.gift || d.giftDetails || d.extendedGiftInfo || {};
  const type = g.type ?? g.giftType ?? d.giftType;
  if (type === 1 && !d.repeatEnd) return null;
  const valeur = +(g.diamondCount ?? d.diamondCount ?? d.extendedGiftInfo?.diamond_count) || 1;
  const pieces = Math.max(1, valeur * Math.max(1, +d.repeatCount || 1));
  const img = g.image?.urlList?.[0] || g.image?.url?.[0] || g.icon?.urlList?.[0] || d.extendedGiftInfo?.image?.url_list?.[0] || d.giftPictureUrl || null;
  return { pieces, valeur, nom: g.name || d.giftName || d.extendedGiftInfo?.name || '', image: img };
}

function chargerMotsCles(fichier) {
  const c = lireJson(fichier, { mots: [] });
  return (c.mots || []).filter(m => m && m.mot && ['danse', 'neige', 'renne', 'huss', 'allo'].includes(m.effet))
    .map(m => ({ mot: simple(m.mot).trim(), effet: m.effet, attenteMs: Math.max(1, +m.attente_s || 30) * 1000 }));
}
function creerMotsCles(fichier, horloge = Date.now) {
  let mots = chargerMotsCles(fichier);
  const derniers = new Map();
  const relire = () => { mots = chargerMotsCles(fichier); };
  try { fs.watchFile(fichier, { interval: 5000 }, relire); } catch {}
  return {
    arreter() { try { fs.unwatchFile(fichier, relire); } catch {} },
    // renvoie l'effet déclenché par ce commentaire (ou null : pas de mot-clé, ou délai de 30 s pas écoulé)
    detecter(texte) {
      const n = ' ' + simple(texte).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
      for (const m of mots) {
        const motif = m.mot.replace(/[^a-z0-9]+/g, ' ').trim(); if (!motif) continue;
        const trouve = m.effet === 'renne' ? new RegExp(`\\b${motif}s?\\b`).test(n)
          : m.effet === 'huss' ? / hu+s{2,} /.test(n)            // huss, HUSSS, huuuss…
          : m.effet === 'allo' ? / al+o+ doudou/.test(n)          // allô doudou, alo doudou, allooo doudouuu…
          : n.includes(' ' + motif + ' ');
        if (!trouve) continue;
        const t = horloge(); if (t - (derniers.get(m.mot) ?? -Infinity) < m.attenteMs) return null;
        derniers.set(m.mot, t); return { mot: m.mot, effet: m.effet };
      }
      return null;
    },
    liste: () => mots,
  };
}

module.exports = { EFFETS, LIBELLES, chargerCadeaux, effetDe, lireCadeau, creerMotsCles, chargerMotsCles };
