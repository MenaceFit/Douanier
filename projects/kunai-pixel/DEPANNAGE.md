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
| cadeau (petit) | 96×96 |
| 30 pièces au total pendant le live | 128×128 |
| 100 pièces au total | 200×200 (40 000 pixels) |

La plus grande taille passe en premier ; à taille égale, l'ordre d'arrivée. Une personne qui vient de passer ne
repasse pas en commentant avant 10 minutes (`rejouer_minutes`). Tout se change dans **`reglages.txt`**, même pendant le
live (le fichier est relu en 2 s).

⚠ **Abonnement = photo plus grande** : c'est une récompense contre un abonnement, que TikTok peut voir comme de
l'engagement « acheté » (risque de « Visibilité du LIVE restreinte »). Pour l'enlever : `taille_abonnement=64`.

## Raccourcis (page ouverte sur ton PC, clic dedans d'abord)
`N` tour suivant · `P` pause · `M` musique oui/non.

## Musique
Musique originale du jeu (libre de droits) en boucle. Tes MP3 dans le dossier `musique` la remplacent
(une musique protégée peut faire couper le son par TikTok). `musique=non` pour couper, `volume_musique=0…100`.

## Problèmes fréquents
- **La page reste sur « COMMENTE ! »** : personne n'a encore commenté, ou le serveur n'est pas connecté au live :
  regarde la fenêtre « Kunai Pixel - serveur » (il faut que ton live soit lancé).
- **Pas de son** : active le son de la source dans LIVE Studio ; dans un navigateur, clique une fois dans la page.
- **Image floue** : la source doit être en 1080 × 1920 et « Ajuster à l'écran » (pas « Remplir »).
- **Le lien Cloudflare ne marche pas** : relance et choisis 2 (adresse locale), ou lis `lien_journal.txt`.
- **Photo grise / dessin à la place de la photo** : TikTok n'a pas donné la photo (compte sans photo, ou réseau) :
  un portrait dessiné à partir du pseudo la remplace.
- **Ça rame** : `vitesse=100` reste conseillé ; une carte graphique aide beaucoup pour les 200×200.

## Pour éviter la restriction TikTok
Jamais de mode démo pendant un vrai live (le programme le refuse), sois présent (webcam ou micro), titre honnête
(« Jeu interactif : ta photo découpée au kunai en pixels »), pas de faux comptes ni d'achat d'engagement.
L'écran ne demande jamais de cadeau et affiche « Animation générée par ordinateur ».
