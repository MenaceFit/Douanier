# Slime Pixel — notes pour Claude

Live TikTok « slime qui se divise » : la photo de profil de chaque spectateur devient **un gros slime marbré** qui
tombe, se divise (1 → 4 → 16 → … → N×N), se ressoude en une plaque de gelée où la photo apparaît nette, puis finit de
quatre façons. Créé le 20/12/2026 ; **moteur v2 le 21/12/2026** (gelée calculée par la carte graphique). Tout est
original (ateliers Blender, sons synthétisés, textes). Port **8767** (Poste-Frontière 8765, Kunai Pixel 8766).

## Fichiers
| Fichier | Rôle |
|---|---|
| `server.js` | HTTP + WebSocket, file, TikTok (`tiktok-live-connector`), démo, proxy `/img` des photos (hôtes TikTok seulement), clé `cle_page.txt` pour le lien Cloudflare |
| `lib/file.js` | UMD `SlimeFile` : `FilePixel` (tri taille desc puis arrivée, monte seulement), `tailleCadeau`, `grilles(N)` (grilles emboîtées 1→N : facteurs impairs d'abord, puis ×2) |
| `blender/construire_atelier.py` | Blender (bpy 5.3.1) : 5 ateliers en Cycles → `public/assets/fonds/atelier_{0..4}.jpg` (bonbon, lagon, nuit fluo, or noir, noël ; ordre = `THEMES` de scene.js et `NOMS_THEMES` de server.js). Vue « Khronos PBR Neutral ». `--apercu`, `--seul 0..4`. ≈ 2 min par atelier sur CPU |
| `public/js/gelee.js` | la gelée : ondes → relief + couleur → maillage éclairé → ombre et lueur. Coût indépendant du nombre de slimes |
| `public/js/scene.js` | caméra fixe, décor, gouttes instanciées, patte de Mochi, partition d'un tour, 4 finales |
| `public/js/main.js` | messages WS, interface, sons ; mode vidéo `__pas(dt)` / `__rendreSon(s)` |
| `public/js/sons.js` | bruitages Web Audio (squish, bloop, boing, splash) + musique ; `JournalSons` / `rendreJournal` pour la vidéo |
| `public/js/portrait.js` | photo via `/img`, sinon portrait dessiné depuis le pseudo |
| `public/regie.html` | page de régie locale : MP3 (glisser-déposer), musique, volume, vitesse, pause, file |
| `scripts/composer_musique.py` | boucle originale 128 BPM → `public/assets/audio/musique.*` |
| `scripts/video_demo.js` | vidéo de démo 1080×1920 (serveur `--demo`, page en mode vidéo) |

## La gelée (gelee.js)
Trois passes hors écran puis le rendu : `ONDES_F` (équation d'onde, 120 pas/s fixes, chocs = doigts, gouttes, patte), `RELIEF_F`
(hauteur dans alpha, couleur dans rgb ; **toute la mise en scène est dans les uniforms `g.*`**), `SURFACE_*` (grille déplacée,
éclairée à la main : `LUMIERE`, matières, vernis), `OMBRE_F` (ombre + lumière teintée au sol).
- Division : `tAvant/tApres` (moyennes exactes par case), `uDe → uVers`, `uT` de 0 à `uEtal + uDuree` ; `uMode` 0–6 = ordre des cases.
- `uFus` ressoude, `uPhoto` photo nette, `uMarbre/uVrille/uFlou` marbrures (assez floues pour ne jamais montrer un visage tordu),
  `uTrou` déchirure, `uPop/uPopG` bulles, `uTourne/uLarge/uHaut/uRond/uCoule` formes, `u.uY` altitude (`dessous` = ventre de la boule).
- Un choc ne perce jamais la gelée (`max(0.34, …)`). Bords : hauteur lissée dans le vertex shader + alphaToCoverage (sinon dents de scie).
- `matiere(nom)` : bonbon, paillettes, nacre, metal, bulles, galaxie, neon, givre. `niveau(0|1|2)` = relief 512 / 768 / 1024.

## Déroulé d'un tour (scene.js `tour()`), en temps de musique (B = 60/128 s ÷ vitesse)
0–1 chute · 1 impact (sur le temps) · 2–… divisions (1 temps pour les 3 premières, puis ½) · révélation · la patte appuie 2 fois
sur le temps · finale (`eclat`, `tourbillon`, `bulles`, `coulee`). ≈ 12 temps ≈ 5,7 s en 64×64. `retard` = `sons.avantTemps()` cale le départ
sur la musique du jeu (musique originale seulement). Rappels : `surPose, surCompte(n,total), surDivision, surTic(p), surFinPasse, surRevele,
surAppui, surCharge(finale), surBulle(k), surExplosion(finale)`. `remplacer()` change la photo en plein tour (photo cachée).

## Messages
Serveur → page : `etat`, `file`, `tour {id,name,avatar,taille,theme,matiere,finale,n,pourquoi,gens?,cases?}`, `doigt`, `fusion_dans {n}`, `masquer {id}`, `attente`, `notif`, `pause`, `musique {actif,volume,pistes}`,
`piste_suivante`.
Page → serveur : `pret`, `fini {id}`, `regie {action}`, `erreur`, `ecran`.

## API de régie (refusée si en-tête cf-connecting-ip / cf-ray / x-forwarded-for, donc jamais via Cloudflare)
`GET /api/statut` · `POST /api/musique?nom=` (corps brut, 80 Mo, extensions audio seulement, nom réduit au nom de
fichier) · `DELETE /api/musique?nom=` · `POST /api/reglage {cle: musique|volume_musique|vitesse, valeur}` (réécrit
`reglages.txt`) · `POST /api/action {action}` (pause, suivant, vider, piste_suivante, retirer + id, masquer + id). Page `/regie`.

## Photos de profil
`toUser` garde jusqu'à 3 adresses (jpeg puis webp/png, jamais .heic) → `/img?u=a&u=b&u=c`. Le serveur les essaie dans
l'ordre avec des en-têtes de navigateur, garde l'image en cache, et la **précharge dès l'entrée dans la file**. La page
charge `/img?…` tel quel (`adresseImage`) ; `P.stats` {reelles, dessinees} remonte dans `fini`. Injection de test :
`creerServeur({ chercherImage })`. Bug corrigé le 19/12 : la page ré-enveloppait `/img?u=/img?u=…` → toujours le portrait dessiné.

## Cadence et qualité
Une seule horloge : `tween` s'inscrit dans `tics`, la boucle de la page appelle `tic()` puis dessine, à 30 i/s
(`?ips=60`). Filet `setInterval` si la page est cachée. `scene.qualite(2|1|0)` (relief 1024 / 768 / 512) ; auto : 2 fenêtres de 5 s sous 80 % → un cran de moins. La page
envoie `perf {ips, cible, niveau}` toutes les 5 s (régie 🖥). `qualite=auto|haute|moyenne|basse` dans reglages.txt.

## Repasser / rediffusion
`FilePixel({ libreSous })` : délai `rejouerMs` ignoré si moins de `libreSous` en file. Rediffusion (serveur) : file vide
`rediffMs` (8 s) → tour `pourquoi: 'rediff'` d'un des 30 derniers passés (jamais en démo, 40 d'affilée au plus).

## Rythme
`turbo` ×1,2 dès 6 en file, ×1,4 dès 15 (`courant.turbo`).

## Interface (1080×1920)
File 108–348 → titre 372–500 → badges → slime 545–1455 → compteur 1410 → cadre Mochi/webcam et panneau 1506–1870 → mention.
Règle : **rien ne passe par-dessus le slime** (annonces à la place du titre : `#scene.annonce`). Panneau : règle / matières / détectives / vote,
+ compte à rebours de la fusion et jauge.

## Variété, rétention (21/12)
- Matière : `matiereDemandee(texte)` lit le mot dans le chat (`voeux`), sinon à tour de rôle. Jamais liée aux cadeaux, jamais au hasard annoncé.
- `doigt` : chaque commentaire enfonce le slime (≤ 6/s) ; les likes aussi (`jauge.taps`).
- Grande fusion : tous les `grande_fusion` tours (15), les 4, 9 ou 16 derniers passés en mosaïque (`pourquoi: 'fusion'`, `gens`, `cases` 2, 3 ou 4).
- Régie : `consignes()` = prompteur « à dire maintenant » ; `masquer(id)` cache photo et pseudo, retenu dans `donnees/photos_cachees.json`.

## Anti-restriction (défauts depuis le 19/12)
`taille_abonnement=64` : `follow()` ne met plus en file, simple merci. `afficher_cadeaux=non` : pas de cases 🪙 ni de
taille dans les mercis (« Merci X ! 💛 »), icône ✨ ; les cadeaux agrandissent toujours. `rediffusion=non`.
`webcam=oui` : `#webcam` 360×380 en bas à gauche, bandeau à droite (`#scene.webcam`). Régie : carte 🛡.
`mascotte=oui` : `public/js/mascotte.js`, chien procédural (Three.js, pas de Blender ici) dans sa propre scène,
rendu par `Scene.image()` après la scène principale en viewport/scissor (`scene.cadreMochi`) = intérieur du cadre.
Réactions dans main.js (`M(...)`) : joie / surprise / coucou (+N file) / dormir (attente) / regarder (tour).
`window.__mochi.fige('joie'|'surprise'|'dodo'|null)` pour les captures. Étiquette « MOCHI », jamais « WEBCAM »
(tromperie sur la présence du créateur).
`ecrireReglage` : regex sans `\s` (mangeait les CRLF de Windows et collait deux lignes).

## Règles
- Démo refusée pendant un vrai live (pas de faux spectateurs). L'écran ne demande jamais de cadeau.
- Le palier abonnement (96×96) est une récompense contre un abonnement : risque de restriction, à signaler.
- Tests : `npm test`. Vidéo : `node scripts/video_demo.js 30` puis `tools/finish.sh` et `tools/qc_check.py`.

## Atelier (style)
- Fonds : ne pas bouger la caméra Three (le fond est rendu depuis ce point de vue) ; tout mouvement = transform CSS de
  `#c3d` (toujours > 1 pour ne jamais montrer un bord). Mochi compense ce zoom dans son viewport.
- Direction de la lumière identique dans Blender (`lumieres`) et dans `LUMIERE` : les garder d'accord.
- Rétention (server.js) : `devine(texte, nom)` (3 premiers avant le message `revele` de la page → notif `prio`),
  `passages` (→ `tour.passage`, badge « 2e PASSAGE »), « X entre dans l'atelier · n°N » (≤ 1 / 2 s, file < 40),
  `bienvenue()` sur `WebcastEvent.MEMBER` (≤ 1 / 6 s, file < 12, jamais en démo). La démo fait deviner 14 % du temps.

## Engagement (20/12, 2e passe)
- Jauge de taps : `like(user, n)` sur `WebcastEvent.LIKE` (`likeCount`) ; seuil `jauge_likes` (auto = 15 × spectateurs
  de `ROOM_USER`, borné 150–3000). Pleine → message `feu`, `feuEnAttente` ; le prochain tour réel passe à
  `taille_mega_slime` (128) avec `tour.feu`. Messages `jauge` (≤ 3/s, champ `taps` → bonbons qui montent `#bulles`).
  Récompense collective (personne n'achète une place) : à garder ainsi.
- Vote du décor : `lancerVote()` au début de chaque tour n° multiple de `vote_decor` (6) ; chat « 1 », « 2 », « 3 »
  (un vote par personne) pendant 20 s (`voteMs`), 3 ateliers parmi 5 (`choix`) ; `themeVote` impose l'atelier du tour suivant. Messages `vote`, `vote_fin`.
- `detectives` → message `top` (3 premiers) ; notif « 👑 prend la tête » quand le n°1 change (≥ 2 bonnes réponses).
- « place ? / ma place / mon tour / ? » → notif `prio` avec n° et `attenteTxt(pos)` (durée moyenne des tours, lissée) ;
  ≤ 1 / 20 s par personne. « entre dans l'atelier · n°N · ~X min ».
- `WebcastEvent.SHARE` → `partage()` : simple merci (≤ 1 / 5 s), jamais de récompense.
- Panneau : pages `#ard-menu` / `#ard-top` (tournent 9 s / 6 s) / `#ard-vote` (prioritaire) + `#jauge` en bas.
- Vidéo de démo (`scripts/video_demo.js`) : 1) partition enregistrée en temps réel sans dessiner (messages notés par numéro d'image, hasard
  fixe, son rendu) ; 2) `DEMO_NAV` navigateurs la rejouent et dessinent chacun leur tranche ; l'état final est comparé. `DEMO_APERCU=60` =
  une image par seconde (≈ 1 min) pour contrôler avant le rendu complet. `SP_FORCE` / `SP_VOTE_MS` : fusion, vote et jauge rapprochés.

## Cadence (20/12)
`images_par_seconde=auto` → 60 i/s, repli à 30 si < 48 i/s pendant 10 s, puis la qualité baisse. `?ips=` gagne.
Le GPU du PC de l'utilisateur n'est pas mesurable ici (swiftshader). Vidéo de démo à 60 i/s : `node scripts/video_demo.js 30` (60 i/s par défaut).
