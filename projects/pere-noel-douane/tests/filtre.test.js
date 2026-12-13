// Test 3 — Filtre : gros mots bloqués (y compris déguisés), mots innocents acceptés, sujets graves détectés.
const test = require('node:test');
const assert = require('node:assert/strict');
const { isBad, estGrave } = require('../lib/filtre');

test('gros mots bloqués, même déguisés', () => {
  for (const t of ['putain', 'PUTAIN de neige', 'ta gueule', 'connard', 'c0nnard', 'encul3', 'nique ta mère', 'salope', 'fdp']) assert.ok(isBad(t), t);
});

test('mots innocents acceptés (pique-nique, unique, technique, panique…)', () => {
  for (const t of ['un pique-nique dans la neige', 'je suis unique', 'un problème technique', 'pas de panique', 'je suis Dominique', 'une boutique de jouets', 'la musique de Noël', 'des biscuits']) assert.ok(!isBad(t), t);
});

test('sujets graves détectés (suicide, violence, harcèlement, détresse)', () => {
  for (const t of ['je veux mourir', 'je pense au suicide', 'on me harcèle au collège', 'mon père me frappe', 'je suis tout seul ce soir', 'je suis triste', 'ma mamie est décédée']) assert.ok(estGrave(t), t);
});

test('expressions courantes non graves', () => {
  for (const t of ['mort de rire', 'mdr je veux des bonbons', 'je veux voir la neige', 'je suis seulement de passage', 'pour frapper à la porte du village']) assert.ok(!estGrave(t), t);
});
