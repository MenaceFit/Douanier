# ref18 — live « douane » (enregistrement d'écran du 13/12), analyse de A à Z

Même live que ref17b, revu le 13/12 image par image pour le recréer en version Noël. Mesures :
`tools/analyze_reference.py`, une planche à 3 i/s d'un cycle complet (11 à 19 s), deux zooms en pleine définition,
l'énergie par bande et les onsets. Les images ne sont pas versionnées (contenus de tiers). L'audio a été mesuré, pas
écouté.

Tout le relevé (mise en page en coordonnées 1080×1920, minutage du cycle, styles, mécanique des cadeaux, son) est dans
`projects/pere-noel-douane/PROMPT.md`, sections 2, 4, 5 et annexe. En bref :
- ~7 s par candidat : carte → citation lue (~1 s de voix) → réplique (~2 s) → tampon à +0,35 s → barrière à +2 s →
  passage avec confettis → sortie de la carte → ~0,6 s de quasi-silence.
- 40 % de refus sur la journée (283 / 701) ; aucun refus dans les 34 s du clip.
- Le panneau cadeaux, gris translucide, est posé **par-dessus** la carte ; le tampon chevauche les deux.
- La voiture arrive du fond, s'arrête devant la barrière, puis passe vers la caméra et sort par le bas.

## Musique (mesurée le 13/12, pour la demande « je veux la même musique »)
Mesures sur les passages sans voix (10,3–12,9 s et 18,6–20,9 s ; librosa, rien n'a été écouté) :
- un fond musical continu à environ −22 dB RMS, soit environ 6 dB sous le mélange total (−15,6 dB RMS) ;
- des notes courtes, pincées ou à lames, entre do♯4 et si5 environ, attaques toutes les 0,31 à 0,32 s (croches vers
  94 à 97 BPM) ; planéité spectrale très basse (sons tonaux), pas de batterie repérée ;
- notes dominantes do♯, fa, sol♯, la♯ ; un motif qui revient toutes les 15,3 s environ (autocorrélation du chroma) ;
- vrai silence (< −60 dB) seulement de 19,01 à 19,24 s, entre deux candidats.

Ce morceau appartient à un tiers : il n'est ni extrait ni versionné. La version Noël a une musique **originale**
composée par programme dans le même esprit (`projects/pere-noel-douane/scripts/composer_musique.py` : marimba en
croches, mélodie pincée, nappe douce, 94 BPM, boucle de 40,85 s), jouée par défaut sous les voix ; l'utilisateur
peut la remplacer par ses propres MP3 (dossier `musique/`).

## Ce que la version Noël reprend (et ce qu'elle change)
Reprend : la mécanique (commentaire → carte → voix 1 → réplique → tampon → barrière → passage), la mise en page
relevée au pixel (section 4 du prompt, vérifiée à ±8 px par un test), le rythme (≈ 7 à 8 s par visiteur), le
quasi-silence entre deux visiteurs, les règles des cadeaux (file et effets, jamais le verdict).
Change tout le reste : nom, textes, personnages (Père Noël douanier, lutin secrétaire), village d'hiver 3D low-poly
construit sous Blender, sons synthétisés, musique originale.
