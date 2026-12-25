# Sabre Pixel — mode d'emploi

Chaque spectateur qui commente voit **sa photo de profil** devenir **un gros bloc** posé sur le billot. Un **sabre 3D** le découpe
(1 → 2 → 4 → 8 → … → 4 096 cubes), la photo apparaît nette, les cubes se changent en or, rubis, saphir, émeraude ou améthyste, puis une
finale les fait voler : l'éclair du sabre, les tranches, l'impact ou la tempête. Cinq décors, huit matières, sept sabres, tout est calé
sur la musique. **Le sabre ne passe jamais sur un visage
reconnaissable** : dès que la photo se devine, c'est une vague de lumière qui découpe, et le bloc est changé en pierre précieuse avant la finale.

> Il remplace le live au kunai et utilise **la même adresse** (port 8766) : ta source dans LIVE Studio n'a pas à changer.
> Ne lance pas les deux en même temps.

## Lancer
1. Dézippe le dossier `sabre-pixel`, double-clique sur **`Installer et lancer le live.bat`**.
2. Premier lancement : Node.js est vérifié (et installé si tu veux), les modules sont installés, ton pseudo TikTok
   est demandé (gardé dans `pseudo_tiktok.txt` ; supprime ce fichier pour en changer).
3. Choisis le **lien https Cloudflare** (1) ou l'**adresse locale** `http://localtest.me:8766` (2).
4. Choix **1 = vrai live**, **2 = démo** (faux spectateurs, pour tester ; jamais pendant un vrai live).

Dans **TikTok LIVE Studio** : source **Lien**, colle l'adresse, *Propriétés* → résolution personnalisée
**1080 × 1920**, puis *Ajuster à l'écran*. Active le son de la source.

## Qui passe et en quelle taille
| Action du spectateur | Taille de sa photo |
|---|---|
| commentaire | 64×64 (4 096 pixels) |
| abonnement | comme un commentaire (réglage conseillé) |
| 1 pièce au total pendant le live | 80×80 |
| 10 pièces | 96×96 |
| 30 pièces | 128×128 |
| 100 pièces | 160×160 |
| 199 pièces | 200×200 (40 000 pixels) |

Les pièces s'additionnent pendant le live. Les paliers se changent dans `reglages.txt`, ligne
`cadeaux=1:80, 10:96, 30:128, 100:160, 199:200` (« pièces:taille »). Rien n'est affiché à l'écran (`afficher_cadeaux=non`).

La plus grande taille passe en premier ; à taille égale, l'ordre d'arrivée.

**Repasser** : une personne qui a déjà joué repasse en commentant à nouveau — **tout de suite** si moins de 3
personnes attendent (`repasser_si_moins_de=3`), sinon après 3 minutes (`rejouer_minutes=3`). Un cadeau fait
toujours repasser. **Rediffusion** : quand la file est vide depuis 8 s, la photo d'un spectateur déjà passé est
rejouée avec un badge « 🔁 ENCORE ! » (seulement de vrais spectateurs de ce live ; le premier commentaire reprend
la main). `rediffusion=non` pour l'enlever. Tout se change dans **`reglages.txt`**, même pendant le
live (le fichier est relu en 2 s).

## Raccourcis (page ouverte sur ton PC, clic dedans d'abord)
`N` tour suivant · `P` pause · `M` musique oui/non.

## Page de régie : tes musiques et les commandes
Au lancement du live, **http://localhost:8766/regie** s'ouvre dans ton navigateur (sur ton PC seulement : elle
est refusée depuis Internet, et elle ne va **pas** dans LIVE Studio). Tu y trouves :
- **Musiques** : glisse tes fichiers MP3 (ou m4a, ogg, wav, flac ; 80 Mo max) dans le cadre, ou clique dessus pour
  les choisir. Ils sont copiés dans le dossier `musique` et jouent tout de suite, au hasard et en boucle.
  « Retirer » enlève un morceau ; « Morceau suivant » passe au suivant ; interrupteur musique oui/non ; volume.
- **Jeu** : pause, tour suivant, vider la file, vitesse des découpes, **turbo** (file de 6 et plus : tours 20 à 40 %
  plus rapides, `turbo=oui/non`), les paliers, et les 12 prochains **avec leur photo** : le bouton ✕ retire quelqu'un
  de la file (photo ou pseudo déplacé).
- **Photos de profil** : la ligne 📸 dit combien de photos TikTok ont été reçues et combien sont introuvables
  (remplacées par un portrait dessiné). En vert : tout va bien.

Sans tes musiques, c'est la musique originale du jeu (libre de droits). Une musique protégée peut faire couper le
son du live par TikTok. Tu peux aussi déposer les fichiers à la main dans le dossier `musique`.

## Problèmes fréquents
- **La page reste sur « COMMENTE ! »** : personne n'a encore commenté, ou le serveur n'est pas connecté au live :
  regarde la fenêtre « Sabre Pixel - serveur » (il faut que ton live soit lancé).
- **Pas de son** : active le son de la source dans LIVE Studio ; dans un navigateur, clique une fois dans la page.
- **Image floue** : la source doit être en 1080 × 1920 et « Ajuster à l'écran » (pas « Remplir »).
- **Le lien Cloudflare ne marche pas** : relance et choisis 2 (adresse locale), ou lis `lien_journal.txt`.
- **Dessin à la place de la photo** : regarde la ligne 📸 de la régie. Le compte n'a pas de photo, ou TikTok ne l'a
  pas donnée : un portrait dessiné à partir du pseudo la remplace (la fenêtre serveur écrit `[PHOTO] photo
  introuvable`). La photo est téléchargée dès que la personne commente, donc elle est prête quand son tour arrive.
- **Ça rame / ça lague** : le jeu mesure ton PC au chargement et choisit tout seul la qualité (Haute, Moyenne, Basse, Éco), puis
  s'allège en 4 secondes s'il le faut. Regarde la ligne 🖥 de la régie, dans cet ordre :
  1. « **SANS ta carte graphique** » : c'est la cause. Windows → Paramètres → Système → Affichage → Graphismes → ajoute TikTok LIVE
     Studio → Options → **Hautes performances**, puis relance LIVE Studio. Mets aussi à jour le pilote de ta carte graphique.
  2. « **2 écrans du live ouverts** » : ferme l'écran du live dans ton navigateur, garde seulement LIVE Studio (la régie, elle, ne pèse rien).
  3. « **ça rame** » : ferme les jeux et les autres programmes, branche le portable sur secteur, mets LIVE Studio à 30 images/s.
  Pour forcer : régie → **Qualité** → Éco, ou `qualite=eco` dans `reglages.txt`. Les textes et la file restent nets dans tous les cas.
  En qualité plus légère, les blocs géants des cadeaux ont moins de cubes : 128 × 128 au plus en Moyenne, 96 en Basse, 64 en Éco.
- **Image floue sur TikTok** : source en 1080 × 1920 et « Ajuster à l'écran » ; dans les paramètres de LIVE Studio,
  choisis la résolution 1080p et le débit le plus haut que ta connexion permet.
- **La régie ne s'ouvre pas** : le serveur doit tourner ; tape http://localhost:8766/regie dans ton navigateur.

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
   titre honnête (« Jeu : ta photo découpée en cubes par un sabre 3D »). L'écran affiche « Animation générée par ordinateur ».
7. **Ne laisse jamais le live tourner seul** : c'est le point le plus important. Suis le prompteur de la régie (une phrase toutes les
   20 à 30 secondes suffit). Si tu pars, mets le live en pause dans LIVE Studio, ou arrête-le.
8. **Cache tout de suite** une photo ou un pseudo choquant (bouton 🙈) : tu es responsable de tout ce qui passe à l'écran.
9. **Si une restriction tombe** : ouvre la notification, lis le motif, et fais appel depuis cette notification si tu penses que c'est une
   erreur. Ne relance pas un live identique juste après : change d'abord ce que le motif indique.
10. **Le sabre est un objet de jeu** : lame dessinée, qui ne coupe que des cubes. Ne montre pas de vrai couteau ni de vrai sabre à la caméra.
11. **Ce que disent les pages de TikTok** (lues le 22/12/2026) : un effet sans visage peut être vu comme « peu d'interaction » et le live pris pour un
   enregistrement ; il est recommandé d'être présent et à l'écran pendant tout le live ; si tu t'éloignes, mets en pause ; pas de code QR ni
   d'infos d'une autre plateforme ; tu es responsable de ce que tes outils affichent. Pages : tiktok.com/live/studio/help (Community Guidelines)
   et tiktok.com/community-guidelines (Accounts and Features).
12. **Pour un jeu 100 % animé, ta caméra est donc la meilleure protection** : même petite, dans le cadre de Mochi.
Aucun réglage ne garantit zéro restriction : c'est TikTok qui décide.

## Gagner des abonnés avec ce live
- **Dis-le à la voix, une fois de temps en temps** : « abonne-toi pour revoir le live demain à la même heure ». Jamais « abonne-toi pour passer
  devant » (échange interdit).
- **Même heure tous les jours**, 1 à 2 heures où tu parles, plutôt que 6 heures en silence.
- **Des vidéos courtes tirées du live** : une découpe complète + la révélation (6 à 8 s), une grande fusion, un méga bloc. Poste-en 2 ou 3
  par jour, une juste avant le live : c'est elle qui amène du monde.
- **L'objectif 10 000** s'affiche de temps en temps en bas de l'écran avec le vrai total de ton compte (`objectif_abonnes=10000`, 0 = caché). C'est un
  compteur, il ne demande rien. La régie (🎯) montre les abonnés gagnés pendant le live, le rythme par heure et les heures de live restantes à ce
  rythme : compare tes soirées et garde ce qui marche. Si le total ne s'affiche pas, TikTok ne l'a pas envoyé : le jeu marche quand même.
- **Les ceintures** (blanche, jaune, orange, verte, bleue, marron, noire) montent avec le nombre de passages (2, 4, 7, 12, 20, 35) et sont
  retenues d'un live à l'autre. C'est la raison de revenir demain : dis-le à la voix.
- **🎬 Moments forts** : la régie et le fichier `donnees/moments_forts.txt` notent l'heure de chaque méga bloc, métamorphose et grande fusion (temps
  compté depuis la connexion du jeu au live). Ouvre la rediffusion dans TikTok, va à ce moment, coupe 6 à 10 s : ta vidéo courte est prête.
- **Annonce la suite** : « grande fusion dans 3 photos, restez, vous êtes dedans ». Le compte à rebours est à l'écran.

## La mascotte Mochi
- Un chien 3D animé (modèle original) vit dans le cadre en bas à gauche : il porte un bandeau, respire, cligne des yeux, remue la queue,
  regarde la photo pendant la découpe, saute de joie à la révélation, sursaute au départ de la finale, remue vite quand
  quelqu'un rejoint la file, et **s'endort** (z z z) quand la file est vide.
- Le cadre porte son nom, « MOCHI », et pas « WEBCAM » : écrire « webcam » sur un personnage animé ferait croire aux
  spectateurs (et à TikTok) qu'on te voit en direct alors que non.
- La couper : régie → carte 🛡 → « Mascotte Mochi », ou `mascotte=non` dans `reglages.txt`. Ta source Caméra posée
  dans le cadre la recouvre simplement.

## Ce qui se passe à l'écran
- **DEVINE QUI ?** : les 3 premiers qui écrivent le pseudo avant la révélation sont félicités ; TOP DÉTECTIVES dans le panneau.
- **Choisir sa matière** : écrire LAVE, JADE, SAVON, GLACE, NÉON, CHOCOLAT, MÉTAL ou LAQUE dans le chat. Gratuit.
- **LE SABRE ÉVOLUE** : acier, jade, rubis, or, glace, améthyste, arc-en-ciel. Il progresse avec le nombre de photos découpées pendant le
  live (8, 20, 40, 70, 110, 160), pour tout le monde, et ne redescend jamais. Le compte à rebours est à l'écran. Les cadeaux n'y changent rien.
- **Chaque commentaire et chaque like fait une petite entaille de lumière sur le bloc** : la personne voit tout de suite l'effet.
- **5 finales** : iaï, métamorphose (les cubes sculptent l'initiale du pseudo, un cœur, une couronne…), tranches, impact, tempête.
- **GRANDE FUSION** : tous les 15 tours, les photos des derniers passés forment un seul bloc géant.
  Le compte à rebours est affiché : c'est la raison de rester (`grande_fusion=15` dans reglages.txt, 0 = jamais).
- **MÉGA BLOC** : les likes de tout le monde remplissent la jauge ; pleine, le prochain bloc est géant (`jauge_likes=auto`).
- **Vote du décor** : tous les 6 tours, le chat choisit entre trois décors (`vote_decor=6`).
- **« place ? »** : affiche le rang et l'attente. **Partage** : un simple merci, sans récompense.

## La régie pendant le live (http://localhost:8766/regie, sur un 2e écran)
- **🎙 À dire maintenant** : le prompteur te souffle quoi dire (saluer quelqu'un par son pseudo, annoncer la fusion, relancer).
  Suis la ligne jaune : ta voix est ce qui protège le mieux le live, et ce qui fait rester.
- **🙈 Cacher cette photo** : une photo ou un pseudo choquant est remplacé tout de suite par un dessin et « anonyme », et ça reste pour les
  prochains lives. TikTok te tient responsable de tout ce qui passe à l'écran : garde le doigt dessus.
- **⏸ Pause** : si tu t'absentes, mets en pause, et mets aussi le live en pause dans LIVE Studio.

## Fluidité (60 images par seconde)
- Le jeu tourne maintenant en **60 images/s** (`images_par_seconde=auto` dans reglages.txt). Si ton PC ne suit pas,
  il allège l'image, puis passe à 30 images/s bien régulières. La régie affiche ce qui se passe.
- Pour que les spectateurs voient la différence, règle **LIVE Studio sur 60 i/s** (Paramètres → Vidéo → fréquence
  d'images). Si le live saccade ou si la connexion est faible, remets 30 i/s dans LIVE Studio et `images_par_seconde=30`.
