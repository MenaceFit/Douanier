# PROMPT — « Le Poste-Frontière du Père Noël » (live TikTok, de A à Z)

> **À coller dans une nouvelle session Claude Code ouverte sur ce dépôt :**
> « Lis `projects/pere-noel-douane/PROMPT.md` en entier, puis exécute-le de A à Z sans t'arrêter, en suivant
> l'ordre de la section 12. Ne me pose de question que si tu es vraiment bloqué. »
> Si possible, joins aussi la vidéo de référence (l'enregistrement d'écran du live « douane » du 13/12). Elle n'est
> pas dans le dépôt : les images de tiers ne sont pas versionnées. Tout ce qu'il faut savoir est quand même écrit ici.

---

## 0. Ta mission en une phrase

Construire un **live TikTok interactif de qualité pro**. Chaque commentaire est une demande pour entrer au **village
du Père Noël**. Le Père Noël, douanier de mauvaise foi, lit la raison, invente au visiteur un « poste au village »
absurde, rend un verdict en une réplique drôle et abat un gros tampon **ADMIS** ou **REFOULÉ**. Puis la barrière en
sucre d'orge se lève (ou pas) dans un **village d'hiver 3D low-poly**. Le tout tourne en boucle, environ un visiteur
toutes les 7 secondes.

Côté mécanique, interfaces, mise en page, rythme et animations, le résultat doit être **le même** que celui du live de
référence « douane ». Mais tout doit être **original** : textes, personnages, modèles 3D et sons.

**C'est fini quand :**
- `npm test` est vert ;
- une vidéo de démo de 45 à 60 s passe `tools/qc_check.py` ;
- le zip s'installe à blanc ;
- la doc est écrite ;
- le tout est commité et poussé.

---

## 1. Règles non négociables (à relire avant chaque étape)

1. **Lis d'abord** :
   - `CLAUDE.md` à la racine ;
   - `projects/pere-noel/LISEZMOI_POUR_CLAUDE.md` et `projects/pere-noel/DEPANNAGE.md` ;
   - `references/analyses/ref17/analyse.md` et `references/analyses/ref18/` (mesures) ;
   - les skills `.claude/skills/tiktok-live`, `blender-3d`, `motion-design`, `sound-design` et `quality-control`.
2. **Originalité** :
   - Ne rien reprendre du live de référence : ni son nom (« La Douane de la Ville »), ni ses textes, ni ses
     personnages, ni son rendu Roblox.
   - Ni le nom ni l'image de « Joël » (la trend).
   - Pas de logo ni de marque.
   - Tous les modèles 3D, icônes, textures et sons sont créés par toi (Blender, code, synthèse).
   - Les textes de l'interface sont ceux de la section 3.
3. **Sécurité TikTok** :
   - **Un cadeau ne change JAMAIS le verdict.** Les cadeaux ne font que : place dans la file, rôle cosmétique,
     effets visuels.
   - L'écran ne demande jamais de cadeau : aucun « envoie », « offre » ni « soutiens ».
   - Pas d'insulte, rien sur le physique, l'origine, la religion ou la politique.
   - Sujet grave (suicide, violence, harcèlement) : pas de blague. Le Père Noël répond avec douceur, le verdict est
     ADMIS, et le bandeau affiche « Besoin de parler ? 3114 (24h/24) ».
4. **Secrets** :
   - Ne jamais demander, afficher ni commiter une clé.
   - Clé Claude : `ant auth login`, ou `ANTHROPIC_API_KEY`, ou le fichier local `cle_claude.txt` (ignoré par git).
     On reprend `lireCle` de `projects/pere-noel/lib/claude.js`.
5. **Honnêteté** :
   - Ne jamais prétendre avoir vu ou entendu ce qui n'a pas été fait. L'audio se mesure ; tu ne l'écoutes pas.
   - Un rendu n'est « OK » qu'après avoir relu les images.
6. **ElevenLabs** : il reste environ 440 crédits. N'en dépense **aucun** ; la voix est locale (Piper).
7. **Git** :
   - Commits en français, terminés par les lignes d'attribution que donne la session.
   - Pousser uniquement sur la branche de développement indiquée par la session. Pas de PR sans demande.
8. **Ne casse rien d'existant.** `projects/pere-noel/` et `projects/peintre-gentleman/` restent intacts : tu **copies
   puis adaptes** dans `projects/pere-noel-douane/`.

---

## 2. Ce que fait la référence (analyse du 13/12, mesurée image par image)

Il s'agit d'un enregistrement d'écran TikTok : 1080×2316, 60 i/s, 34,7 s, plan unique. On y voit 5 candidats en
34 s, donc **environ 7 s par candidat** (n° 00700 à 00704). Le compteur d'habitants passe de 417 à 421 ; celui des
refusés reste à 283. Sur la journée, cela donne **40 % de refus** (283 / 701).

L'image d'écran correspond au canevas du live, 1080×1920, agrandi ×1,206 et rogné d'environ 111 px de chaque côté.
Toutes les coordonnées de la section 4 sont déjà converties dans le canevas **1080×1920**.

**Grammaire du format** (voir aussi ref17) :
- Le commentaire libre est la seule porte d'entrée. Une réponse personnalisée arrive en moins de 8 s, avec un résultat
  visible et binaire.
- L'IA s'accroche à **un mot** du commentaire et tranche de mauvaise foi. Exemple de ton : « Voir ? Bon… ça passe pour
  cette fois. Entre ! ».
- Elle invente un **métier** absurde lié à la raison.
- Des compteurs collectifs racontent « eux contre nous ».
- Une file est visible ; des cadeaux à effets immédiats et des statuts (« devenir le douanier », « meilleur
  douanier », « top donateurs ») s'y ajoutent.
- Une barre d'objectif de likes.
- Des mots-clés mèmes déclenchent des animations.

**Son mesuré** (non écouté) :
- Profil d'énergie compatible avec **une voix de synthèse qui lit d'abord la raison (~1 s), puis la réplique (~2 s)**.
- Transitoire large bande au moment du tampon (onsets 15,12 et 15,19 s).
- Grappe de transitoires au passage barrière + voiture + confettis (17,2 à 17,7 s).
- **Quasi-silence entre deux candidats** (18,76 à 19,23 s) : pas de musique continue forte. L'ambiance tient aux
  SFX et à la voix.

---

## 3. Correspondance référence → notre version (textes originaux imposés)

| Référence (à ne pas copier) | Notre version Noël |
|---|---|
| Bandeau « EN DIRECT · LA DOUANE DE LA VILLE » | `🎄 EN DIRECT · LE POSTE-FRONTIÈRE DU PÔLE NORD 🎄` |
| Carte « LAISSEZ-PASSER » | `PASSEPORT DE NOËL` |
| « CANDIDAT N° 00702 » | `VISITEUR N° 00702` (5 chiffres, persistant, +1 par visiteur) |
| « RAISON DE LA VISITE » | `POURQUOI TU VIENS` |
| « MÉTIER DEMANDÉ » | `POSTE AU VILLAGE` |
| Tampon ACCEPTÉ / REFUSÉ | Tampon **ADMIS** (vert) / **REFOULÉ** (rouge) |
| Garde en casquette | **Le Père Noël** dans sa guérite |
| Barrière rouge et blanche | Barrière **sucre d'orge** (rayures rouges et blanches en spirale) |
| Voitures de couleur | Petits véhicules d'hiver : voiturette avec neige sur le toit, traîneau, motoneige |
| « HABITANTS » / « REFUSÉS » | `VILLAGEOIS` (pilule verte) / `REFOULÉS` (pilule rouge) |
| « ÉCRIS TA RAISON DANS LE CHAT 👇 » | `ÉCRIS POURQUOI TU VEUX ENTRER 👇` |
| « OBJECTIF LIKES » | `OBJECTIF LIKES` (générique, on garde) |
| « +35 EN ATTENTE » | `+35 DANS LA FILE` |
| Rôle « DOUANIER » | `LUTIN EN CHEF` |
| « MEILLEUR DOUANIER » | `MEILLEUR LUTIN` |
| « TOP DONATEURS » | `LES PLUS GÉNÉREUX` |
| « pseudo s'abonne à la ville ! ❤ » | `pseudo rejoint le village ! ❤` |
| Cadeaux : devenir le douanier / avance 1 file / coupe file / avance 5 file / tsunami | `DEVENIR LUTIN EN CHEF` / `+1 PLACE` / `PASSE EN TÊTE` / `+5 PLACES` / `AVALANCHE` |
| Chute verte « Entre ! » | Admis : `Entre !` `Bienvenue !` `Passe !` `File au chaud !` |
| Chute rouge « Refusé ! » | Refoulé : `Dehors !` `Demi-tour !` `Au charbon !` `Raté !` |

---

## 4. Mise en page exacte (canevas 1080×1920, coordonnées en px)

L'interface est en **HTML/CSS** (scène 1080×1920 mise à l'échelle de la fenêtre). Elle est posée **par-dessus** un
canevas **WebGL (Three.js)** qui montre le village. Le haut (y < 230) et la droite (x > 960) sont en partie cachés
par l'interface de TikTok : ne rien y mettre d'essentiel.

```
y 0   ┌──────────────────────────────── ciel + neige qui tombe ───────────────────────────────┐
y 226 │        [ 🎄 EN DIRECT · LE POSTE-FRONTIÈRE DU PÔLE NORD 🎄 ]   ruban rouge           │
y 317 │   ┌─ PASSEPORT DE NOËL ─────────────── VISITEUR N° 00702 ┐ (en-tête violet)          │
      │   │ [avatar]  @pseudo                    ┌──────────────────────┐                     │
      │   │ 150×150   POURQUOI TU VIENS          │ panneau cadeaux      │  (gris translucide, │
      │   │           « raison citée »           │ 5 lignes icône+texte │   PAR-DESSUS        │
      │   │ POSTE AU VILLAGE      [TAMPON -15°]  │                      │   la carte)         │
y 638 │   └ Poste inventé (violet) ──────────────│                      │                     │
y 682 │    ( ❤ OBJECTIF LIKES : 133 002 / 145 000 )                     │                     │
y 736 │ ┌★ MEILLEUR LUTIN ★┐   (@file 6)       ( +35 DANS LA FILE )  ──┘ y 771              │
      │ │ icône   (avatar) │   (@file 5)       ┌ 👑 LUTIN EN CHEF ┐                          │
      │ │    @nom          │   (@file …)       │ (av) @nom        │ y 771–848                │
y 911 │ └──────────────────┘   (@file 1 = suivant)                                          │
      │   sapins, chalets, route qui s'enfonce vers le haut à gauche ;  guérite à droite       │
y1006 │              [ @pseudo du visiteur ] ← pilule crème au-dessus du véhicule             │
y1125 │  Grand sous-titre blanc contour noir : « réplique… » + chute verte ou rouge           │
y1241 │              ( (av) pseudo rejoint le village ! ❤ )                                   │
y1347 │   ( ✅ 418 VILLAGEOIS )          ( ⛔ 283 REFOULÉS )                                  │
y1420 │   [  ÉCRIS POURQUOI TU VEUX ENTRER 👇  ]  bouton jaune                                │
y1500 │                                     ┌ 🏆 LES PLUS GÉNÉREUX ┐ 3 lignes, y 1500–1675  │
y1920 └──────────── pavés enneigés au premier plan (zone des commentaires TikTok) ───────────┘
```

| Élément | Boîte (x, y, l, h) | Style |
|---|---|---|
| Ruban titre | centré, y 226–282, l ≈ 780 | ruban rouge `#d62d30` avec pointes en queue d'aronde, ombre, texte blanc Lilita One 30 px majuscules, contour sombre 3 px, 2 petits sapins |
| Carte passeport | 137, 317, 812, 321 ; rayon 22 | corps blanc `#ffffff`, bord `#2a2150` 3 px, ombre portée 0 8 24 rgba(0,0,0,.35) |
| En-tête de carte | 137, 317, 812, 62 | violet `#4d2dc6` → `#5b3be0` ; titre jaune `#f5c518` Lilita 40 px à x 167 ; « VISITEUR N° » blanc 26 px aligné à droite à x 918 |
| Avatar | 167, 405, 150, 150 ; rayon 18 | photo de profil TikTok, bord `#1b1b2a` 4 px ; secours : initiales sur fond coloré |
| @pseudo | x 368, base y 450 | Nunito Black 50 px `#111`, ellipse si trop long |
| « POURQUOI TU VIENS » | x 368, y 492 | 18 px, majuscules, espacement 1 px, orange `#e8a33d` |
| Raison citée | x 368, y 530 | « … » Nunito Black 30 px `#1a1a1a`, 1 ligne, ellipse |
| « POSTE AU VILLAGE » | x 167, y 572 | 18 px majuscules gris `#8b8fa3` |
| Poste inventé | x 167, y 605 | Nunito Black 34 px violet `#5b3fd6` |
| Tampon | centré vers (700, 520) ; ~420×130 ; rotation −15° | voir section 5 |
| Panneau cadeaux | 659, 386, 287, 385 ; rayon 16 | `rgba(150,152,165,.55)` + flou d'arrière-plan 6 px, **par-dessus la carte** ; 5 lignes de 77 px : icône 56 px à x 675 + petit compteur blanc 16 px sous l'icône ; libellé blanc Nunito Black 24 px sur 2 lignes à x 760 |
| Objectif likes | 176, 664, 448, 36 ; pilule | dégradé rose `#ff5fa2` → `#ff3d7f`, texte blanc 22 px « ❤ OBJECTIF LIKES : 133 002 / 145 000 » (espace fine insécable pour les milliers), remplissage de progression plus clair à l'intérieur |
| « +N DANS LA FILE » | 638, 712, 238, 34 | pilule `rgba(25,25,40,.78)`, texte jaune pâle `#ffe9a8` 20 px |
| Carte Lutin en chef | 624, 771, 252, 77 ; rayon 14 | `rgba(45,40,140,.88)`, bord `#8fb3ff` 2 px, avatar rond 56 px, « 👑 LUTIN EN CHEF » or `#ffd34d` 15 px, @nom blanc 22 px |
| Panneau Meilleur lutin | 109, 736, 284, 175 ; rayon 12 | bleu `#2340a0` → `#1a2f7a`, **cadre d'ampoules dorées** (≈ 14 en haut et en bas, 6 sur les côtés) qui clignotent en chenillard (0,9 s par tour) ; titre « ★ MEILLEUR LUTIN ★ » jaune 18 px ; à gauche une icône de lutin cubique (rendu Blender) ; à droite un avatar rond 90 px bordé de blanc ; @nom blanc 20 px en bas |
| File (pilules) | colonne centrée x ≈ 456, centres y 733 → 911, pas 36 px, 6 visibles | pilule blanche, bord noir 2,5 px, h 30, texte noir Nunito Black 18 px « @nom », léger zigzag horizontal ±10 px ; la pilule du haut est à 50 % d'opacité ; **le bas = le prochain** |
| Pilule du visiteur | centre (449, 1006), h 46 | crème `#fff4c2`, bord noir 3 px, @pseudo noir 30 px ; elle **suit le véhicule** (position 3D projetée + décalage vers le haut) |
| Sous-titre | centré x 540, y 1125, l max 860 | Lilita One 44 px blanc, contour noir 9 px (`paint-order: stroke fill`), 2 lignes au plus, interligne 1,1 ; chute en vert `#39d353` ou rouge `#ff4040` |
| Notification abonné | centre (540, 1241), l ≈ 364, h 40 | pilule blanche, bord rose `#ff6fa3` 3 px, avatar 32 px, texte `#222` 20 px ; reste 3 s ; file d'attente des notifications |
| Pilule VILLAGEOIS | 169, 1347, 343, 63 | dégradé vert `#3ccf5e` → `#25a344`, bord `#1d7a33` 3 px, icône bonhomme de neige 40 px, « 418 VILLAGEOIS » blanc 30 px contour sombre |
| Pilule REFOULÉS | 596, 1347, 315, 63 | dégradé rouge `#f05252` → `#cf2e2e`, bord `#8f1d1d`, icône charbon 40 px, « 283 REFOULÉS » |
| Bouton d'appel | 197, 1420, 686, 66 | jaune `#f6c945` → `#e9b52c`, bord `#6b4a00` 3 px, texte `#2b1b00` Lilita 32 px ; respire (1 → 1,03, toutes les 2 s) |
| Les plus généreux | 599, 1500, 375, 175 ; rayon 18 | `rgba(18,22,45,.85)`, titre « 🏆 LES PLUS GÉNÉREUX » or 20 px ; 3 lignes de 44 px : rond de rang 30 px (or `#f5c542`, argent `#c7ccd6`, bronze `#cd7f32`), avatar 34 px, nom blanc 20 px, total en or 20 px aligné à droite |

**Typos** : reprendre `projects/pere-noel/public/fonts/` (Lilita One et Nunito, avec `LICENCES.txt`). Titres et
sous-titres en Lilita One ; tout le reste en Nunito Black ou ExtraBold. Aucun chargement depuis Internet pendant le
live.

**Exposer la mise en page** : `window.__layout()` renvoie les boîtes réelles de chaque élément, pour le test de
position (tolérance ±8 px).

---

## 5. Le cycle d'un visiteur (minutage relevé à 3 i/s sur la référence)

`t = 0` correspond à l'apparition de la carte. Le cycle complet dure environ **7 s** (au minimum 5,5 s, au maximum
9 s selon la durée des voix).

| t (s) | Ce qui se passe | Animation / easing | Son |
|---|---|---|---|
| −1,2 → −0,2 | Le véhicule suivant descend la route depuis le lointain et s'arrête devant la barrière. La pilule du bas de la file s'envole vers lui et devient la pilule crème. | translation + léger tangage, `easeOutCubic` 1,0 s ; vol de pilule 400 ms `easeInOutCubic` | moteur qui approche, crissement de neige à l'arrêt |
| 0 | La carte arrive (avatar, @pseudo, raison, poste) | échelle 0,92 → 1 + y −30 → 0 + opacité 0 → 1, 280 ms, `cubic-bezier(.34,1.56,.64,1)` ; le numéro tourne | « pop » + papier |
| 0 → T1 | Sous-titre : « « raison » » entre guillemets. La voix 1 (le lutin secrétaire) lit la raison. | apparition mot par mot (40 ms par mot) | voix Piper `jessica` |
| T1 = max(2,2 s ; voix 1 + 0,4 s) | Le sous-titre devient la **réplique du Père Noël** + la chute colorée. Le Père Noël fait un geste (doigt levé, puis bras qui tombe). | fondu croisé 120 ms | voix Piper `pierre` |
| T1 + 0,35 | **TAMPON** : abattu sur la carte | échelle 2,4 → 1 et opacité 0 → 1 en 140 ms `easeInQuad`, rebond 0,94 → 1 en 90 ms ; secousse de la carte ±6 px (2 allers-retours, 160 ms) ; 6 à 10 éclaboussures d'encre | gros « TCHAC » grave |
| T2 = T1 + max(2,0 s ; voix 2 + 0,3 s) | **ADMIS** : la barrière se lève (pivot de 85°) | 450 ms `easeOutBack` | grincement + clochettes |
| T2 + 0,3 → T2 + 1,3 | Le véhicule fonce vers la caméra et sort par le bas de l'écran. Le visiteur lève le bras. Explosion de confettis multicolores et d'étoiles. VILLAGEOIS +1. | translation + échelle ×1,8, `easeInCubic` ; compteur qui roule + pulsation 1,15 (180 ms) | « vroum », confettis, arpège joyeux de grelots |
| T2 (variante **REFOULÉ**) | La barrière reste baissée. Le Père Noël croise les bras. Un morceau de charbon tombe dans le véhicule, qui fait **demi-tour** et repart dans le lointain avec un petit nuage gris. REFOULÉS +1. | demi-tour 600 ms + départ 700 ms `easeInCubic` | buzzer de grelots descendant (mineur), « clonk » du charbon |
| T2 + 1,4 | La carte, le tampon et le sous-titre sortent ; la barrière redescend | opacité → 0 + y −20, 220 ms `easeInCubic` ; barrière 400 ms `easeInQuad` | souffle |
| + 0,6 à 0,9 s | Le ciel est visible sans carte, puis le visiteur suivant arrive | — | (quasi-silence, comme la référence) |

**Le Père Noël n'est jamais immobile** :
- au repos : respiration (±1,5 %, 3 s), il fait signe d'avancer (bras qui balance, 1,2 s) et cligne des yeux ;
- quand il rend le verdict : tampon (il abat le bras en même temps) ;
- s'il admet : pouce levé, puis grand signe ;
- s'il refoule : il secoue la tête et croise les bras.

**File vide** :
- La carte fantôme « LE POSTE EST OUVERT » reste affichée et l'appel à l'action pulse plus fort.
- Toutes les 20 s, le Père Noël dit une des 10 phrases d'attente. Elles sont pré-générées au démarrage.

---

## 6. Le tampon et les autres pièces graphiques signature

- **Tampon** : il est rendu en SVG ou en canevas, pas en image figée.
  - Texte `ADMIS` ou `REFOULÉ` en capitales grasses **creuses** : contour de 10 px, intérieur transparent ou très
    légèrement teinté.
  - **Double cadre** rectangulaire à coins arrondis.
  - Couleur : vert `#3fa34d` ou rouge `#d62d30`, opacité 0,9.
  - **Masque grunge** pour l'effet d'encre manquante : un bruit généré une fois au démarrage, ou une texture rendue
    dans Blender.
  - Rotation −15° (±3° au hasard).
  - Il chevauche la moitié droite de la carte **et** le panneau cadeaux, comme sur la référence.
- **Ruban titre** : ruban rouge en relief avec ombre interne et pointes en queue d'aronde (SVG). Petits sapins de part
  et d'autre.
- **Confettis** : 80 particules (carrés, rubans, étoiles) aux couleurs `#ff4d6d #ffd166 #06d6a0 #4cc9f0 #b388ff`.
  Ajouter de la gravité et un frottement de l'air ; durée de vie 1,4 s. Elles partent de la position projetée du
  véhicule.
- **Neige** : 2 couches de parallaxe, 120 flocons au total, discrète, sans jamais gêner la lecture.
- **Effets de cadeaux** : quand un cadeau arrive, sa ligne du panneau flashe (échelle 1,08 et halo doré, 400 ms) et son
  compteur fait +1.
- **Bulle du rôle** : quand le Lutin en chef change, la carte fait un « pop » et lance des étincelles dorées. Le Père
  Noël annonce : « Nouveau lutin en chef : @x ! ».

---

## 7. Le village d'hiver 3D (Blender → GLB → Three.js)

**Style** :
- Low-poly **cubique et chaleureux**, ombrage plat ou toon.
- Arêtes légèrement biseautées (biseau 0,02 à 0,04).
- Une **seule palette** sous forme de petite texture atlas, ou de couleurs de sommets.
- Original, pas Roblox. Les personnages sont des « figurines en bois peint » : tête cubique aux angles arrondis,
  yeux ronds, nez boule.

**Outils** :
- Si la session dispose d'outils ou d'un MCP Blender, s'en servir pour modéliser et prévisualiser.
- Sinon, Blender sans interface : `pip install bpy==5.2.3`. C'est testé dans ce dépôt : voir
  `.claude/skills/blender-3d`, et `projects/peintre-gentleman` pour les rendus déjà faits.
- Le script source va dans `projects/pere-noel-douane/blender/construire_village.py`. Il est reproductible et ne
  télécharge aucun asset.

**Assets à produire** (un `.glb` chacun dans `public/assets/3d/`, objets nommés pour l'animation en JS) :
1. `guerite.glb` : cabane bleu nuit et blanc.
   - Toit enneigé, **guirlande d'ampoules colorées** sur le toit (des émissifs qu'on fait clignoter en JS).
   - Enseigne « POSTE DU PÔLE NORD ★ » (texte jaune sur bande bleue), en texture générée.
   - Comptoir, écran d'ordinateur rétro, gros levier rouge, sapin miniature.
2. `pere_noel.glb` : Père Noël cubique.
   - Bonnet rouge à pompon blanc, barbe en blocs blancs, manteau rouge à bord blanc, ceinture noire à boucle dorée,
     gants blancs, sourcils expressifs.
   - Hiérarchie : `tete`, `sourcils`, `bras_g`, `bras_d`, `avant_bras_d`, `buste`. Pivots aux épaules.
3. `barriere.glb` : poteau jaune et noir + **bras sucre d'orge** (spirale rouge et blanche), pivot nommé
   `pivot_barriere`.
4. `vehicule_voiturette.glb`, `vehicule_traineau.glb`, `vehicule_motoneige.glb` : 6 teintes en JS.
   - Le visiteur est une figurine debout ou assise dans le véhicule, avec `bras_visiteur`.
   - Variantes de bonnet et d'écharpe tirées d'un **hachage du pseudo** : le même spectateur garde toujours la même
     figurine.
5. `decor.glb` :
   - route pavée enneigée qui s'enfonce vers le haut à gauche ;
   - bas-côtés de neige, bornes jaunes et noires, pilier d'entrée à rayures rouges et jaunes à gauche ;
   - sapins décorés ; chalets enneigés aux fenêtres chaudes (émissives) ;
   - lampadaires ; bonhomme de neige ;
   - montagnes au loin ; pavés gris en gros plan au premier plan (bas de l'écran).
6. `ciel.jpg` : panorama de ciel d'hiver rendu dans Blender, dégradé `#cfe3ff` → `#e8e6f5`, quelques nuages doux.
   Une variante **aurore boréale** pour l'objectif de likes.
7. **Pièces 2D** rendues dans Blender (fond transparent, PNG) :
   - icône du Meilleur lutin ;
   - icônes bonhomme de neige et charbon des compteurs ;
   - 5 icônes de secours pour le panneau cadeaux (couronne de lutin, flocon +1, flèche dorée, flocon +5, avalanche) ;
   - texture grunge du tampon.

**Cadrage** (caméra fixe, perspective, FOV ≈ 45°, légère plongée). Il doit faire tomber ces repères à ±30 px dans le
canevas :
- horizon et chalets : y 820 à 950 ;
- point de fuite de la route : environ (400, 880) ;
- guérite : x 640 à 1080, y 960 à 1330 (le toit et la guirlande vers y 970, l'enseigne vers y 1250) ;
- tête du Père Noël vers (860, 1080), visible par la vitre ;
- pivot de la barrière vers (690, 1240) ; bras fermé jusqu'à x ≈ 300 ;
- arrêt du véhicule : centre (440, 1180) ;
- premier plan pavé : y 1350 à 1920.

Vérifier en rendant une capture et en superposant les boîtes de la section 4.

**Three.js** :
- Version **épinglée exactement** dans `package.json`, servie en local depuis `node_modules` par le serveur.
- `devicePixelRatio` plafonné à 1. Une lumière directionnelle chaude, avec ombre 1024 px sur la guérite et les
  véhicules seulement. Une lumière d'ambiance froide. Brouillard léger bleuté au loin.
- Objectif : **60 i/s** sur un PC moyen.
- Les animations (barrière, véhicule, bras, clignotement des ampoules) sont codées en JS, avec les mêmes easings que la
  section 5.
- **Secours sans WebGL** : si le contexte WebGL échoue, afficher `decor_fixe.png` (rendu Blender du même cadrage) avec
  véhicules et Père Noël en sprites 2D. Jamais d'écran noir.

---

## 8. Back-end (copier `projects/pere-noel`, puis adapter)

**Socle repris tel quel ou presque** :
- serveur Node CommonJS `http` + `ws` sur le port 8765 ;
- `tiktok-live-connector` ;
- `lib/filtre.js` (avec ses corrections : pique-nique, unique, technique…) ;
- `lib/claude.js` (SDK `@anthropic-ai/sdk`, `lireCle`, profil ant, repli serveur) ;
- `lib/voix.js` (Piper `fr_FR-upmc-medium`, CC-BY-SA 4.0, empreintes SHA-256 de `scripts/installer_voix.js`) ;
- `lib/musique.js`, `lien.js` (lien Cloudflare), le `.bat` en ASCII et CRLF, `.gitignore`, `DEPANNAGE.md`.

**Avant d'écrire un nom d'événement ou de méthode du connecteur, lis la version installée dans `node_modules`.** Ne
devine pas.

**Événements TikTok utilisés** :
- `chat` : le commentaire devient une **demande**.
  - Il est filtré par `filtre.js`. Un commentaire refusé est ignoré en silence.
  - Il doit faire au moins 2 lettres et au plus 120 caractères. Les emojis sont gardés pour l'affichage et retirés
    pour la voix.
  - **Une seule place par personne** dans la file. Un nouveau commentaire de quelqu'un qui attend déjà met à jour sa
    raison, sans lui faire perdre sa place.
  - La file contient 300 personnes au maximum ; les plus anciennes sortent en premier.
- `gift` :
  - Pour un cadeau en série, compter seulement à `repeatEnd`.
  - Les pièces = `diamondCount × repeatCount`.
  - Le cadeau est associé à un effet par `cadeaux.json` (par nom, sinon par tranche de pièces) :

    | Effet | Défaut | Ce que ça fait (jamais le verdict) |
    |---|---|---|
    | `plus_1` | 1 pièce | avance d'1 place |
    | `plus_5` | 5 à 29 pièces | avance de 5 places |
    | `en_tete` | 30 à 99 pièces | passe en 1re position |
    | `avalanche` | 100 à 999 pièces | effet visuel de 4 s : vague de neige depuis le haut, secousse de caméra, bandeau « ❄ AVALANCHE de @x ❄ ». Ne touche ni la file ni le verdict |
    | `lutin_chef` | 1000 pièces ou plus | devient **Lutin en chef** jusqu'au prochain : carte dédiée, annonce, cité parfois par le Père Noël (« Mon lutin en chef @x est d'accord ») |

  - Si le donateur n'est pas dans la file, un **jeton de priorité** l'attend 10 min et s'applique à son prochain
    commentaire.
  - Les icônes du panneau sont celles des cadeaux, récupérées à l'exécution par le connecteur et mises en cache. À
    défaut, on affiche les icônes Blender.
  - Le petit nombre sous chaque icône compte **combien de fois l'effet a été déclenché aujourd'hui**. Jamais un prix.
- `like` : utiliser le total des likes du live fourni par l'événement.
  - Objectif par paliers : `PALIER_LIKES = 10000` ; prochain objectif = palier supérieur.
  - Palier atteint : **« NUIT MAGIQUE »** pendant 20 s. Ciel en aurore boréale, feux d'artifice, « Ho ho ho ! »,
    confettis sur chaque visiteur admis. C'est cosmétique, le taux de refus ne change pas.
- `follow` (ou `social`, selon la version) : notification « pseudo rejoint le village ! ❤ ».
- **Mots-clés mèmes** dans `mots_cles.json`, modifiables chaque semaine, chacun avec un délai de 30 s entre deux
  déclenchements :
  - « HO HO HO » : le Père Noël danse 3 s ;
  - « NEIGE » : rafale de flocons ;
  - « RENNE » : un renne traverse le fond.

  Le commentaire entre aussi dans la file.

**Verdict** :
- Il est tiré **côté serveur, avant toute IA** : `PART_REFUS = 0.40` (le ratio mesuré). Il est réglable dans
  `reglages.txt`.
- Il dépend d'un tirage pseudo-aléatoire indépendant des cadeaux. Le test de la section 11 le vérifie.

**Écriture (Claude)** :
- Modèle `claude-opus-5-5`, `effort: 'low'`.
- Repli serveur : `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`.
- Sortie structurée (Zod) : `{ poste: ≤ 26 car., replique: ≤ 70 car., chute: une des chutes de la section 3 pour ce
  verdict }`.
- Vérifier `stop_reason === 'refusal'`. Délai maximal de 4 s, sinon **moteur local**.
- Le moteur local reprend `lib/verdicts.js`, adapté :
  - banques de postes et de répliques par thème (regex : manger, famille, neige, cadeau, travail, amour, école,
    rire, emoji, question, court…) ;
  - au moins 40 postes et 60 répliques, équilibrés entre ADMIS et REFOULÉ.
- Ne jamais changer de modèle de soi-même. Si l'API répond 401, on n'appelle plus Claude pendant le live. `SANS_IA=1`
  force le moteur local.

**Consigne système pour Claude** (à affiner) :
- Tu es le Père Noël, douanier du village, d'une **mauvaise foi totale mais tendre**. Tu tutoies.
- Le verdict est **imposé** : tu le justifies.
- Tu t'accroches à **un mot précis** de la raison : tu le répètes avec une question (« Voir ? »), tu le détournes, puis
  tu tranches.
- Le poste au village est un métier absurde de Noël, lié à la raison (« Goûteur de bûches », « Compteur de flocons »,
  « Démêleur de guirlandes »).
- Interdits : insultes, physique, origine, religion, politique, marques, sexe, tout ce qui vise une personne réelle.
- Raison grave : douceur, verdict ADMIS, mention du 3114.
- Exemples (originaux) :
  - « je veux voir la neige » → ADMIS · Compteur de flocons · « La neige ? Elle t'attend depuis octobre. » · Entre !
  - « je viens manger » → ADMIS · Goûteur de bûches · « Manger ? Enfin quelqu'un de sérieux. » · Bienvenue !
  - « j'ai pas de raison » → REFOULÉ · Testeur de portes · « Pas de raison ? Pas de cheminée. » · Demi-tour !
  - « je suis le meilleur » → REFOULÉ · Polisseur d'ego · « Le meilleur ici, c'est moi. J'ai la barbe. » · Dehors !
  - « pour mes enfants » → ADMIS · Gardien de chaussons · « Pour les petits ? Mon cœur fond. » · Passe !

**Voix** : deux locuteurs Piper du même modèle. `jessica` = le lutin secrétaire, qui lit la raison ; `pierre` = le
Père Noël, qui lit la réplique et la chute. Les WAV sont générés **à l'avance**.

**Préchargement** : pendant le cycle N, le serveur prépare N+1 (verdict, Claude, 2 voix, avatar) et l'envoie dès que
c'est prêt. Si la page finit avant, elle attend 1,5 s au plus, puis le serveur bascule sur le moteur local.

**Protocole WebSocket** (JSON, champ `type`) :
- serveur → page :
  - `etat` : tout l'état à la connexion ;
  - `visiteur` : `{num, pseudo, avatar, raison, poste, verdict, replique, chute, voix_raison, voix_pn, vehicule, teinte}` ;
  - `file` : 6 visibles + total ;
  - `compteurs`, `likes`, `role`, `meilleur`, `top`, `notif`, `effet` (`avalanche`, `nuit_magique`, `mot_cle`, `cadeau`) ;
- page → serveur : `fini` (cycle terminé), `pret` (page chargée).

**Persistance** (fichiers locaux ignorés par git) :
- `compteurs.json` : numéro de visiteur, VILLAGEOIS, REFOULÉS cumulés ;
- `jour.json` : effets du jour, top 3 des généreux, temps cumulé de chaque Lutin en chef, pour le **Meilleur lutin**
  (le plus long cumul du jour). Remis à zéro à minuit.

**Régie** (touches dans la page) : `Espace` = pause, `N` = suivant, `M` = musique, `D` = démo. Option : petite page
`/regie` protégée par la clé de `cle_page.txt`, comme le Peintre.

**Mode démo** (`npm run demo`) : faux événements TikTok.
- 60 raisons réalistes et variées ;
- likes en rafales, abonnements, cadeaux de chaque tranche, un mot-clé ;
- vitesse réglable.

Il sert aux tests, à la vidéo et à répéter avant le live.

---

## 9. Sound design (Web Audio, synthétisé, original)

Chaque son a une fonction.

| Son | Rôle |
|---|---|
| « pop » + papier | arrivée de la carte |
| tic doux | une pilule de la file bouge |
| moteur qui approche, crissement de neige | arrivée du véhicule |
| **TCHAC** | tampon : coup grave 60 à 90 Hz + claquement de bruit filtré, 120 ms |
| arpège majeur de grelots | admis |
| grincement en bois | barrière |
| « vroum » + pétillements de confettis | passage du véhicule |
| buzzer de grelots descendant, en mineur | refoulé |
| « clonk » | charbon |
| scintillement | ligne de cadeau |
| grondement + souffle | avalanche |
| fanfare courte | palier de likes |
| « ding » doré | Lutin en chef |

**Mix** :
- La voix passe d'abord : les SFX restent 6 dB en dessous.
- Musique optionnelle (`lib/musique.js`, dossier `musique/`), coupée par défaut, à −24 LUFS, baissée de 10 dB sous les
  voix.
- Garder le **quasi-silence entre deux visiteurs**, comme la référence.
- Compresseur-limiteur en sortie ; viser −14 LUFS et une crête ≤ −1 dBTP sur la vidéo de démo.

---

## 10. Livrables et fichiers

```
projects/pere-noel-douane/
  PROMPT.md (ce fichier)  LISEZMOI_POUR_CLAUDE.md  DEPANNAGE.md  package.json (épinglé)  .gitignore
  Installer et lancer le live.bat   server.js   lien.js   reglages.txt (exemple)  cadeaux.json  mots_cles.json
  lib/   (claude.js filtre.js verdicts.js voix.js musique.js file.js cadeaux.js compteurs.js)
  public/index.html  public/js/*.js  public/css/*.css  public/fonts/  public/assets/3d/*.glb  public/assets/ui/*.png
  blender/construire_village.py   scripts/installer_voix.js  scripts/video_demo.js   tests/*.test.js
```

Mettre à jour :
- `CLAUDE.md` : une puce dans « Live TikTok » ;
- `changelog.md` : nouvelle entrée datée ;
- `references/analyses/ref18/analyse.md` : court résumé de la section 2.

---

## 11. Tests et contrôle qualité (`npm test` = `node --test`)

1. **File** :
   - dédoublonnage ;
   - +1, +5, en tête, jeton de priorité qui expire ;
   - taille maximale ;
   - ordre stable.
2. **Verdict** :
   - **les cadeaux ne changent jamais le verdict** : même graine et même suite de demandes, avec ou sans cadeaux →
     mêmes verdicts ;
   - sur 10 000 tirages, le ratio de refus vaut 40 % ± 2 %.
3. **Filtre** : grossièretés bloquées ; faux positifs autorisés (pique-nique, unique, technique, panique…) ; sujet
   grave détecté.
4. **Contrat Claude** :
   - faux serveur HTTP ;
   - en-têtes `x-api-key` ou `Authorization: Bearer` acceptés ;
   - repli 401 / 404 / délai / refus → moteur local ;
   - sortie validée (longueurs, chute dans la bonne liste).
5. **Serveur** : séquence WebSocket `pret` → `visiteur` → `fini` → `visiteur` (préchargé), compteurs persistés,
   remise à zéro à minuit simulée.
6. **Navigateur** (Playwright, Chromium préinstallé ; essayer `--use-angle=swiftshader --enable-unsafe-swiftshader`
   pour WebGL) :
   - la page se charge et le canevas 3D n'est pas noir ;
   - en démo, un cycle ADMIS et un cycle REFOULÉ vont jusqu'au bout ;
   - `__layout()` correspond à la section 4 (±8 px) ;
   - pas d'erreur dans la console ;
   - le secours sans WebGL fonctionne.
7. **Revue visuelle** :
   - captures à t = 0, T1, tampon, barrière, confettis, refoulé, avalanche, nuit magique ;
   - planche contact relue avec Read ;
   - superposition avec les boîtes de la section 4.
8. **Vidéo de démo** de 45 à 60 s :
   - méthode de `scripts/video_demo.js` : screencast CDP + `MediaRecorder` sur la sortie Web Audio ;
   - puis `tools/finish.sh`, puis `python3 tools/qc_check.py`. Le QC doit être OK.
9. **Zip + installation à blanc** :
   - dans un dossier dont le chemin contient des espaces et des accents ;
   - `npm ci`, téléchargement réel de la voix avec empreinte vérifiée, `npm test` vert.

---

## 12. Ordre de travail (avec points de contrôle)

1. **Lecture** : section 1, `LISEZMOI_POUR_CLAUDE.md` du Père Noël, skills. Si la vidéo de référence est jointe :
   `tools/analyze_reference.py`, puis lire 4 images clés pour confirmer la section 4.
2. **Squelette** : copier le socle du Père Noël dans `projects/pere-noel-douane/`, renommer, `npm ci`, tests repris au
   vert.
3. **Back-end** : file, cadeaux, likes, abonnements, mots-clés, verdict, Claude + moteur local, voix ×2,
   préchargement, persistance, démo. Tests 1 à 5 au vert. **Commit.**
4. **Blender** :
   - script de construction ;
   - rendu d'aperçu du cadrage → relire l'image → corriger jusqu'à respecter les repères de la section 7 ;
   - export des GLB, du ciel et des pièces 2D. **Commit.**
5. **Page** :
   - scène Three.js ;
   - interface HTML/CSS au pixel près ;
   - toutes les animations de la section 5 et les pièces de la section 6 ;
   - sons de la section 9 ;
   - secours sans WebGL.

   Test 6 au vert. **Commit.**
6. **Polissage** :
   - relire les captures et les comparer à la référence (lisibilité, contours, ombres, rythme d'environ 7 s) ;
   - corriger ;
   - recommencer jusqu'à ce que ce soit vraiment beau.
7. **Vidéo de démo + QC**, zip, installation à blanc, docs, `CLAUDE.md`, `changelog.md`. **Commit + push.**
8. **Livrer** avec `SendUserFile` : la vidéo de démo et le zip, plus un résumé court en français. Le résumé dit :
   - ce qui marche ;
   - comment lancer (double-clic sur le `.bat`, réglages LIVE Studio) ;
   - ce qui n'a pas pu être vérifié ici (vraie connexion TikTok, rendu sur le PC Windows).

---

## Annexe — mesures brutes de la référence (ref18, 13/12)

- **Métadonnées** :
  - 1080×2316, 60 i/s, 34,71 s, h264 + AAC 48 kHz stéréo ;
  - mouvement moyen 1,07 (p95 2,91), 36 % d'images fixes, aucune coupe.
- **Palette dominante** : `#e7e8f1`, `#9d9ea9`, `#020102`, `#66696c`, `#272636`.
- **Accents** (ref17b, même live) : violet carte `#4d2dc6`, rouge `#d62d30`, jaune `#e7c11d`.
- **Audio** :
  - tempo estimé 161,5 BPM (peu fiable sans musique continue) ;
  - crête RMS −6,7 dB ;
  - silence de 18,76 à 19,23 s.
- **Onsets du cycle 00702** : 12,14 · 12,77 · 13,17 à 13,82 · 14,37 · 14,86 · **15,12 · 15,19** (tampon) ·
  15,35 à 16,77 · **17,18 à 17,69** (barrière, voiture, confettis) · 19,27 (visiteur suivant).
- **Énergie par bande, de 0,5 s en 0,5 s** :
  - 13,0 à 13,9 s et 14,5 à 16,6 s : forte en large bande, avec des graves → probablement les deux voix ;
  - 17,5 s : pic grave → passage ;
  - 18,5 s : −42 dB → quasi-silence.
- **Minutage relevé (cycle 00702)** :
  - carte à 12,0 s ;
  - citation de 12,0 à 14,6 s ;
  - réplique à 14,67 s ;
  - tampon à 15,0 s ;
  - barrière à 17,0 s ;
  - voiture et confettis de 17,3 à 18,3 s ;
  - carte sortie vers 18,7 s ;
  - carte suivante vers 19,3 s.
- Fichiers de mesures : `references/analyses/ref18/{metadata,audio,palette}.json`.
