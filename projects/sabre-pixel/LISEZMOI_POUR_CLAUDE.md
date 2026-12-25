# Sabre Pixel — notes pour Claude

Live TikTok « le sabre découpe ta photo » : la photo de profil devient un bloc qu'un katana 3D coupe en 1 → 2 → 4 → … → N×N cubes ; la
photo apparaît, les cubes se changent en pierre précieuse, puis une finale. Créé le 21/12/2026 à partir de Slime Pixel v2 (même serveur,
même interface de base), remplace Kunai Pixel (gardé dans `projects/kunai-pixel`). Port **8766**, celui du kunai (la source LIVE Studio
de l'utilisateur ne change pas). Tout est original (décors Blender, sabre procédural, sons synthétisés, textes).

## Fichiers
| Fichier | Rôle |
|---|---|
| `server.js` | HTTP + WebSocket, file, TikTok (`tiktok-live-connector`), démo, proxy `/img` des photos (hôtes TikTok seulement), clé `cle_page.txt` pour le lien Cloudflare |
| `lib/file.js` | UMD `SabreFile` : `FilePixel` (tri taille desc puis arrivée), `tailleCadeau`, `grilles(N)` (grilles emboîtées 1→N) |
| `blender/construire_decors.py` | Blender (bpy 5.3.1) : 5 décors en Cycles → `public/assets/fonds/decor_{0..4}.jpg` (dojo, sakura, néon, braise, glace ; ordre = `THEMES` de scene.js et `NOMS_THEMES` de server.js). `--apercu`, `--seul 0..4`. Image élargie de `MARGE` 1,25 (1350×2400) + `relief_{i}.bin` (profondeur 181×321, uint16 / 1000) ; `--relief` = relief seul. ≈ 5 min par décor sur CPU |
| `public/js/bloc.js` | le bloc : un seul maillage instancié de N×N colonnes, tout le mouvement est dans le vertex shader (`former()`), même code pour les ombres |
| `public/js/sabre.js` | katana procédural (4 exemplaires, fourreau, traînées), `ACIERS` = 7 sabres |
| `public/js/scene.js` | caméra vivante (`viser`, `majCamera`), studio de reflets, partition d'un tour, éclats, 5 finales, ralentis (`exploser`), `PIERRES` |
| `public/js/post.js` | HDR → lueur (seuil 1) → onde de choc, flou, aberration, vignette, tone mapping ; `trancher()` = bascule entre deux tours |
| `public/js/decor.js` | image du décor plaquée sur la grille de relief (vraie parallaxe), eau, lave, lampes qui rayonnent |
| `public/js/ambiance.js` | pétales, flocons, braises, néons, poussière d'or (GPU) ; `bouffee()` = brumes et souffle du sabre |
| `public/js/formes.js` | gabarits de la finale métamorphose (initiale, cœur, Mochi, étoile, couronne, diamant) → texture N×N |
| `public/js/main.js` | messages WS, interface, sons ; mode vidéo `__pas(dt)` / `__rendreSon(s)` |
| `public/js/sons.js` | bruitages Web Audio accordés sur la musique (ré, mi bémol, sol, la, si bémol) ; `JournalSons` / `rendreJournal` pour la vidéo |
| `public/js/mascotte.js` | Mochi, avec bandeau |
| `public/js/portrait.js` | photo via `/img`, sinon portrait dessiné depuis le pseudo |
| `public/regie.html` | page de régie locale |
| `scripts/composer_musique.py` | boucle originale 128 BPM → `public/assets/audio/musique.*` |
| `scripts/video_demo.js` | vidéo de démo 1080×1920 (serveur `--demo`, page en mode vidéo) |

## Le bloc (bloc.js)
- Chaque colonne connaît sa pièce avant (`uDe`) et après (`uVers`) la coupe ; la lame avance (`uA`/`uB`, une passe par axe) et le côté s'ouvre
  derrière elle : biseau, écart, bascule à ressort de la pièce entière. Côté pas encore coupé : pas de mur (sinon pointillés d'ombre).
- Couleur : moyenne exacte de la photo par pièce (`texelFetch`), ravivée pour les gros morceaux (une moyenne est grise). `uHD` = photo nette.
- Finales : `uMode` 0 iaï (6 droites `uLigne[]`), 1 tempête, 2 tranches, 3 impact, 4 métamorphose (`uForme` 0→1, `uTourne`, `tForme`) ; `uEclat` = temps depuis le départ. `uOr/uOr2` = pierre.
- **La finale part toujours du bloc changé en pierre**, jamais du visage , et aucune lame ne passe au-dessus dès 32×32 (vague de lumière) ;
  ni entaille ni étincelle sur la photo révélée : à garder (une lame qui tranche un visage = risque TikTok).

## Déroulé d'un tour (scene.js `tour()`), en temps de musique (B = 60/128 s ÷ vitesse)
0–1 chute · 1 le bloc touche le billot · dégaine · coupes (1 temps au début, puis ½, puis ¼) · révélation · tenue de la photo · les cubes se
retournent · finale (`iai`, `forme`, `tranches`, `impact`, `tempete` ; la fusion finit en cœur), explosion au ralenti. ≈ 8 s en 64×64. `retard` = `sons.avantTemps()` cale le départ sur la musique du jeu.
Rappels : `surPose, surDegaine, surCoupe(s,n,axe,lignes), surTic, surCompte(n,total), surFinPasse, surRevele, surOr, surCharge(finale),
surTrait(i), surClic, surTranche(i,n), surExplosion(finale)`. `remplacer()` change la photo en plein tour (photo cachée).

## Le sabre qui évolue (server.js `ACIERS`, `acierSuivi()`, `sabre()`)
Seuils en nombre de découpes réelles du live : 8, 20, 40, 70, 110, 160. Collectif, ne redescend jamais, sans lien avec les cadeaux. Messages :
`acier {i, nom}` (annonce), `tour.acier`, `fusion_dans.sabre {nom, prochain, dans}`. `SP_FORCE` avec `pasAcier: 0.25` rapproche les seuils (démo).

## Messages
Serveur → page : `etat`, `file`, `tour {id,name,avatar,taille,theme,matiere,finale,n,pourquoi,gens?,cases?}`, `doigt`, `acier {i,nom}`, `fusion_dans {n,sabre}`, `masquer {id}`, `attente`, `notif`, `pause`, `musique {actif,volume,pistes}`,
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
(`?ips=60`). Filet `setInterval` si la page est cachée. **Profils (25/12, `public/js/profils.js`)** : 0 haute, 1 moyenne, 2 basse, 3 éco ;
`scene.qualite(n)`. Mesuré : le bloc = 55 à 80 % d'une image, les anciens niveaux ne l'allégeaient pas, et l'auto ignorait les images de
plus de 500 ms (elle ne se déclenchait donc jamais sur un PC très lent). Depuis : bruits et facettes précalculés (`tBruit`, `tFac`),
`bloc.mailler(n)` = n×n colonnes pendant la découpe en n×n, échelle de rendu `e`, 3 matières, `maxCubes`, ombre peinte sans carte d'ombre, Mochi
dans sa propre image. `scene.mesurer()` chronomètre au chargement → `depart(ms)` → `ECHELLE` ; ensuite 2 fenêtres de 2 s sous 85 % → un
échelon de moins, jamais de remontée. Source LIVE Studio à 30 i/s : reconnue (`plafond`), la qualité ne baisse pas. La page envoie `perf {ips,
cible, profil, gpu, ms, logiciel}` toutes les 2 s (régie 🖥). `?qualite=eco` et `?ips=` gagnent. Vidéo : `DEMO_PROFIL=1`.

## Repasser / rediffusion
`FilePixel({ libreSous })` : délai `rejouerMs` ignoré si moins de `libreSous` en file. Rediffusion (serveur) : file vide
`rediffMs` (8 s) → tour `pourquoi: 'rediff'` d'un des 30 derniers passés (jamais en démo, 40 d'affilée au plus).

## Rythme
`turbo` ×1,2 dès 6 en file, ×1,4 dès 15 (`courant.turbo`).

## Interface (1080×1920)
File 108–348 → titre 372–500 → badges → bloc 545–1400 → compteur 1404 → cadre Mochi/webcam et panneau 1506–1870 → mention.
Règle : **rien ne passe par-dessus le bloc** (annonces à la place du titre : `#scene.annonce`). Panneau : règle / matières / détectives / vote,
+ comptes à rebours qui alternent (fusion / sabre) et jauge.

## Variété, rétention (21/12)
- Matière : `matiereDemandee(texte)` lit le mot dans le chat (`voeux`), sinon à tour de rôle. Jamais liée aux cadeaux, jamais au hasard annoncé.
- `doigt` : chaque commentaire entaille le bloc de lumière (`tapoter`) (≤ 6/s) ; les likes aussi (`jauge.taps`).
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

## Fidélité et objectif (v2, 22/12)
- `ceinture(id, compter)` : nombre de passages retenu d'un live à l'autre dans `donnees/ceintures.json` (empreinte sha256 tronquée, nombre, date ;
  120 jours, 20 000 au plus ; rien en démo). `CEINTURES` : 1, 2, 4, 7, 12, 20, 35. Uniquement les passages : jamais abonnement, partage ou cadeau.
- `objectif_abonnes` (10000) : vrai total (`roomInfo.data.owner.follow_info.follower_count`, puis `followCount` / +1 par FOLLOW). Simple compteur
  dans la ligne qui alterne ; caché si le total est inconnu. Champs non vérifiés sur un vrai live. `bilan()` → régie 🎯.
- `moment(texte)` : fusion, méga bloc, métamorphose, sabre qui évolue → régie 🎬 et `donnees/moments_forts.txt` (temps depuis la connexion au live).
- `#file-regle` : la règle du jeu, visible en permanence. Vidéo de démo : `DEMO_ABONNES=0`, jamais un faux total d'abonnés dans une vidéo publiable.

## Règles
- Démo refusée pendant un vrai live (pas de faux spectateurs). L'écran ne demande jamais de cadeau.
- Le palier abonnement (96×96) est une récompense contre un abonnement : risque de restriction, à signaler.
- Tests : `npm test`. Vidéo : `node scripts/video_demo.js 30` puis `tools/finish.sh` et `tools/qc_check.py`.

## Style
- Caméra : départ = point de vue Blender ; elle peut tourner (az ≈ ±0,25 rad), s'approcher (d ≥ 0,86) et rouler (≈ ±0,1). Au-delà, le bord du
  décor apparaît. Face à la photo révélée : `viser({ d: 1 })`, et `air.cache = 1` (aucune particule devant un visage).
- Rien ne brille s'il ne dépasse pas 1 dans le shader. Niveaux de lueur et lissage par profil : `profils.js`.
- Éclairs : `#flash` ≤ 0,22 et jamais en rafale (photosensibilité).
- Direction de la lumière identique dans Blender (`lumieres`) et dans scene.js : les garder d'accord.
- Rétention (server.js) : `devine(texte, nom)` (3 premiers avant le message `revele` de la page → notif `prio`),
  `passages` (→ `tour.passage`, badge « 2e PASSAGE »), « X entre au dojo · n°N » (≤ 1 / 2 s, file < 40),
  `bienvenue()` sur `WebcastEvent.MEMBER` (≤ 1 / 6 s, file < 12, jamais en démo). La démo fait deviner 14 % du temps.

## Engagement (20/12, 2e passe)
- Jauge de taps : `like(user, n)` sur `WebcastEvent.LIKE` (`likeCount`) ; seuil `jauge_likes` (auto = 15 × spectateurs
  de `ROOM_USER`, borné 150–3000). Pleine → message `feu`, `feuEnAttente` ; le prochain tour réel passe à
  `taille_mega_bloc` (128) avec `tour.feu`. Messages `jauge` (≤ 3/s, champ `taps` → cœurs qui montent `#bulles`).
  Récompense collective (personne n'achète une place) : à garder ainsi.
- Vote du décor : `lancerVote()` au début de chaque tour n° multiple de `vote_decor` (6) ; chat « 1 », « 2 », « 3 »
  (un vote par personne) pendant 20 s (`voteMs`), 3 décors parmi 5 (`choix`) ; `themeVote` impose le décor du tour suivant. Messages `vote`, `vote_fin`.
- `detectives` → message `top` (3 premiers) ; notif « 👑 prend la tête » quand le n°1 change (≥ 2 bonnes réponses).
- « place ? / ma place / mon tour / ? » → notif `prio` avec n° et `attenteTxt(pos)` (durée moyenne des tours, lissée) ;
  ≤ 1 / 20 s par personne. « entre au dojo · n°N · ~X min ».
- `WebcastEvent.SHARE` → `partage()` : simple merci (≤ 1 / 5 s), jamais de récompense.
- Panneau : pages `#ard-menu` / `#ard-top` (tournent 9 s / 6 s) / `#ard-vote` (prioritaire) + `#jauge` en bas.
- Vidéo de démo (`scripts/video_demo.js`) : 1) partition enregistrée en temps réel sans dessiner (messages notés par numéro d'image, hasard
  fixe, son rendu) ; 2) `DEMO_NAV` navigateurs la rejouent et dessinent chacun leur tranche ; l'état final est comparé. `DEMO_APERCU=60` =
  une image par seconde (≈ 1 min) pour contrôler avant le rendu complet. `SP_FORCE` / `SP_VOTE_MS` : fusion, vote et jauge rapprochés.

## Cadence (20/12)
`images_par_seconde=auto` → 60 i/s ; trop lent : voir « Cadence et qualité » (`ECHELLE`). `?ips=` gagne.
Le GPU du PC de l'utilisateur n'est pas mesurable ici (swiftshader). Vidéo de démo à 60 i/s : `node scripts/video_demo.js 30` (60 i/s par défaut).
