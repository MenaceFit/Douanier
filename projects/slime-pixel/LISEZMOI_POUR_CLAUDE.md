# Slime Pixel — notes pour Claude

Live TikTok « slime qui se divise » : la photo de profil de chaque spectateur part d'**un gros slime** (couleur moyenne
de la photo) qui tombe sur le plateau, puis se divise passe après passe en slimes de plus en plus petits jusqu'à
N×N, révèle la photo, se gonfle et éclate. Créé le 20/12/2026 à partir du moteur de Kunai Pixel (même file, mêmes
réglages, même serveur) parce que les lives « couteau / découpe » sont saturés. Tout est original (ateliers de slime
Blender, saupoudreuse, sons synthétisés, textes). Port **8767** (Poste-Frontière 8765, Kunai Pixel 8766).

Choix du concept (contre « pluie de billes ») : le slime réutilise le moteur de subdivision instanciée (une seule
géométrie, ≤ 40 000 instances, `construire()` ≤ 7 ms) ; des billes physiques demanderaient des milliers de corps
simulés par image.

## Fichiers
| Fichier | Rôle |
|---|---|
| `server.js` | HTTP + WebSocket, file, TikTok (`tiktok-live-connector`), démo, proxy `/img` des photos (hôtes TikTok seulement), clé `cle_page.txt` pour le lien Cloudflare |
| `lib/file.js` | UMD `SlimeFile` : `FilePixel` (tri taille desc puis arrivée, monte seulement), `tailleCadeau`, `etapes(N)` (grilles 1→N, 5 par axe) |
| `blender/construire_atelier.py` | Blender (bpy 5.3.1) : 3 ateliers de slime en Cycles → `public/assets/fonds/atelier_{0,1,2}.jpg` (caméra identique à scene.js ; plateau dessus y 0, table y −0,62), `ui/pot.png`, `ui/etagere.jpg`, `3d/saupoudreuse.glb` (matières `verre`, `paillettes`). `--apercu` (16 échantillons, ½ résolution), `--seul 0|1|2|ui|glb`. ≈ 5 min par atelier sur CPU |
| `public/js/scene.js` | Three.js : fond = image Blender (caméra FIXE, secousse/zoom en CSS), slimes `InstancedMesh` (3 niveaux de détail, gélatine `MeshPhysicalMaterial` clearcoat + sheen, **sans transmission**), gouttes et paillettes en `Points`, blob rose d'attente |
| `public/js/main.js` | messages WS, interface, sons ; mode vidéo `__pas(dt)` / `__rendreSon(s)` |
| `public/js/sons.js` | bruitages Web Audio (squish, bloop, boing, splash) + musique ; `JournalSons` / `rendreJournal` pour la vidéo |
| `public/js/portrait.js` | photo via `/img`, sinon portrait dessiné depuis le pseudo |
| `public/regie.html` | page de régie locale : MP3 (glisser-déposer), musique, volume, vitesse, pause, file |
| `scripts/composer_musique.py` | boucle originale 128 BPM → `public/assets/audio/musique.*` |
| `scripts/video_demo.js` | vidéo de démo 1080×1920 (serveur `--demo`, page en mode vidéo) |

## Déroulé d'un tour (scene.js `tour()`)
1. Chute : `gel.y` 9 → 0 en 190 ms (étiré `gel.s` 1,25), « splat » : 70 gouttes de la couleur moyenne, `boing(420, 1.25)`.
2. Passes (`etapes(N)`) sans outil : derrière le front, `construire()` applique aux slimes neufs une oscillation amortie
   dans l'espace `s = 1 + 0,62·cos(1,6πk)·e^(−1,9k)`, k = distance/0,85 (hauteur × s, largeur ÷ √s : volume constant).
   À chaque colonne, un « pop » (`surTic`) et 2–3 gouttes de la couleur locale (`moyenne()` sur 2×2 px).
3. Fin de passe : `boing()` (écrasement global `gel.s`, lu par `ecrire()`, largeur × 1 + (1 − s)·0,45) + vague.
4. Révélation : reflet + saupoudreuse à paillettes (`surPaillettes`).
5. Charge (`surCharge`) : gonfle 210 ms en tremblant, s'aplatit 55 ms, puis `eclabousser()` : slimes étirés dans le
   sens de leur vitesse (quaternion vers la vitesse, volume constant) + ≤ 700 gouttes aux couleurs de la photo.
Rappels pour main.js : `surPose, surCompte, surDivision, surTic, surDivisions, surFinPasse, surRevele, surPaillettes,
surCharge, surExplosion`.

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
≈ 3,3 s par photo (passes 190 → 80 ms) ; `turbo` ×1,2 dès 6 en file, ×1,4 dès 15 (`courant.turbo`).

## Interface (1080×1920)
File (5 cases + ×total) → « ? »/pseudo doré → pastille taille → plateau 3D (atelier par thème) → N DIVISIONS →
compteur de slimes + barre → cases des paliers (`cadeaux=` de reglages.txt) → panneau « LE JEU » COMMENTE / ABONNEMENT →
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

## Atelier (style)
- Fonds : ne pas bouger la caméra Three (le fond est rendu depuis ce point de vue) ; tout mouvement = transform CSS de
  `#c3d` (toujours ≥ 1,012 pour ne jamais montrer un bord). Mochi compense ce zoom dans son viewport.
- Étagère « PROCHAINS SLIMES » : `.qp` = pot PNG + `.ph` ronde (photo). Titre inconnu « DEVINE QUI ? ». Panneau
  « LE JEU » = `#banniere` (gelée de raisin). Palette bonbon : blanc rosé #fff7fd, contour mûre #3b1052, rose #ff4f9a,
  menthe #4fe3c1, violet #b36bff.
- Rétention (server.js) : `devine(texte, nom)` (3 premiers avant le message `revele` de la page → notif `prio`),
  `passages` (→ `tour.passage`, badge « 2e PASSAGE »), « X entre dans l'atelier · n°N » (≤ 1 / 2 s, file < 40),
  `bienvenue()` sur `WebcastEvent.MEMBER` (≤ 1 / 6 s, file < 12, jamais en démo). La démo fait deviner 14 % du temps.

## Engagement (20/12, 2e passe)
- Jauge de taps : `like(user, n)` sur `WebcastEvent.LIKE` (`likeCount`) ; seuil `jauge_likes` (auto = 15 × spectateurs
  de `ROOM_USER`, borné 150–3000). Pleine → message `feu`, `feuEnAttente` ; le prochain tour réel passe à
  `taille_mega_slime` (128) avec `tour.feu`. Messages `jauge` (≤ 3/s, champ `taps` → bonbons qui montent `#bulles`).
  Récompense collective (personne n'achète une place) : à garder ainsi.
- Vote du décor : `lancerVote()` au début de chaque tour n° multiple de `vote_decor` (6) ; chat « 1 », « 2 », « 3 »
  (un vote par personne) pendant 20 s (`voteMs`) ; `themeVote` impose l'atelier du tour suivant. Messages `vote`, `vote_fin`.
- `detectives` → message `top` (3 premiers) ; notif « 👑 prend la tête » quand le n°1 change (≥ 2 bonnes réponses).
- « place ? / ma place / mon tour / ? » → notif `prio` avec n° et `attenteTxt(pos)` (durée moyenne des tours, lissée) ;
  ≤ 1 / 20 s par personne. « entre dans l'atelier · n°N · ~X min ».
- `WebcastEvent.SHARE` → `partage()` : simple merci (≤ 1 / 5 s), jamais de récompense.
- Panneau : pages `#ard-menu` / `#ard-top` (tournent 9 s / 6 s) / `#ard-vote` (prioritaire) + `#jauge` en bas.
- Vidéo de démo : `SP_FORCE` (JSON → `reglagesForces`) et `SP_VOTE_MS` : le serveur est en temps réel mais la page
  capture ~15× plus lentement, donc vote tous les 4 tours, jauge à 1400 et vote de 110 s réelles (≈ 8 s de vidéo).

## Fluidité et animations (20/12, d'après une 2e vidéo de référence)
- Cadence : `images_par_seconde=auto` (défaut) → 60 i/s, repli à 30 si < 48 i/s pendant 10 s, puis seulement la
  qualité baisse. 30/60 fixe ; `?ips=` gagne. `window.__reglerIps` reçoit `etat.ips`. Mesuré ici (swiftshader) :
  `construire()` ≤ 7 ms à 40 000 cases, donc le coût CPU de 60 i/s reste bas ; le GPU du PC n'est pas mesurable ici.
- Vague de fin de passe : `this.vague = {axe, pos, amp}` lue par `ecrire()` (hauteur × 1 + amp·e^(−0,9 d²)), 320 ms,
  non bloquante (la passe suivante continue ; `ecrire()` n'est appelé par la vague que hors front).
- Révélation : `lettres()` découpe le pseudo en `<span class="l">` qui sautent en cascade (34 ms d'écart, ≤ 28 caractères),
  dégradé doré porté par chaque lettre.
- Vidéo de démo à 60 i/s : `DEMO_IPS=60 node scripts/video_demo.js 30`.
