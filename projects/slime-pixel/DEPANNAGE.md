# Slime Pixel — mode d'emploi

Chaque spectateur qui commente voit **sa photo de profil** devenir **un gros slime** qui tombe sur le plateau
(« splat ! »). Le slime **se divise** en slimes de plus en plus petits (1 → 2 → 12 → … → 4 096 pour 64×64), avec des
gouttes, des rebonds et des « boing », jusqu'à ce que la photo apparaisse en petits slimes 3D. Des paillettes tombent,
le slime se gonfle et **éclate**, et la personne suivante passe. L'atelier change à chaque tour (bonbon, menthe,
nuit fluo).

## Lancer
1. Dézippe le dossier `slime-pixel`, double-clique sur **`Installer et lancer le live.bat`**.
2. Premier lancement : Node.js est vérifié (et installé si tu veux), les modules sont installés, ton pseudo TikTok
   est demandé (gardé dans `pseudo_tiktok.txt` ; supprime ce fichier pour en changer).
3. Choisis le **lien https Cloudflare** (1) ou l'**adresse locale** `http://localtest.me:8767` (2).
4. Choix **1 = vrai live**, **2 = démo** (faux spectateurs, pour tester ; jamais pendant un vrai live).

Dans **TikTok LIVE Studio** : source **Lien**, colle l'adresse, *Propriétés* → résolution personnalisée
**1080 × 1920**, puis *Ajuster à l'écran*. Active le son de la source.

## Qui passe et en quelle taille
| Action du spectateur | Taille de sa photo |
|---|---|
| commentaire | 64×64 (4 096 pixels) |
| abonnement | 96×96 (9 216 pixels) |
| 1 pièce au total pendant le live | 80×80 |
| 10 pièces | 96×96 |
| 30 pièces | 128×128 |
| 100 pièces | 160×160 |
| 199 pièces | 200×200 (40 000 pixels) |

Les pièces s'additionnent pendant le live. Les paliers se changent dans `reglages.txt`, ligne
`cadeaux=1:80, 10:96, 30:128, 100:160, 199:200` (« pièces:taille »). Les cases en bas de l'écran suivent ce réglage
et la case de la photo en cours s'allume.

La plus grande taille passe en premier ; à taille égale, l'ordre d'arrivée.

**Repasser** : une personne qui a déjà joué repasse en commentant à nouveau — **tout de suite** si moins de 3
personnes attendent (`repasser_si_moins_de=3`), sinon après 3 minutes (`rejouer_minutes=3`). Un cadeau fait
toujours repasser. **Rediffusion** : quand la file est vide depuis 8 s, la photo d'un spectateur déjà passé est
rejouée avec un badge « 🔁 ENCORE ! » (seulement de vrais spectateurs de ce live ; le premier commentaire reprend
la main). `rediffusion=non` pour l'enlever. Tout se change dans **`reglages.txt`**, même pendant le
live (le fichier est relu en 2 s).

⚠ **Abonnement = photo plus grande** : c'est une récompense contre un abonnement, que TikTok peut voir comme de
l'engagement « acheté » (risque de « Visibilité du LIVE restreinte »). Pour l'enlever : `taille_abonnement=64`.

## Raccourcis (page ouverte sur ton PC, clic dedans d'abord)
`N` tour suivant · `P` pause · `M` musique oui/non.

## Page de régie : tes musiques et les commandes
Au lancement du live, **http://localhost:8767/regie** s'ouvre dans ton navigateur (sur ton PC seulement : elle
est refusée depuis Internet, et elle ne va **pas** dans LIVE Studio). Tu y trouves :
- **Musiques** : glisse tes fichiers MP3 (ou m4a, ogg, wav, flac ; 80 Mo max) dans le cadre, ou clique dessus pour
  les choisir. Ils sont copiés dans le dossier `musique` et jouent tout de suite, au hasard et en boucle.
  « Retirer » enlève un morceau ; « Morceau suivant » passe au suivant ; interrupteur musique oui/non ; volume.
- **Jeu** : pause, tour suivant, vider la file, vitesse des divisions, **turbo** (file de 6 et plus : tours 20 à 40 %
  plus rapides, `turbo=oui/non`), les paliers, et les 12 prochains **avec leur photo** : le bouton ✕ retire quelqu'un
  de la file (photo ou pseudo déplacé).
- **Photos de profil** : la ligne 📸 dit combien de photos TikTok ont été reçues et combien sont introuvables
  (remplacées par un portrait dessiné). En vert : tout va bien.

Sans tes musiques, c'est la musique originale du jeu (libre de droits). Une musique protégée peut faire couper le
son du live par TikTok. Tu peux aussi déposer les fichiers à la main dans le dossier `musique`.

## Problèmes fréquents
- **La page reste sur « COMMENTE ! »** : personne n'a encore commenté, ou le serveur n'est pas connecté au live :
  regarde la fenêtre « Slime Pixel - serveur » (il faut que ton live soit lancé).
- **Pas de son** : active le son de la source dans LIVE Studio ; dans un navigateur, clique une fois dans la page.
- **Image floue** : la source doit être en 1080 × 1920 et « Ajuster à l'écran » (pas « Remplir »).
- **Le lien Cloudflare ne marche pas** : relance et choisis 2 (adresse locale), ou lis `lien_journal.txt`.
- **Dessin à la place de la photo** : regarde la ligne 📸 de la régie. Le compte n'a pas de photo, ou TikTok ne l'a
  pas donnée : un portrait dessiné à partir du pseudo la remplace (la fenêtre serveur écrit `[PHOTO] photo
  introuvable`). La photo est téléchargée dès que la personne commente, donc elle est prête quand son tour arrive.
- **Ça rame / ça lague** : la page dessine 30 images par seconde (ce que TikTok diffuse) au lieu de 60 ou plus :
  deux fois moins de travail pour le PC, qui doit aussi encoder le live. Regarde la ligne 🖥 de la régie :
  « 30 images/s sur 30 · fluide » = tout va bien. Si ça rame, la qualité baisse toute seule d'un cran
  (ombres légères, puis sans ombres). Tu peux la fixer dans la régie (**Qualité** : Auto, Haute, Moyenne, Basse) ou
  dans `reglages.txt` (`qualite=`). Aide aussi : fermer les autres programmes (navigateur, jeux), brancher le PC
  portable sur secteur, et dans LIVE Studio garder la source en 1080 × 1920.
- **Image floue sur TikTok** : source en 1080 × 1920 et « Ajuster à l'écran » ; dans les paramètres de LIVE Studio,
  choisis la résolution 1080p et le débit le plus haut que ta connexion permet.
- **La régie ne s'ouvre pas** : le serveur doit tourner ; tape http://localhost:8767/regie dans ton navigateur.

## Pour éviter la restriction TikTok
Si TikTok restreint ton live, ouvre la notification et touche **« Voir les détails »** : le motif exact y est écrit.
Par défaut, le jeu est réglé pour suivre les règles connues de TikTok (carte **🛡 Anti-restriction** de la régie :
tout doit être vert) :
1. **Montre-toi** : cadre webcam en bas à gauche (`webcam=oui`). Dans LIVE Studio, ajoute la source **Caméra** et
   pose-la dans le cadre ; parle au micro, réponds aux commentaires. Un live « automatique » sans personne est la
   première cause de restriction.
   *Mochi* (le chien 3D animé dans ce cadre, `mascotte=oui`) n'est **pas** ta présence : pour TikTok, une mascotte
   ne compte pas comme un créateur. Pose ta caméra par-dessus quand tu peux, et parle.
2. **Rien contre un abonnement** : `taille_abonnement=64` (comme un commentaire). S'abonner affiche juste un merci.
3. **Aucun prix de cadeau à l'écran** : `afficher_cadeaux=non`. Un cadeau agrandit quand même la photo, l'écran dit
   juste « Merci ! ». Si tu veux un objectif de cadeaux, utilise les outils officiels de LIVE Studio.
4. **Pas de rediffusion automatique** (`rediffusion=non`) : des tours sans nouveau spectateur font « live en boucle ».
5. **Musique originale du jeu** : une musique protégée (MP3 du commerce) peut couper le son ou restreindre le live.
6. Jamais de mode démo pendant un vrai live (le programme le refuse), pas de faux comptes ni d'achat d'abonnés,
   titre honnête (« Jeu : ta photo transformée en gros slime qui se divise en pixels »). L'écran affiche « Animation générée par ordinateur ».

## La mascotte Mochi
- Un chien 3D animé (modèle original) vit dans le cadre en bas à gauche : il respire, cligne des yeux, remue la queue,
  regarde la photo pendant la division, saute de joie à la révélation, sursaute quand le slime éclate, remue vite quand
  quelqu'un rejoint la file, et **s'endort** (z z z) quand la file est vide.
- Le cadre porte son nom, « MOCHI », et pas « WEBCAM » : écrire « webcam » sur un personnage animé ferait croire aux
  spectateurs (et à TikTok) qu'on te voit en direct alors que non.
- La couper : régie → carte 🛡 → « Mascotte Mochi », ou `mascotte=non` dans `reglages.txt`. Ta source Caméra posée
  dans le cadre la recouvre simplement.

## L'atelier
- **Fonds** : trois ateliers de slime en 3D (table rose pailletée, table menthe, nuit fluo avec néon), un par tour,
  faits dans Blender. Ça ne coûte presque rien au PC : ce sont des images, seuls les slimes sont calculés en direct.
- **DEVINE QUI ?** : pendant la division, les spectateurs peuvent écrire le pseudo de la personne dans les
  commentaires. Les 3 premiers qui trouvent avant la révélation ont « 🎯 X a deviné ! » à l'écran. Ça fait commenter.
- **À la révélation**, une saupoudreuse lâche des paillettes sur la photo, puis le slime se gonfle et éclate.
- **« X entre dans l'atelier · n°4 »** quand quelqu'un arrive dans la file, **« 🔁 2e PASSAGE »** pour ceux qui reviennent,
  **« 👋 Bienvenue X ! »** quand quelqu'un entre dans le live (seulement si la file est courte, pour ne pas spammer).
- **Quand personne n'attend**, un petit slime rose rebondit sur le plateau et l'écran affiche « COMMENTE ! ».

## Nouveautés « engagement » (pour que TikTok pousse le live)
TikTok met en avant les lives où les gens **commentent, tapent l'écran (likes), partagent et restent**. Ces
mécaniques font faire exactement ça, sans jamais demander de cadeau :
- **Jauge « 💖 TAPE L'ÉCRAN »** en bas du panneau : les taps de tout le monde la remplissent (des bonbons et des
  cœurs montent à chaque série). Pleine → **« MÉGA SLIME ! »** : la prochaine photo passe en 128×128. Le seuil
  s'adapte au nombre de spectateurs (`jauge_likes=auto` dans reglages.txt, ou un nombre fixe, ex. `jauge_likes=500`).
- **Vote de l'atelier** : tous les 6 tours, le panneau demande « PROCHAIN ATELIER ? » ; le chat écrit 1, 2 ou 3
  pendant 20 s et l'atelier gagnant passe ensuite (`vote_decor=6`, 0 = jamais). Chaque vote est un commentaire.
- **TOP DÉTECTIVES** : le panneau montre les 3 meilleurs devineurs du live. Celui qui passe n°1 a une annonce 👑.
- **« place ? »** : quelqu'un qui écrit « place », « ma place », « mon tour » ou « ? » voit sa place et le temps
  d'attente (« tu es n°7 · ~2 min »). L'arrivée dans la file l'affiche aussi.
- **Partage** : « 🔗 X partage le live, merci ! » (aucune récompense, exprès : TikTok n'aime pas les partages « payés »).
- **À dire au micro** (c'est ce qui compte le plus) : « tapez l'écran pour le méga slime ! », « votez 1, 2 ou 3 »,
  « qui devine ce pseudo ? », « écris place pour savoir quand tu passes ».

## Fluidité (60 images par seconde)
- Le jeu tourne maintenant en **60 images/s** (`images_par_seconde=auto` dans reglages.txt). Si ton PC ne suit pas,
  il repasse tout seul à 30, puis allège les ombres si besoin. La régie affiche ce qui se passe.
- Pour que les spectateurs voient la différence, règle **LIVE Studio sur 60 i/s** (Paramètres → Vidéo → fréquence
  d'images). Si le live saccade ou si la connexion est faible, remets 30 i/s dans LIVE Studio et `images_par_seconde=30`.
- Animations : à chaque division les slimes gigotent, tout le slime fait « boing » à la fin d'une passe, une vague
  le parcourt, et les lettres du pseudo sautent une par une à la révélation.
