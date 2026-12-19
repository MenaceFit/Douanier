# Kunai Pixel — notes pour Claude

Live TikTok « découpe en pixels » : la photo de profil de chaque spectateur est tranchée au kunai jusqu'à N×N
pixels 3D, puis explose. Mécanique reprise d'un live de référence (19/12/2026) ; tout le reste est original
(kunai, fonds dojo / sakura / nuit, textes, musique, sons). Port **8766** (le Poste-Frontière utilise 8765).

## Fichiers
| Fichier | Rôle |
|---|---|
| `server.js` | HTTP + WebSocket, file, TikTok (`tiktok-live-connector`), démo, proxy `/img` des photos (hôtes TikTok seulement), clé `cle_page.txt` pour le lien Cloudflare |
| `lib/file.js` | UMD : `FilePixel` (tri taille desc puis arrivée, monte seulement), `tailleCadeau`, `etapes(N)` (grilles 1→N, 5 par axe) |
| `public/js/scene.js` | Three.js : 3 thèmes, tuiles `InstancedMesh` (3 niveaux de détail, ≤ 40 000), table de sommes pour la couleur moyenne, balayage avec front, kunai procédural, étincelles, explosion |
| `public/js/main.js` | messages WS, interface, sons ; mode vidéo `__pas(dt)` / `__rendreSon(s)` |
| `public/js/sons.js` | bruitages Web Audio + musique ; `JournalSons` / `rendreJournal` pour la vidéo |
| `public/js/portrait.js` | photo via `/img`, sinon portrait dessiné depuis le pseudo |
| `scripts/composer_musique.py` | boucle originale 128 BPM → `public/assets/audio/musique.*` |
| `scripts/video_demo.js` | vidéo de démo 1080×1920 (serveur `--demo`, page en mode vidéo) |

## Messages
Serveur → page : `etat`, `file`, `tour {id,name,avatar,taille,theme,n}`, `attente`, `notif`, `pause`, `musique_bascule`.
Page → serveur : `pret`, `fini {id}`, `regie {action}`, `erreur`, `ecran`.

## Règles
- Démo refusée pendant un vrai live (pas de faux spectateurs). L'écran ne demande jamais de cadeau.
- Le palier abonnement (96×96) est une récompense contre un abonnement : risque de restriction, à signaler.
- Tests : `npm test`. Vidéo : `node scripts/video_demo.js 40` puis `tools/finish.sh` et `tools/qc_check.py`.
