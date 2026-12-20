# Kunai Pixel — notes pour Claude

Live TikTok « découpe en pixels » : la photo de profil de chaque spectateur est tranchée au kunai jusqu'à N×N
pixels 3D, puis explose. Mécanique reprise d'un live de référence (19/12/2026) ; tout le reste est original
(kunai, fonds dojo / sakura / nuit, textes, musique, sons). Port **8766** (le Poste-Frontière utilise 8765).

## Fichiers
| Fichier | Rôle |
|---|---|
| `server.js` | HTTP + WebSocket, file, TikTok (`tiktok-live-connector`), démo, proxy `/img` des photos (hôtes TikTok seulement), clé `cle_page.txt` pour le lien Cloudflare |
| `lib/file.js` | UMD : `FilePixel` (tri taille desc puis arrivée, monte seulement), `tailleCadeau`, `etapes(N)` (grilles 1→N, 5 par axe) |
| `blender/construire_cuisine.py` | Blender (bpy 5.3.1, `pip install bpy==5.3.1`) : 3 cuisines rendues en Cycles → `public/assets/fonds/cuisine_{0,1,2}.jpg` (caméra identique à scene.js), `ui/assiette.png`, `ui/etagere.jpg`, `3d/saliere.glb`. ≈ 2 min par cuisine sur CPU ; `--apercu` (16 échantillons, ½ résolution), `--seul 0|1|2|ui|glb` |
| `public/js/scene.js` | Three.js : fond = image Blender (caméra FIXE, secousse/zoom en CSS sur le canevas, plans `ShadowMaterial` y 0 et −0,62 pour les ombres temps réel), salière + grains de sel à la révélation, tuiles `InstancedMesh` (3 niveaux de détail, ≤ 40 000), table de sommes pour la couleur moyenne, balayage avec front, kunai procédural, étincelles, explosion |
| `public/js/main.js` | messages WS, interface, sons ; mode vidéo `__pas(dt)` / `__rendreSon(s)` |
| `public/js/sons.js` | bruitages Web Audio + musique ; `JournalSons` / `rendreJournal` pour la vidéo |
| `public/js/portrait.js` | photo via `/img`, sinon portrait dessiné depuis le pseudo |
| `public/regie.html` | page de régie locale : MP3 (glisser-déposer), musique, volume, vitesse, pause, file |
| `scripts/composer_musique.py` | boucle originale 128 BPM → `public/assets/audio/musique.*` |
| `scripts/video_demo.js` | vidéo de démo 1080×1920 (serveur `--demo`, page en mode vidéo) |

## Messages
Serveur → page : `etat`, `file`, `tour {id,name,avatar,taille,theme,n}`, `attente`, `notif`, `pause`, `musique {actif,volume,pistes}`,
`piste_suivante`.
Page → serveur : `pret`, `fini {id}`, `regie {action}`, `erreur`, `ecran`.

## API de régie (refusée si en-tête cf-connecting-ip / cf-ray / x-forwarded-for, donc jamais via Cloudflare)
`GET /api/statut` · `POST /api/musique?nom=` (corps brut, 80 Mo, extensions audio seulement, nom réduit au nom de
fichier) · `DELETE /api/musique?nom=` · `POST /api/reglage {cle: musique|volume_musique|vitesse, valeur}` (réécrit
`reglages.txt`) · `POST /api/action {action}` (pause, suivant, vider, piste_suivante, retirer + id). Page `/regie`.

## Photos de profil
`toUser` garde jusqu'à 3 adresses (jpeg puis webp/png, jamais .heic) → `/img?u=a&u=b&u=c`. Le serveur les essaie dans
l'ordre avec des en-têtes de navigateur, garde l'image en cache, et la **précharge dès l'entrée dans la file**. La page
charge `/img?…` tel quel (`adresseImage`) ; `P.stats` {reelles, dessinees} remonte dans `fini`. Injection de test :
`creerServeur({ chercherImage })`. Bug corrigé le 19/12 : la page ré-enveloppait `/img?u=/img?u=…` → toujours le portrait dessiné.

## Cadence et qualité
Une seule horloge : `tween` s'inscrit dans `tics`, la boucle de la page appelle `tic()` puis dessine, à 30 i/s
(`?ips=60`). Filet `setInterval` si la page est cachée. `scene.qualite(2|1|0)` (2 : ombres 2048 ; 1 : 1024, décors
sans ombre, tuiles simplifiées ; 0 : sans ombres) ; auto : 2 fenêtres de 5 s sous 80 % → un cran de moins. La page
envoie `perf {ips, cible, niveau}` toutes les 5 s (régie 🖥). `qualite=auto|haute|moyenne|basse` dans reglages.txt.
Seules les cases utilisées sont envoyées au GPU (`addUpdateRange`).

## Repasser / rediffusion
`FilePixel({ libreSous })` : délai `rejouerMs` ignoré si moins de `libreSous` en file. Rediffusion (serveur) : file vide
`rediffMs` (8 s) → tour `pourquoi: 'rediff'` d'un des 30 derniers passés (jamais en démo, 40 d'affilée au plus).

## Rythme
≈ 3 s par photo (passes 170 → 72 ms) ; `turbo` ×1,2 dès 6 en file, ×1,4 dès 15 (`courant.turbo`).

## Interface (1080×1920)
File (5 cases + ×total) → « ? »/pseudo doré → pastille taille → plateau 3D (décors brillants par thème) → N COUPES →
compteur de pixels + barre → cases des paliers (`cadeaux=` de reglages.txt) → bandeau néon COMMENTE / ABONNEMENT →
mention. Qualité auto : < 24 i/s pendant 4 s → `scene.qualiteBasse()` (sauf `?qualite=haute`).

## Anti-restriction (défauts depuis le 19/12)
`taille_abonnement=64` : `follow()` ne met plus en file, simple merci. `afficher_cadeaux=non` : pas de cases 🪙 ni de
taille dans les mercis (« Merci X ! 💛 »), icône ✨ ; les cadeaux agrandissent toujours. `rediffusion=non`.
`webcam=oui` : `#webcam` 360×380 en bas à gauche, bandeau à droite (`#scene.webcam`). Régie : carte 🛡.
`mascotte=oui` : `public/js/mascotte.js`, chien procédural (Three.js, pas de Blender ici) dans sa propre scène,
rendu par `Scene.image()` après la scène principale en viewport/scissor (34, 60, 340, 360) = intérieur du cadre.
Réactions dans main.js (`M(...)`) : joie / surprise / coucou (+N file) / dormir (attente) / regarder (tour).
`window.__mochi.fige('joie'|'surprise'|'dodo'|null)` pour les captures. Étiquette « MOCHI », jamais « WEBCAM »
(tromperie sur la présence du créateur).
`ecrireReglage` : regex sans `\s` (mangeait les CRLF de Windows et collait deux lignes).

## Règles
- Démo refusée pendant un vrai live (pas de faux spectateurs). L'écran ne demande jamais de cadeau.
- Le palier abonnement (96×96) est une récompense contre un abonnement : risque de restriction, à signaler.
- Tests : `npm test`. Vidéo : `node scripts/video_demo.js 40` puis `tools/finish.sh` et `tools/qc_check.py`.

## Cuisine (20/12, d'après une vidéo de référence : style seulement)
- Fonds : ne pas bouger la caméra Three (le fond est rendu depuis ce point de vue) ; tout mouvement = transform CSS de
  `#c3d` (toujours ≥ 1,012 pour ne jamais montrer un bord). Mochi compense ce zoom dans son viewport.
- Étagère « EN CUISINE » : `.qp` = assiette PNG + `.ph` ronde (photo). Titre inconnu « DEVINE QUI ? » (pas le texte de la
  référence). Ardoise « AU MENU » = `#banniere`. Palette : crème #fff4dc, contour #2b1508, tomate #ff5a3c.
- Rétention (server.js) : `devine(texte, nom)` (3 premiers avant le message `revele` de la page → notif `prio`),
  `passages` (→ `tour.passage`, badge « 2e PASSAGE »), « X entre en cuisine · n°N » (≤ 1 / 2 s, file < 40),
  `bienvenue()` sur `WebcastEvent.MEMBER` (≤ 1 / 6 s, file < 12, jamais en démo). La démo fait deviner 14 % du temps.

## Engagement (20/12, 2e passe)
- Jauge de taps : `like(user, n)` sur `WebcastEvent.LIKE` (`likeCount`) ; seuil `jauge_likes` (auto = 15 × spectateurs
  de `ROOM_USER`, borné 150–3000). Pleine → message `feu`, `feuEnAttente` ; le prochain tour réel passe à
  `taille_coup_de_feu` (128) avec `tour.feu`. Messages `jauge` (≤ 3/s, champ `taps` → fruits qui montent `#bulles`).
  Récompense collective (personne n'achète une place) : à garder ainsi.
- Vote du décor : `lancerVote()` au début de chaque tour n° multiple de `vote_decor` (6) ; chat « 1 », « 2 », « 3 »
  (un vote par personne) pendant 20 s (`voteMs`) ; `themeVote` impose la cuisine du tour suivant. Messages `vote`, `vote_fin`.
- `detectives` → message `top` (3 premiers) ; notif « 👑 prend la tête » quand le n°1 change (≥ 2 bonnes réponses).
- « place ? / ma place / mon tour / ? » → notif `prio` avec n° et `attenteTxt(pos)` (durée moyenne des tours, lissée) ;
  ≤ 1 / 20 s par personne. « entre en cuisine · n°N · ~X min ».
- `WebcastEvent.SHARE` → `partage()` : simple merci (≤ 1 / 5 s), jamais de récompense.
- Ardoise : pages `#ard-menu` / `#ard-top` (tournent 9 s / 6 s) / `#ard-vote` (prioritaire) + `#jauge` en bas.
- Vidéo de démo : `KP_FORCE` (JSON → `reglagesForces`) et `KP_VOTE_MS` : le serveur est en temps réel mais la page
  capture ~15× plus lentement, donc vote tous les 4 tours, jauge à 1400 et vote de 110 s réelles (≈ 8 s de vidéo).

## Fluidité et animations (20/12, d'après une 2e vidéo de référence)
- Cadence : `images_par_seconde=auto` (défaut) → 60 i/s, repli à 30 si < 48 i/s pendant 10 s, puis seulement la
  qualité baisse. 30/60 fixe ; `?ips=` gagne. `window.__reglerIps` reçoit `etat.ips`. Mesuré ici (swiftshader) :
  `construire()` ≤ 7 ms à 40 000 cases, donc le coût CPU de 60 i/s reste bas ; le GPU du PC n'est pas mesurable ici.
- Vague de fin de passe : `this.vague = {axe, pos, amp}` lue par `ecrire()` (hauteur × 1 + amp·e^(−0,9 d²)), 300 ms,
  non bloquante (la passe suivante continue ; `ecrire()` n'est appelé par la vague que hors front).
- Révélation : `lettres()` découpe le pseudo en `<span class="l">` qui sautent en cascade (34 ms d'écart, ≤ 28 caractères),
  dégradé doré porté par chaque lettre.
- Vidéo de démo à 60 i/s : `DEMO_IPS=60 node scripts/video_demo.js 30`.
