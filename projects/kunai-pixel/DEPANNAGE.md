# Kunai Pixel — mode d'emploi

Chaque spectateur qui commente voit **sa photo de profil** posée sur le plateau en **une seule tuile**. Un **kunai**
la tranche de plus en plus finement (1 pixel → 2 → 12 → … → 4 096 pour 64×64), jusqu'à ce que la photo apparaisse en
pixels 3D. Ensuite le kunai plonge, tout explose, et la personne suivante passe. Le fond change à chaque tour
(dojo, sakura, nuit).

## Lancer
1. Dézippe le dossier `kunai-pixel`, double-clique sur **`Installer et lancer le live.bat`**.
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
| abonnement | 96×96 (9 216 pixels) |
| 1 pièce au total pendant le live | 80×80 |
| 10 pièces | 96×96 |
| 30 pièces | 128×128 |
| 100 pièces | 160×160 |
| 199 pièces | 200×200 (40 000 pixels) |

Les pièces s'additionnent pendant le live. Les paliers se changent dans `reglages.txt`, ligne
`cadeaux=1:80, 10:96, 30:128, 100:160, 199:200` (« pièces:taille »). Les cases en bas de l'écran suivent ce réglage
et la case de la photo en cours s'allume.

La plus grande taille passe en premier ; à taille égale, l'ordre d'arrivée. Une personne qui vient de passer ne
repasse pas en commentant avant 10 minutes (`rejouer_minutes`). Tout se change dans **`reglages.txt`**, même pendant le
live (le fichier est relu en 2 s).

⚠ **Abonnement = photo plus grande** : c'est une récompense contre un abonnement, que TikTok peut voir comme de
l'engagement « acheté » (risque de « Visibilité du LIVE restreinte »). Pour l'enlever : `taille_abonnement=64`.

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
  regarde la fenêtre « Kunai Pixel - serveur » (il faut que ton live soit lancé).
- **Pas de son** : active le son de la source dans LIVE Studio ; dans un navigateur, clique une fois dans la page.
- **Image floue** : la source doit être en 1080 × 1920 et « Ajuster à l'écran » (pas « Remplir »).
- **Le lien Cloudflare ne marche pas** : relance et choisis 2 (adresse locale), ou lis `lien_journal.txt`.
- **Dessin à la place de la photo** : regarde la ligne 📸 de la régie. Le compte n'a pas de photo, ou TikTok ne l'a
  pas donnée : un portrait dessiné à partir du pseudo la remplace (la fenêtre serveur écrit `[PHOTO] photo
  introuvable`). La photo est téléchargée dès que la personne commente, donc elle est prête quand son tour arrive.
- **Ça rame** : si l'image descend sous 24 images/s, la page coupe toute seule les ombres (qualité réduite). Une carte
  graphique aide beaucoup pour les 200×200. Pour garder la qualité haute coûte que coûte : ajoute `?qualite=haute`
  à l'adresse de la source.
- **La régie ne s'ouvre pas** : le serveur doit tourner ; tape http://localhost:8766/regie dans ton navigateur.

## Pour éviter la restriction TikTok
Jamais de mode démo pendant un vrai live (le programme le refuse), sois présent (webcam ou micro), titre honnête
(« Jeu interactif : ta photo découpée au kunai en pixels »), pas de faux comptes ni d'achat d'engagement.
L'écran ne demande jamais de cadeau et affiche « Animation générée par ordinateur ».
