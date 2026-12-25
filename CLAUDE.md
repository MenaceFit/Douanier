# Douanier — instructions pour Claude

Dépôt de lives TikTok interactifs. Langue de travail : **français**.

## Règles non négociables
1. Ne jamais prétendre avoir vu, entendu ou rendu ce qui n'a pas été fait. L'audio se **mesure** (onsets, RMS,
   LUFS) : Claude ne l'écoute pas. Un rendu n'est « OK » qu'après avoir relu les images.
2. Reproduire un **style** ou une mécanique, jamais les assets, personnages, textes, musiques, logos de la référence.
3. Secrets : ne jamais demander, afficher ni commiter une clé (`cle_claude.txt`, `cle_page.txt` sont ignorés par git).
4. Toute vidéo passe `tools/finish.sh` puis `tools/qc_check.py` avant livraison.
5. ElevenLabs : ne rien dépenser sans l'accord de l'utilisateur (voix locales Piper).

## Carte du dépôt
| Dossier | Rôle |
|---|---|
| `projects/` | un dossier par live (code, tests, doc pour Claude, mode d'emploi utilisateur) |
| `references/analyses/` | analyses mesurées des vidéos de référence (les images de tiers ne sont pas versionnées) |
| `tools/` | `analyze_reference.py` (analyse d'une vidéo), `finish.sh` (loudness −14 LUFS + export), `qc_check.py` (QC) |
| `out/` | rendus (ignoré par git) |

## Live TikTok
- **Le Poste-Frontière du Père Noël** (`projects/pere-noel-douane/`, depuis le 13/12/2026) : chaque commentaire est
  une demande pour entrer au village ; le Père Noël douanier rend son verdict (ADMIS / REFOULÉ) dans un village
  d'hiver 3D (Blender → GLB → Three.js). Cahier des charges : `PROMPT.md` ; notes : `LISEZMOI_POUR_CLAUDE.md` ;
  mode d'emploi : `DEPANNAGE.md`. Règle : **un cadeau TikTok ne change jamais le verdict**. Tests :
  `cd projects/pere-noel-douane && npm test`. Lancement Windows : `Installer et lancer le live.bat`.
- **Kunai Pixel** (`projects/kunai-pixel/`, depuis le 19/12/2026) : la photo de profil de chaque commentateur est
  découpée au kunai en pixels 3D (1 → 64×64, abonnement 96×96, cadeaux 128 / 200), puis explose ; fond qui change à
  chaque tour. Notes : `LISEZMOI_POUR_CLAUDE.md` ; mode d'emploi : `DEPANNAGE.md`. Port 8766. Tests : `npm test`.
- **Slime Pixel** (`projects/slime-pixel/`, depuis le 20/12/2026) : même moteur que Kunai Pixel, nouveau concept : la
  photo de profil devient un gros slime qui tombe et se divise en slimes de plus en plus petits (1 → 64×64), puis
  éclate ; gelée calculée par la carte graphique (`gelee.js`, v2 du 21/12), 5 ateliers Blender, grande fusion. Notes : `LISEZMOI_POUR_CLAUDE.md` ; mode d'emploi :
  `DEPANNAGE.md`. Port 8767. Tests : `npm test`.
- **Sabre Pixel** (`projects/sabre-pixel/`, depuis le 21/12/2026) : remplace Kunai Pixel (même port 8766) : un sabre 3D découpe la photo de
  profil en cubes (1 → 64×64), qui se changent en pierre précieuse avant la finale (le visage n'est jamais tranché) ; sabre qui évolue avec
  le live, 5 décors Blender en relief, 5 finales, lueur HDR (`post.js`, v2 du 22/12), 4 profils de qualité choisis par mesure au démarrage (`profils.js`, 25/12), ceintures de fidélité. Notes : `LISEZMOI_POUR_CLAUDE.md` ; mode d'emploi : `DEPANNAGE.md`. Tests : `npm test`.
