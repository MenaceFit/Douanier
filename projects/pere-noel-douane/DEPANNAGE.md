# Le Poste-Frontière du Père Noël : mode d'emploi et dépannage

## Le concept en 10 secondes
Les spectateurs écrivent en commentaire **pourquoi ils veulent entrer au village du Père Noël**. Ils arrivent à la
barrière en voiturette, en traîneau ou en motoneige. Le lutin secrétaire lit leur raison à voix haute. Le Père Noël,
douanier de mauvaise foi, leur invente un **poste au village** (« Compteur de flocons », « Goûteur de bûches »…),
répond en une phrase, puis abat son tampon : **ADMIS** (la barrière se lève, confettis) ou **REFOULÉ** (charbon,
demi-tour). Un visiteur toutes les 7 à 8 secondes environ.
- **Le verdict est tiré au sort** (40 % de refoulés par défaut, réglable). Ce qui est écrit ne change pas les
  chances : ça change seulement la réplique et le poste.
- **Cadeaux TikTok** : ils font avancer dans la file (+1 place, +5 places, en tête), déclenchent une **avalanche** de
  neige, ou font de toi le **Lutin en chef** (carte dédiée, cité par le Père Noël). **Un cadeau ne change jamais le
  verdict.** L'écran ne demande jamais de cadeau. Le petit nombre sous chaque icône compte combien de fois l'effet est
  arrivé aujourd'hui (jamais un prix).
- **Likes** : tous les 10 000 likes, **NUIT MAGIQUE** pendant 20 s (aurore boréale, feux d'artifice). C'est un effet
  visuel : le taux de refoulés ne change pas.
- **Abonnement pendant le live** : notification « pseudo rejoint le village ! ❤ ».
- **Mots magiques dans le chat** : « ho ho ho » (le Père Noël danse), « neige » (rafale de flocons), « renne » (un
  renne traverse le village). Au plus une fois toutes les 30 s par mot ; liste modifiable dans `mots_cles.json`.
- **HUSS** (huss, HUSSS…) : « HUSS HUSS HUSS ! » claque mot par mot avec un mégaphone, le Père Noël lève les poings,
  le visiteur saute, l'image tremble. **ALLÔ DOUDOU** : sonnerie de téléphone, « ALLÔ ? DOUDOU ? », le Père Noël met
  la main à l'oreille. L'effet part quand le commentaire arrive, et quand le Père Noël lit une raison qui contient le
  mot (pas deux fois pour le même commentaire). 10 s minimum entre deux HUSS (ou deux ALLÔ). Les sons sont les
  extraits que tu m'as envoyés : `public/assets/sons/huss.mp3` (le « huss huss » seul) et `allo_doudou.mp3`
  (« allô doudou » ×3, coupé avant la suite des paroles). Pour en changer, remplace ces fichiers (mêmes noms, mp3) ;
  s'ils manquent, un bruitage fabriqué par le programme prend le relais.
- **Refus « au frigo »** : un refus sur trois, le visiteur repart pris dans un glaçon (« BRRR… AU FRIGO ! ») au lieu
  du charbon. C'est un effet : le verdict est déjà rendu.
- **Une seule place par personne** : un 2e commentaire avant son passage met à jour sa raison sans perdre sa place.
- **Sujet grave** (suicide, violence, harcèlement) : pas de blague. Le Père Noël répond avec douceur, la personne est
  ADMISE, et le bandeau « Besoin de parler ? 3114 (24h/24) » s'affiche.

Titre de live conseillé : **« Le Père Noël garde la frontière : ADMIS ou REFOULÉ ? »**

## Lancer le live
1. Dézippe le dossier `pere-noel-douane` où tu veux (les espaces et les accents dans le chemin ne gênent pas).
2. Double-clic sur **`Installer et lancer le live.bat`**. Le 1er lancement installe tout (Node.js, modules, voix de
   77 Mo) : quelques minutes. Les suivants démarrent directement. Il te demande ton pseudo TikTok une seule fois.
3. Choix proposés (le dernier choix revient tout seul au bout de 15 s) : musique ou pas, lien https Cloudflare ou
   adresse locale, puis **1 = live** ou **2 = démo** (faux visiteurs, pour tester sans être en live).
4. **TikTok LIVE Studio** :
   - Ajouter une source : **Lien** ;
   - adresse : le lien https (déjà copié : Ctrl+V) ou `http://localtest.me:8765` ;
   - clic droit sur la source → Propriétés : **Résolution personnalisée 1080 × 1920** ;
   - clic droit → **Ajuster à l'écran** (pas « Remplir l'écran » : image floue) ;
   - active le **son** de la source (voix, tampon, barrière, musique).
5. Démarre ton live : le poste s'y connecte tout seul (nouvel essai toutes les 20 s).

## Pendant le live
- Dans la page (clic dedans d'abord) : **Espace** = pause (la barrière attend), **N** = visiteur suivant,
  **M** = couper / remettre la musique, **D** = démo marche / arrêt.
- Les mêmes boutons sur ton téléphone : ouvre `/regie` à la place de la page (par exemple
  `http://localtest.me:8765/regie` sur le PC, ou le lien https en remplaçant la fin par `/regie?k=…` avec la même clé).
- La régie sert aussi à :
  - **régler la part de refoulés en direct** (−10 / +10). Ça vaut pour les prochains commentaires ; ceux déjà tirés ne
    changent pas. La valeur est écrite dans `reglages.txt` ;
  - **bannir un pseudo** (un troll, quelqu'un qui insiste) : il sort de la file et ses commentaires sont ignorés. La
    liste est gardée dans `bannis.txt`. Le ✕ à côté d'un pseudo le reprend ;
  - voir combien de personnes attendent, et si l'**heure de pointe** est en cours.

## Ce que les spectateurs voient (automatique)
- **Leur place dans la file** : « @léa · 23ᵉ place », en jaune, à droite sous le passeport. Quand la file est
  longue, une annonce toutes les 1,5 s au plus (la dernière gagne). Quand un cadeau ou un abonnement fait avancer
  quelqu'un, c'est toujours annoncé (« @léa ⏩ 2ᵉ place »).
- **Abonnement = +20 places** (coupé par défaut depuis le 16/12, voir `EVITER_LA_RESTRICTION.md` ; `places_abonnement=20` pour le remettre) : sous le bouton jaune, la ligne « ❤ SI TU T'ABONNES : +20 PLACES DANS LA FILE ».
  Quand quelqu'un s'abonne, la notification « … rejoint le village ! ❤ +20 places » s'affiche et il avance de 20 places
  (s'il n'a pas encore commenté, ses places l'attendent 10 min). Une seule fois par personne et par jour : se
  désabonner puis se réabonner ne redonne rien. Ça ne change jamais le verdict. Nombre de places : `places_abonnement`.
- **Heure de pointe** : à partir de 40 personnes dans la file (`heure_de_pointe`), les pauses du poste sont raccourcies
  d'un quart et le compteur passe en orange « ⚡ +N DANS LA FILE ». Ça s'arrête sous 24 personnes (60 % du seuil). Quand la file
  déborde, ceux qui ne se manifestent plus sortent en premier : quelqu'un qui recommente reste dans la file.
- **2ᵉ VISITE / RÉCIDIVISTE** : un autocollant sur la photo de celui qui revient le même jour. RÉCIDIVISTE s'il a
  déjà été refoulé. Quand Claude écrit les répliques, le Père Noël peut le reconnaître (« Encore toi ? »).
  Le verdict reste tiré au sort.
- **Compte à rebours** : le ruban du haut alterne avec « J-11 AVANT NOËL ». Le 24 décembre de 18 h au matin, c'est
  la **soirée de Noël** : nuit permanente, « C'EST CE SOIR ! » et un feu d'artifice toutes les 4 minutes.

## Les réglages (sans relancer)
Ouvre **`reglages.txt`** (à côté de `server.js`), modifie, enregistre : c'est pris en compte en quelques secondes.
| Ligne | Effet |
|---|---|
| `part_refus=40` | % de visiteurs REFOULÉS (tiré au sort ; un cadeau ne change jamais le verdict) |
| `palier_likes=10000` | likes pour chaque NUIT MAGIQUE |
| `nuit_magique_secondes=20` | durée de la nuit magique |
| `voix=oui` | voix du lutin et du Père Noël (`non` = sous-titres seuls) |
| `ia=auto` | répliques écrites par Claude si une clé est présente ; `non` = moteur local gratuit |
| `modele=claude-opus-5-5` | modèle Claude (ne pas changer sans raison) |
| `nouvelle_demande_minutes=3` | délai avant qu'une personne déjà passée puisse redemander à entrer |
| `voix_pere_noel=auto` | voix ElevenLabs du Père Noël si elles sont installées ; `piper` = toujours la voix locale |
| `heure_de_pointe=40` | personnes dans la file à partir desquelles le poste accélère (`0` = jamais) |
| `places_abonnement=0` | places gagnées en s'abonnant (`0`, par défaut = pas de bonus, la ligne disparaît de l'écran ; `20` = risque de restriction) |
| `moments=oui` | note les moments forts pour faire des clips ensuite |
| `journal_tiktok=non` | `oui` le temps d'un **live d'essai** (voir plus bas) |

Effets des cadeaux : `cadeaux.json` (par nom de cadeau, sinon par nombre de pièces). Par défaut : 1 à 4 pièces = +1
place ; 5 à 29 = +5 places ; 30 à 99 = en tête ; 100 à 999 = avalanche ; 1000 et plus = Lutin en chef.

**Le poste n'affiche plus la liste des cadeaux** : c'est à toi de la mettre dans LIVE Studio (texte, image ou
objectif de cadeaux). Texte prêt à copier, à adapter si tu modifies `cadeaux.json` :
```
CE QUE FAIT CHAQUE CADEAU
1 à 4 pièces : +1 place dans la file
5 à 29 pièces : +5 places
30 à 99 pièces : passe en tête
100 à 999 pièces : AVALANCHE
1000 pièces et plus : devient Lutin en chef
(le verdict du Père Noël ne change jamais)
```

## Musique
- Sans rien faire : **ta musique de fond** (le MP3 envoyé le 16/12) **sans la voix** : le chant a été retiré, il ne
  reste que l'instru. Elle tourne **en boucle sans fin** (16 mesures, 41 s, raccord pile sur le temps et au même
  volume), démarre en fondu et se fait plus douce quand quelqu'un parle.
- C'est un son trouvé sur TikTok : **les droits appartiennent à son auteur**. L'utiliser en live est ton choix ; si
  TikTok coupe le son ou restreint le live, relance avec « Pas de musique » (ou touche **M**).
- Tes propres MP3 : mets-les dans le dossier `musique` (mode d'emploi : `musique/LISEZ-MOI.txt`). Ils remplacent la
  musique de fond. Volume : `radio.txt`.

## Répliques écrites par Claude (facultatif)
Sans rien faire, un **moteur local gratuit** écrit les postes et les répliques (banques par thème : manger, famille,
neige, cadeau, travail, amour, école…). Avec Claude, chaque réponse rebondit sur la raison exacte.
1. Le plus simple : dans une invite de commandes, `ant auth login` (connexion par le navigateur, sans clé à copier).
   Sinon, crée une clé API sur la console Claude et colle-la dans **`cle_claude.txt`**, sur une ligne qui ne commence
   pas par `#`.
2. Relance le live. La fenêtre du serveur dit si Claude est utilisé.
- Le verdict reste tiré au sort par le programme : Claude écrit seulement le poste et la phrase.
- Si Claude ne répond pas en 4 s, refuse, ou si la clé est refusée, le moteur local prend le relais : le live ne
  s'arrête jamais. `[IA] ✖ Clé Claude refusée` : clé mal copiée ou supprimée.
- Ne montre jamais `cle_claude.txt` à l'écran et ne le partage pas.

## Personne ne parle (sous-titres seulement)
La fenêtre du serveur dit pourquoi, au démarrage, sur une ligne `[VOIX]` :
- `Python introuvable` : relance le .bat et accepte l'installation de Python (ou installe Python 3.12 depuis
  python.org en cochant « Add python.exe to PATH »), puis relance le .bat.
- `fichier de voix absent` : le téléchargement de la voix (77 Mo) a échoué. Relance le .bat : il reprend.
- `la voix ne démarre pas` : dans une invite de commandes, tape `py -3 -m pip install piper-tts` et lis l'erreur.
  Python 3.12 marche.
- Voix présente mais on n'entend rien : active le son de la source « Lien » dans LIVE Studio. Dans un navigateur,
  clique une fois dans la page (le navigateur bloque le son tant qu'on n'a pas cliqué : un bouton le rappelle).
Les voix sont des voix de synthèse locales (Piper, voix françaises « jessica » et « pierre », licence CC-BY-SA 4.0) :
gratuites, sans Internet, sans limite.

## Quand j'écris dans le chat, rien ne se passe
1. La fenêtre doit afficher `✅ CONNECTÉ au live de @ton_pseudo`. Sinon, la raison est affichée :
   - « pas en live, ou pseudo faux » : vérifie `pseudo_tiktok.txt` (sans @). Pour changer de compte, supprime ce
     fichier et relance le .bat.
   - « service de signature saturé » : crée une clé gratuite sur eulerstream.com, puis définis la variable
     d'environnement `EULER_KEY`.
2. Chaque commentaire s'affiche `[CHAT] pseudo : texte`, puis `[DEMANDE]` quand il entre dans la file, puis
   `[VISITEUR]` à son passage à la barrière.
   - Un commentaire avec un gros mot, ou de moins de 2 lettres, est ignoré.
   - Une personne déjà passée doit attendre `nouvelle_demande_minutes` avant de redemander.

## Image floue, mal cadrée, noire ou qui saccade
- La source « Lien » doit être en **1080 × 1920** et **Ajuster à l'écran**. La fenêtre affiche
  `🖥 Écran connecté : 1080×1920 … image nette ✔` quand c'est bon.
- `⚠ L'écran du live saccade` : ferme les programmes lourds ; LIVE Studio → encodeur matériel. La page baisse d'elle-
  même les effets (neige, confettis) si elle n'arrive pas à suivre.
- `[PAGE] Ordinateur lent : rendu 3D allégé (sans halo ni étalonnage)` : le PC n'arrivait pas à suivre ; la page
  a retiré d'elle-même les halos lumineux et les couleurs de cinéma. Le village reste en 3D, rien à faire. Pour
  partir directement en version légère, ajoute `&qualite=basse` à la fin du lien dans LIVE Studio
  (`?qualite=basse` pour l'adresse `localtest.me`).
- `3D indisponible : décor fixe` : la carte graphique refuse la 3D dans LIVE Studio. Le live continue avec une image
  fixe du même village et des véhicules en 2D (jamais d'écran noir). Mets à jour le pilote de la carte graphique.

## « Visibilité du LIVE restreinte » (intégrité et authenticité)
Lis **`EVITER_LA_RESTRICTION.md`** : ce que le programme fait déjà, ce que tu peux faire, et un texte de contestation
prêt à copier. En bref : jamais de mode démo en live, plus de bonus contre un abonnement (coupé par défaut), mention
« voix et réponses générées par IA » à l'écran, et sois présent (webcam ou micro) pendant le live.

## Le lien https Cloudflare
- Le lien est dans la fenêtre « Poste-Frontiere - lien https », dans `lien_live.txt`, et déjà copié (Ctrl+V).
- Il change à chaque lancement : recolle-le dans LIVE Studio. « Accès refusé » = la fin `?k=…` manque.
- **« Ce site est inaccessible » / `DNS_PROBE_FINISHED_NXDOMAIN`** : l'adresse `…trycloudflare.com` n'existe que
  pendant que le tunnel est vraiment branché. Avant, le programme donnait le lien trop tôt (ou un ancien lien, s'il
  s'était relancé). Maintenant il ne l'affiche **qu'une fois branché et trouvé par ton PC** ; sinon il affiche et
  copie à la place **l'adresse locale** (`http://localtest.me:8765`, ou `http://localhost:8765`) : colle-la dans
  LIVE Studio, le live marche pareil (le lien https ne sert à rien d'autre).
- Si Cloudflare marche chez lui mais pas chez toi (« ton DNS la bloque ») : DNS 1.1.1.1 dans Windows →
  Paramètres > Réseau et Internet > Ethernet ou Wi-Fi > Attribution du serveur DNS > Modifier > Manuel > IPv4 :
  `1.1.1.1` et `1.0.0.1` > Enregistrer. Puis relance le live.
- **Le lien ne marche pas ?** Regarde la ligne qui commence par `[?]`, `[X]` ou `[!]` dans la fenêtre
  « Poste-Frontiere - lien https » : elle dit quoi faire (DNS bloqué → DNS 1.1.1.1 ; VPN ou antivirus → les couper ;
  serveur fermé → relancer le live). Le lien passe maintenant par le port 443 (http2), comme un site normal.
- Tout ce que fait le lien est écrit dans **`lien_journal.txt`** (la clé secrète y est masquée) : envoie-moi ce fichier
  si ça ne marche toujours pas.
- Solution qui marche toujours sur le PC du live : relance et prends le **choix 2**, `http://localtest.me:8765`.

## Faire des clips des meilleurs moments
Pendant le live, le poste note les moments forts (récidiviste, gros cadeau, nouveau lutin en chef, avalanche, nuit
magique, mot-clé…) dans le dossier `moments`. Jamais un sujet grave, jamais un pseudo banni. Après le live :
1. double-clic sur **`Faire les clips.bat`** ;
2. il demande combien de clips (5 par défaut) et fabrique des vidéos verticales de 10 à 20 s, prêtes à poster, dans le
   dossier `clips` (il s'ouvre à la fin). Il faut Microsoft Edge ou Chrome (déjà sur Windows) ;
3. **regarde chaque clip avant de le poster** : on y voit le pseudo et le commentaire de quelqu'un. Supprime ceux
   où la personne pourrait ne pas vouloir être montrée.
Les moments de plus de 14 jours sont effacés tout seuls.

## Voix ElevenLabs du Père Noël
**Installée le 15/12/2026** : les 75 phrases génériques (blocs 01 à 16) de ton fichier ElevenLabs sont découpées,
mises au même volume et vérifiées une à une. Au démarrage, le serveur écrit « voix ElevenLabs du Père Noël :
75 phrases dans 16 blocs ». Les autres blocs (17 à 56, réponses par thème) prennent la voix locale tant qu'ils ne
sont pas enregistrés.
Les répliques à enregistrer sont dans `voix_elevenlabs/REPLIQUES_A_ENREGISTRER.txt` (mode d'emploi au début du
fichier). Envoie-moi les fichiers reçus (01.mp3, 02.mp3…) : je les découpe phrase par phrase, je vérifie chaque
phrase et je les branche. Une fois en place, le Père Noël prend sa voix ElevenLabs quand une phrase convient au
commentaire et au verdict, sinon la voix locale. Le lutin garde la voix locale. Pour revenir à la voix locale
seule : `voix_pere_noel=piper`.

## Live d'essai (vérifier que TikTok envoie bien tout)
Avant un vrai live important, fais un court live d'essai avec `journal_tiktok=oui` dans `reglages.txt` : tout ce
que TikTok envoie (commentaires, likes, abonnements, cadeaux) est écrit dans `journal_tiktok.jsonl`.
Demande à un ami de commenter, liker, s'abonner et envoyer un petit cadeau, puis envoie-moi ce fichier : je vérifie
que chaque cadeau a le bon effet. Remets ensuite `journal_tiktok=non` (le fichier contient des pseudos).

## Le serveur s'est arrêté
La fenêtre « Poste-Frontiere - serveur » le relance toute seule au bout de 5 s ; la page se reconnecte d'elle-même.
Les compteurs (numéro de visiteur, villageois, refoulés) sont gardés dans `compteurs.json`. Pour tout arrêter :
ferme cette fenêtre.

## Règles TikTok (déjà respectées par le programme)
Pas d'insulte, rien sur le physique, l'origine, la religion ou la politique ; pas de marque ; pas de promesse réelle.
Les postes au village sont imaginaires. Les cadeaux TikTok n'achètent jamais un verdict, et l'écran n'en demande
jamais. Garde quand même un œil sur le chat : le filtre ne voit pas tout.
