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
