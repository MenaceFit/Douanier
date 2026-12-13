# Changelog

## 2026-12-13 — Le Poste-Frontière du Père Noël (live TikTok)
- Nouveau live `projects/pere-noel-douane/`, construit de A à Z d'après `PROMPT.md` et la vidéo de référence « douane »
  (ref18) : même mécanique, même mise en page au pixel près, même rythme (≈ 7 à 8 s par visiteur), tout le contenu
  original (textes, personnages, village 3D, sons, musique).
- Back-end Node (socle du Père Noël de mauvaise foi) : file avec une place par personne, cadeaux par tranche de pièces
  (+1, +5, en tête, avalanche, Lutin en chef) sans effet sur le verdict, likes → Nuit magique, mots-clés, verdict tiré
  avant toute IA (40 % de refoulés), répliques par Claude (`claude-opus-5-5`, repli serveur) ou moteur local, deux voix
  Piper (lutin + Père Noël) préparées à l'avance, persistance des compteurs, démo.
- Village d'hiver low-poly construit par script Blender (`blender/construire_village.py`) : décor, guérite, barrière en
  sucre d'orge, Père Noël articulé, renne, trois véhicules ; rendu Three.js r187 ; secours sans WebGL (décor fixe + sprite).
- Interface HTML/CSS 1080×1920 vérifiée par test (`__layout()` à ±8 px de la section 4), tampon dessiné au canevas,
  confettis, avalanche, nuit magique, SFX synthétisés (Web Audio), musique originale par défaut
  (`scripts/composer_musique.py`) à la place de la musique de la référence (droits d'un tiers).
- Rythme : barrière lancée sur la chute de la réplique, arrivée du visiteur suivant pendant la sortie de la carte, voix
  du Père Noël un peu plus vive et silences rognés.
- Vidéo de démo en deux passes (enregistrement des messages, puis rejeu en temps virtuel image par image, son rendu hors
  ligne) : le WebGL logiciel du conteneur ne tient que 3 à 5 i/s en temps réel.
- `references/analyses/ref18/analyse.md` : mesures de la musique de la référence et résumé de l'adaptation.
