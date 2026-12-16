# Le Poste-Frontière du Père Noël — notes pour Claude

Live TikTok interactif construit le 13/12/2026 d'après `PROMPT.md` (à relire en entier avant toute modification).
Chaque commentaire est une demande pour entrer au village du Père Noël. Le Père Noël, douanier de mauvaise foi
mais tendre, invente au visiteur un « poste au village », rend son verdict en une réplique et abat un tampon
**ADMIS** ou **REFOULÉ** ; la barrière en sucre d'orge se lève (ou pas) dans un village d'hiver 3D low-poly.
Socle repris du projet « Le Père Noël de mauvaise foi » (`projects/pere-noel` du dépôt motion-design, branche
`ccr-b3d4d7df-aluzrl`, lu sans être modifié). Mode d'emploi de l'utilisateur : `DEPANNAGE.md`.

## Règles non négociables (rappel de la section 1 du prompt)
- **Verdict tiré par le serveur avant toute IA** (`lib/verdicts.js`, `part_refus=40` dans `reglages.txt`), par un
  tirage pseudo-aléatoire indépendant des cadeaux. **Un cadeau ne change jamais le verdict** : il ne donne qu'une
  place dans la file, un rôle cosmétique ou un effet visuel. `tests/verdict.test.js` le vérifie (même graine, avec
  ou sans cadeaux → mêmes verdicts ; 40 % ± 2 % de refus sur 10 000 tirages).
- L'écran ne demande jamais de cadeau (aucun « envoie », « offre », « soutiens »).
- Pas d'insulte, rien sur le physique, l'origine, la religion ou la politique ; filtre sur les demandes ET les
  répliques (`lib/filtre.js`).
- Sujet grave (suicide, violence, harcèlement) : réponse douce, verdict ADMIS forcé, bandeau
  « Besoin de parler ? 3114 (24h/24) ».
- Originalité : rien du live de référence (ni son nom, ni ses textes, ni ses personnages, ni son rendu), pas le nom
  ni l'image de la trend, pas de logo ni de marque. Modèles 3D (Blender par script), icônes, sons (Web Audio) et
  musique (numpy) sont tous créés ici.
- Secrets : ne jamais demander, afficher ni commiter une clé (`cle_claude.txt`, `cle_page.txt` sont ignorés).
- ElevenLabs : ne rien dépenser (≈ 440 crédits restants). La voix est locale (Piper).
- Modèle Claude : `claude-opus-5-5`. Ne jamais en changer sans demande explicite de l'utilisateur.

## Architecture
| Fichier | Rôle |
|---|---|
| `server.js` | HTTP + WebSocket (port 8765), connexion TikTok (`tiktok-live-connector` 2.6.0), file, cadeaux, likes, abonnements, mots-clés, préchargement du visiteur suivant, démo (`--demo`), régie, persistance |
| `lib/file.js` | file d'attente : une place par personne, mise à jour de la raison sans perdre sa place, +1 / +5 / en tête, jetons de priorité (10 min), 300 personnes au plus |
| `lib/cadeaux.js` | cadeau → effet (`cadeaux.json` : par nom, sinon par tranche de pièces) ; série comptée à `repeatEnd` |
| `lib/compteurs.js` | `compteurs.json` (numéro, villageois, refoulés) et `jour.json` (effets du jour, top 3, Lutin en chef, Meilleur lutin), remise à zéro à minuit |
| `lib/verdicts.js` | tirage du verdict + moteur local (postes et répliques par thème, chutes de la section 3, sujets graves) |
| `lib/claude.js` | réplique écrite par Claude (facultatif) : `beta.messages.parse` + `betaZodOutputFormat`, `effort: 'low'`, repli serveur (`server-side-fallback-2026-07-01`, `fallbacks: 'default'`), `stop_reason === 'refusal'` géré, 4 s maximum sinon moteur local |
| `lib/filtre.js` | anti-grossièretés (faux positifs autorisés : pique-nique, unique, technique, panique…) + détection des sujets graves |
| `lib/voix.js` + `voix_douane.py` | Piper `fr_FR-upmc-medium` (CC-BY-SA 4.0) : `jessica` = le lutin secrétaire qui lit la raison, `pierre` = le Père Noël (`length_scale` 0,97) ; silences de début et de fin rognés (40 ms gardés) |
| `lib/musique.js` | musique : originale par défaut, ou les fichiers du dossier `musique/` ; `radio.txt` (volume, `non`, `titres=non`) |
| `lien.js` | lien https Cloudflare pour LIVE Studio (clé `?k=` de `cle_page.txt`) |
| `public/index.html` + `public/css/live.css` | interface au pixel près (section 4), scène 1080×1920 mise à l'échelle |
| `public/js/main.js` | chef d'orchestre : connexion, cycle du visiteur, effets, régie au clavier, secours 2D sans WebGL, mode vidéo |
| `public/js/scene3d.js` | Three.js r187 (servi depuis `node_modules` sous `/vendor/three/`) : village, barrière, Père Noël animé, véhicules, renne, nuit magique ; ciel peint, fumées, halo (bloom) et étalonnage (voir « Style graphique ») |
| `public/js/ui.js` | carte passeport, file en pilules, compteurs, ligne d'abonnement, sous-titres, mesures `__layout()` |
| `public/js/sons.js` | SFX synthétisés (Web Audio), bus voix / SFX −6 dB / musique baissée de 10 dB sous les voix, compresseur + limiteur ; `JournalSons` + rendu hors ligne pour la vidéo |
| `public/js/effets2d.js`, `tampon.js`, `horloge.js` | neige, confettis, avalanche, feux d'artifice ; tampon dessiné au canevas (creux, double cadre, grunge) ; horloge (temps réel ou virtuel) |
| `public/regie.html` | petite régie `/regie` (pause, suivant, musique, démo), protégée par la même clé que la page quand on passe par Internet |
| `blender/construire_village.py` | construit tout le village dans Blender (script reproductible) et exporte `public/assets/3d/*.glb`, `scene.json`, les ciels |
| `scripts/captures_secours.js` | rend `decor_fixe.png` et `sprite_vehicule.png` (secours sans WebGL) depuis la vraie scène |
| `scripts/composer_musique.py` | compose la musique originale (`public/assets/audio/musique_village.{ogg,mp3,json}`) |
| `scripts/installer_voix.js` | télécharge la voix depuis Hugging Face (rhasspy/piper-voices), empreintes SHA-256 vérifiées |
| `scripts/video_demo.js` | vidéo de démonstration (voir plus bas) |
| `lib/moments.js`, `scripts/clips.js`, `Faire les clips.bat` | moments forts notés pendant le live, clips verticaux fabriqués après |
| `lib/banque.js`, `scripts/decouper_elevenlabs.js`, `scripts/aligner_elevenlabs.py` | voix ElevenLabs du Père Noël : choix d'une phrase enregistrée ; découpe des fichiers reçus ; alignement et vérification par reconnaissance vocale (outil de Claude) |

## Protocole page ↔ serveur (JSON, champ `type`)
- serveur → page : `etat` (tout l'état à la connexion), `visiteur` `{jid, num, pseudo, avatar, raison, poste,
  verdict, replique, chute, grave, voix_raison, voix_pn, vehicule, teinte, variante, compteurs}`, `file` (6 visibles
  + total), `compteurs`, `likes`, `role`, `meilleur`, `top`, `abonnement {places}`, `notif {texte, places}`, `effet` (`cadeau` avec `id`, `avalanche`,
  `nuit_magique`, `mot_cle`), `parle` (phrases d'attente et annonces), `passer`, `etat_pause`, `radio`,
  `musique_bascule`, `place {name, position, total, cadeau}`, `regie_etat {partRefus, bannis, total, pointe, pause}`.
  `visiteur` porte aussi `visite` (n-ième passage du jour) et `recidiviste` ; `file` porte `pointe`.
- page → serveur : `pret` (page chargée), `fini {jid}` (cycle terminé : le serveur envoie le visiteur suivant, déjà
  préparé), `ecran` (taille : le serveur prévient si ce n'est pas du 1080×1920), `perf` (images/s), `erreur`,
  `regie {action: pause|suivant|musique|demo|refus|bannir|debannir}`, `radio`.

## Le cycle d'un visiteur (≈ 7 à 8 s, section 5 du prompt)
−1,2 s arrivée du véhicule et vol de la pilule · 0 carte (280 ms, ressort) + numéro qui roule · voix 1 (raison,
sous-titre mot à mot) · `T1 = max(2,2 s ; voix 1 + 0,4 s)` réplique + chute, geste du Père Noël · `T1 + 0,35 s`
TCHAC (tampon 140 ms + rebond, secousse, éclaboussures) · `T2` verdict : barrière (450 ms `easeOutBack`), vroum,
confettis, VILLAGEOIS +1 — ou charbon, demi-tour, REFOULÉS +1 · `T2 + 1,4 s` (1,5 s pour un refoulé) la carte sort
et la page envoie `fini` : le véhicule suivant arrive pendant que la carte disparaît.

**Écarts voulus par rapport au tableau du prompt** (pour tenir le rythme d'environ 7 s de la référence avec des
voix Piper plus longues que celles de la référence) :
- `T2 = T1 + max(2,0 s ; voix 2 − durée estimée de la chute)` : la barrière part **sur la chute** (« Passe ! »,
  « Demi-tour ! ») au lieu d'attendre la fin de la voix (`dureeChute()` dans `main.js`, au prorata des lettres).
- `fini` part dès la sortie de la carte (et non 0,9 s plus tard) : l'arrivée du suivant (1,2 s) recouvre ce temps.
  Un compteur de génération (`gen`) empêche la sortie encore en cours d'un véhicule de toucher le suivant.

## Mise en page (section 4)
Toutes les boîtes ont `data-layout` ; `window.__layout()` les mesure (boîtes, ligne de base des textes, pilules).
`tests/navigateur.test.js` compare à la section 4 à ±8 px (écart mesuré : 2 px au plus).

## Musique de fond (16/12 : fournie par l'utilisateur, « je veux que tu rajoutes cette musique de fond au live en boucle »)
- 2e version (16/12, « je veux juste la musique de fond du mp3 pas quand il chante ») : voix retirée avec Demucs
  (`htdemucs_ft`, `--two-stems=vocals`, venv jetable, rien dans le dépôt). Mesuré : stem voix −21 dB de 20 à 55 s
  (rap), sous −64 dB ailleurs ; faster-whisper ne trouve aucune parole dans le résultat.
- `public/assets/audio/musique_village.{ogg,mp3}` = 16 mesures (4,15 → 45,00 s) de l'instru, choisies pour un raccord
  au même niveau (−2 dB contre −5 dB avant) et une harmonie proche (chroma 0,85), fondu d'un temps (0,638 s) au
  raccord, −12 LUFS, limiteur appliqué en boucle (aucun décalage). `boucle_s` = 40,838458 s. Fondu d'entrée de
  2,5 s dans `jouerOriginale`.
- Vérifié dans Chromium (OfflineAudioContext, 3 s avant → 3 s après le raccord) : ogg et mp3 identiques à la source
  (erreur max 0,025 et 0,022 pour la 2e version, celle du codec). Chromium retire déjà le délai de l'encodeur mp3 (décalage mesuré : 0) :
  `jouerOriginale` ne saute 1105 échantillons que si le fichier décodé est plus long que la boucle.
- Droits : appartiennent à l'auteur du morceau ; l'utilisateur a choisi de l'utiliser (prévenu).
- **Ne pas relancer `scripts/composer_musique.py`** : il écraserait cette musique par l'ancienne musique originale.

## Lien Cloudflare (16/12 : « le lien cloudfare marche pas »)
- `lien.js` : origine `http://127.0.0.1:PORT` (pas `localhost`, qui peut viser ::1 sous Windows), `--protocol http2`
  (TCP 443 ; QUIC/UDP 7844 souvent bloqué ; `CLOUDFLARED_PROTOCOL=quic` pour revenir), `--edge-ip-version auto`.
- Journal `lien_journal.txt` (ignoré par git, clé remplacée par `<clé masquée>`), conseils `[?]` pour les erreurs
  connues (DNS, connexion bloquée, 429, serveur absent), et test du serveur local si le lien ne répond pas.
- 16/12 (capture utilisateur : `DNS_PROBE_FINISHED_NXDOMAIN` sur le lien) : un nom `*.trycloudflare.com` n'existe
  que tunnel branché (mesuré en DoH : nom inconnu → Status 3, TTL négatif 60 s). Donc le lien n'est annoncé qu'après
  « Registered tunnel connection » ET résolution par le DNS du PC (`dns.lookup`, 10 × 3 s, `ipconfig /flushdns` si
  1.1.1.1 le connaît déjà). Sinon, ou sans branchement en 45 s : adresse locale (`localtest.me` si elle résout en
  127.0.0.1, sinon `localhost`) affichée et copiée. Relances en alternant http2 / quic, délai croissant, 20 essais.
  Testé avec un faux cloudflared (jamais branché ; branché sans DNS). `--edge <ip>` non utilisé (non vérifiable ici).
- Pas testable de bout en bout ici (le conteneur ne résout pas `argotunnel.com`). Cause chez l'utilisateur : inconnue
  tant qu'il n'a pas envoyé le journal.

## Ancienne musique originale (remplacée le 16/12)
- La musique du live de référence appartient à un tiers : elle n'est **pas** extraite ni copiée (droit d'auteur, et
  règle « sons créés par toi »). À la place, `scripts/composer_musique.py` compose une musique **originale** dans le
  même esprit que ce qu'on a mesuré sur la référence (`references/analyses/ref18/analyse.md` : fond ≈ −22 dB RMS,
  environ 6 dB sous la voix, notes pincées ou à lames de do♯4 à si5, croches vers 94 à 97 BPM, pas de batterie) : marimba en
  arpèges de croches, mélodie pincée, nappe douce, 94 BPM, grille fa♯m–ré–la–mi sur 16 mesures, réverbération,
  boucle de 40,85 s sans raccord audible (queue repliée sur le début), crête −1,5 dBFS.
- Elle est **jouée par défaut** (écart voulu avec le prompt, qui la voulait coupée par défaut : l'utilisateur a
  demandé une musique), baissée de 10 dB sous les voix. `radio.txt` « non », le choix 2 du lanceur ou la touche M la
  coupent. Des MP3 dans `musique/` la remplacent (l'utilisateur peut y mettre le morceau original s'il en a les droits).

## Claude (facultatif)
- Clé : `ANTHROPIC_API_KEY`, `cle_claude.txt` (1re ligne sans `#`) ou profil `ant auth login`. `SANS_IA=1` force le
  moteur local ; `ia=non` dans `reglages.txt` aussi.
- Sortie structurée `{poste ≤ 26 car., replique ≤ 70 car., chute ∈ chutes du verdict}`, validée puis filtrée ;
  401/403 → plus d'appel jusqu'à la fin du live ; 3 échecs d'affilée → moteur local 5 min.
- Coût non mesuré ici (pas de clé dans le conteneur).

## Tests (`npm test` = `node --test`, ≈ 25 s)
`file`, `verdict`, `filtre`, `claude-contrat` (faux serveur HTTP : `x-api-key` / `Bearer`, repli 401 / 404 / délai /
refus), `serveur` (séquence `pret` → `visiteur` → `fini` → `visiteur` préchargé, persistance, minuit simulé),
`navigateur` (Playwright + Chromium : 3D non noire, un cycle ADMIS et un REFOULÉ complets, `__layout()` à ±8 px, pas
d'erreur console, secours sans WebGL ; ignoré si Playwright est absent), `regie` (bannir, % de refus en direct,
place annoncée, heure de pointe, mémoire des visiteurs), `moments` (notes, copies de voix, meilleurs moments, extrait
de clip, plafonds), `banque` (cohérence de la banque, thèmes joignables, choix sans répétition, découpe d'un faux
bloc à bornes connues, serveur sans appel à Claude).

Variables utiles : `SANS_VOIX`, `SANS_IA`, `GRAINE`, `DONNEES_DIR`, `PORT`, `TT_USER`, `DEMO_RYTHME`, `DEMO_STOP`,
`DEMO_LIKES`, `CLAUDE_DELAI_MS`, `CLAUDE_FAUX_SERVEUR`, `ATTENTE_PRET_MS`, `RADIO`, `RADIO_VOLUME`, `PYTHON`.
Paramètres de page : `?webgl=non` (secours 2D), `?qualite=basse`, `?vitesse=3` (tests), `?capture=decor|vehicule`,
`?enregistrer=1`, `?video=1`, `?k=` (clé du lien). Touches : Espace pause, N suivant, M musique, D démo.

## Vidéo de démonstration
`node scripts/video_demo.js 55 ../../out/pere-noel-douane/demo_brut.mp4`, puis
`tools/finish.sh brut.mp4 final.mp4` et `python3 tools/qc_check.py final.mp4`.
Le conteneur n'a qu'un WebGL logiciel (SwiftShader) : 3 à 5 i/s en 1080×1920, donc le screencast en temps réel du
prompt donnerait une vidéo saccadée. Méthode retenue, en deux passes :
1. le serveur tourne en démo (`SANS_IA=1`, `GRAINE=21`) avec une petite page en temps réel qui **enregistre** tous
   les messages WebSocket (`?enregistrer=1`) ;
2. une page 1080×1920 **rejoue** ces messages en temps virtuel (`?video=1`, `horloge.js`) : chaque image est
   calculée, figée (animations CSS et WAAPI comprises), puis capturée par CDP ; les sons sont notés puis rendus
   hors ligne (`OfflineAudioContext`, mêmes synthèses et même chaîne de mixage) ; ffmpeg assemble à 30 i/s.

## Voix ElevenLabs du Père Noël (branchement prêt, fichiers pas encore reçus au 14/12/2026)
L'utilisateur enregistre lui-même la voix du Père Noël avec ElevenLabs (Eleven v3, balises d'émotion en anglais
entre crochets). Rien n'est dépensé par Claude.
- `voix_elevenlabs/repliques.json` : source de vérité. 56 blocs, 275 phrases. Un bloc = un fichier `NN.mp3`
  (`theme` × `verdict`). Chaque phrase : `id` (`NN-k`), `emotion`, `texte_elevenlabs` (avec balise),
  `sous_titre` (sans balise), `replique` + `chute` (une des 4 chutes du verdict) pour les blocs ADMIS/REFOULÉ.
  `REPLIQUES_A_ENREGISTRER.txt` : le même contenu, prêt à copier (CRLF pour le Bloc-notes).
- Quand les fichiers arrivent (dans `voix_elevenlabs/recus/`, noms `01.mp3`…) :
  1. `python3 scripts/aligner_elevenlabs.py` → `recus/coupes.json`. Whisper « small » (faster-whisper, local) transcrit
     chaque bloc avec l'heure des mots ; alignement lettre à lettre sur le texte attendu ; intervalle de chaque coupure.
     Installation ici : `pip install faster-whisper` (le modèle vient de huggingface.co). Le décodage passe par
     ffmpeg (`node_modules/ffmpeg-static`), pas par PyAV (version incompatible dans ce conteneur).
  2. `node scripts/decouper_elevenlabs.js --coupes voix_elevenlabs/recus/coupes.json` → `phrases/NN-k.mp3` +
     `index.json` (durée, `extrait` = début et fin dans le fichier reçu, alertes). Niveau −16,5 LUFS (celui de Piper),
     crête ≤ −1 dBFS. Sans `--coupes` : silences seuls (ce que ferait l'utilisateur sous Windows).
  3. `python3 scripts/aligner_elevenlabs.py --verifier` → `verification.json` : chaque phrase retranscrite seule,
     sans indice de texte (l'indice fait halluciner Whisper sur une phrase courte : « Sous-titres réalisés par… »),
     interjections exclues. **Contrôle grossier** : attrape une phrase absente, un mauvais fichier (rappel < 0,5),
     pas une coupure décalée d'une demi-phrase (mesuré : les 6 mal coupées obtiennent 0,64 à 0,91, dans le bruit des
     bonnes, qui descendent à 0,45 sur la voix Piper).
  Mesuré sur 56 faux blocs fabriqués avec Piper (vérité connue) : silences seuls, 6 phrases sur 275 mal coupées
  (pauses de fin de phrase aussi longues que celles entre deux répliques) ; avec Whisper, 0 sur 275, erreur de borne
  médiane 0,04 s, maximum 0,25 s. Le vrai filet : `index.json` → `corrigees` (coupures où Whisper et les silences
  seuls ne sont pas d'accord : ici exactement les 3 coupures fautives) et `alertes` (coupure hors de l'intervalle
  entendu, durée bizarre). Ce sont les phrases à faire écouter à l'utilisateur ; Claude ne les entend pas.
- `lib/banque.js` : le verdict est tiré avant ; phrase du bloc thème × verdict (`analyser()` de `lib/verdicts.js`),
  25 % du temps mêlée aux passe-partout, passe-partout si le thème n'a pas de bloc ; sujet grave → bloc grave (ADMIS) ;
  `cite_chef` 12 % quand il y a un lutin en chef ; jamais une des 40 dernières phrases. Annonces : `attente`,
  `nuit_magique`, `lutin_chef` (le pseudo est ajouté au sous-titre, pas à la voix). Le serveur n'appelle pas Claude
  quand la banque a une phrase (Claude ne peut pas être dit par cette voix) ; poste au village = moteur local.
  `voix_pere_noel=piper` dans `reglages.txt` = toujours Piper. Le lutin reste en Piper.
- Tous les thèmes de la banque sont produits par `analyser()` (test dans `tests/banque.test.js`) ; `salut` est en
  dernier pour ne pas masquer un vrai thème.
- Blocs 11-12 : trois phrases annoncent les mots-clés actuels de `mots_cles.json` (neige, renne, ho ho ho) ; si
  l'utilisateur change ces mots, ne plus tirer ces phrases.

## Ajouts du 14/12/2026 (« améliore tout »)
- **Père Noël** : visage visible (tête à y 1028), sourcils et mâchoire articulés ; `scene.expression()` par phase
  (soupçon, sourire, sévère) ; la bouche suit l'enveloppe RMS de la voix (`enveloppe()` dans `main.js`).
  Visiteur visible dans son véhicule, il fait coucou à l'arrivée. Ciel de jour en dégradé, lumière plus chaude.
- **Écarts de mise en page voulus** : sous-titre centré à y 1150 (au lieu de la valeur de la section 4) pour ne pas
  couvrir le visage du Père Noël ; toit du poste à 925 ; panneau des cadeaux (retiré le 15/12) bleu nuit plus opaque, icônes 66 px,
  compteurs 22 px ; pseudo limité à 286 px pour s'arrêter avant le panneau ; ordre du panneau : lutin en chef,
  avalanche, en tête, +5, +1.
- **File** : débordement → sort celui qui ne s'est pas manifesté depuis le plus longtemps ; place annoncée
  (`place` : au-delà de la 6ᵉ, une toutes les 1,5 s au plus ; toujours quand un cadeau fait avancer) ; heure de
  pointe (`heure_de_pointe`, hystérésis à 60 %) : temps d'attente × 0,75, pilule orange (« ⚡ HEURE DE POINTE » si
  personne au-delà des 6 visibles).
- **Mémoire** : `jour.json` → `visites` (n, refus) ; `visiteur.visite`, `visiteur.recidiviste` (déjà refoulé, jamais
  pour un sujet grave) ; autocollant sur la photo ; consigne à Claude « tu peux le reconnaître » (verdict inchangé).
- **Calendrier** : ruban alterné titre / « J-N AVANT NOËL » ; 24/12 de 18 h à 6 h : nuit permanente, feu d'artifice
  toutes les 4 min ; `?date=2026-12-24T19:30` pour tester.
- **Moments et clips** : `lib/moments.js` note dans `moments/<jour>/journal.jsonl` les messages envoyés à la page et
  un score par visiteur (récidiviste 2, habitué 1, Claude 1, mot-clé 1, cadeau 1, lutin en chef 2, avalanche 3, nuit
  magique 3 ; grave = jamais) ; copie les voix des moments ≥ 2 ; 60 Mo par jour, 14 jours. `scripts/clips.js`
  (`Faire les clips.bat`) rejoue chaque moment dans la page (`?video=1&clip=1`, sans la carte « @toi ? »), Edge ou
  Chrome sous Windows, ffmpeg-static, loudnorm −14 LUFS. Bannis exclus.
- **Régie** : part de refoulés ±10 (réécrit `reglages.txt` en gardant ses fins de ligne CRLF ; toutes les lignes
  `part_refus`), bannir / débannir (`bannis.txt`, id, @pseudo ou nom), état de la file. Messages `regie_etat`,
  actions `refus {valeur}`, `bannir {nom}`, `debannir {nom}`.
- **Essai TikTok** : `journal_tiktok=oui` → `journal_tiktok.jsonl` (événements bruts, 20 Mo, chaînes coupées à 300).
- **Lutin** : voix `jessica` +2,2 demi-tons et ≈ 20 % plus rapide (fréquence d'échantillonnage × 1,17 dans
  `voix_douane.py`) ; mesuré : F0 médiane 227 → 258 Hz.
- Dépendances facultatives (`optionalDependencies`) : `playwright-core`, `ffmpeg-static` (clips et découpe).

## Style graphique (15/12/2026, « je veux encore mieux pour le style graphique »)
- **Chaîne de rendu** (`scene3d.js`) : `EffectComposer` → `RenderPass` → `UnrealBloomPass` (540×960, force 0,5 le
  jour → 0,7 la nuit, rayon 0,55, seuil 1,0 : seuls les émissifs et les lampes brillent) → `OutputPass` (tone
  mapping `NeutralToneMapping`, exposition 1,0) → `ShaderPass` d'étalonnage (`ETALONNAGE` : ombres froides, hautes
  lumières chaudes, saturation 1,1, vignette, tramage ±0,5/255 contre les bandes). Cible HalfFloat 1080×1920 avec
  MSAA (`samples: 4`) ; l'antialiasing du contexte n'est demandé que sans post-traitement.
- **Post-traitement actif** si `qualite >= 1` et hors `?capture=vehicule` (`this.post`). `?qualite=basse` : rendu
  direct, comme avant.
- **Allègement automatique** : deux mesures < 24 i/s → `scene.alleger()` (composer libéré, ombres 1024) et message
  « Ordinateur lent : rendu 3D allégé (sans halo ni étalonnage) » au serveur. Pour une capture sur le WebGL logiciel
  du conteneur, ajouter `&qualite=normale` sinon l'allègement tombe au bout de ≈ 10 s.
- **Ciel** : quad plein écran dans la scène (shader `CIEL`), mélange `ciel.jpg` / `ciel_aurore.jpg` selon la nuit,
  l'aurore ondule. Le fond transparent du canevas ne sert plus qu'à `?capture=vehicule`.
- **Ombres** : `PCFSoftShadowMap` a disparu en r187 → `PCFShadowMap`, `shadow.radius = 3`, carte 2048, boîte ±24
  autour de (0, 0, −24). Tout le décor reçoit les ombres ; tout le projette sauf sol, route et montagnes.
- **Lumières** : une `PointLight` par lampadaire (`scene.json` → `lampes`, intensité 0,6 → 16 la nuit) ; lampe du
  poste devant le visage du Père Noël (1,2 → 3), sous le toit pour éviter la tache. Transition jour/nuit en temps
  (`1 − exp(−dt/0,55)`), indépendante du nombre d'images.
- **Fumées** : un seul `Points` (shader `FUMEE`), 18 particules par cheminée (`scene.json` → `cheminees`), brouillard
  appliqué ; cachées en capture véhicule.
- **Blender** (`construire_village.py`, option `--decor` = décor + `scene.json` + ciels seulement, ≈ 4 s) :
  - textures tuilables par bruit spectral (`bruit_periodique`), pavés Voronoi (`paves_voronoi`), cartes de normales
    tirées des hauteurs (`carte_normales`, exportées en `normalTexture`) ;
  - route enneigée 1024 px : ornières à l'écartement des roues (`ESSIEU`), chevrons de pneus, bourrelets, pas de
    bottes, pavés qui affleurent ; champ de neige 512 px ; couleurs en JPEG (fichier temporaire puis
    `bpy.data.images.load` + `pack`, sinon l'export repasse en PNG) ;
  - montagnes : deux chaînes à facettes (`chaine()`, enneigées au-dessus d'une altitude bruitée) à la place des
    cônes ; brouillard `brouillard_distances` [60, 1000] dans `scene.json` ;
  - ciels peints 1080×1920 : cumulus en grappes de bulles, cirrus, aurore à rayons irréguliers, étoiles.
  - sapins : graine stable `zlib.crc32(nom)` (l'ancien `hash()` changeait à chaque lancement de Python).
- **Interface** (`live.css`, `index.html`, mise en page inchangée au pixel) : passeport guilloché à bord pointillé,
  pilules et CTA brillants (reflet `::before`), panneau des cadeaux en verre bleu nuit (retiré le 15/12), ruban en dégradé avec plis et
  liseré doré (sapins SVG retirés).
- **Octets des GLB** : l'export glTF de Blender n'est pas identique d'un lancement à l'autre (même taille, md5
  différent) ; la géométrie, elle, est reproductible. Ne commiter que les GLB vraiment modifiés.
- **Test** : `navigateur` accepte pour `file-reste` la largeur de l'annonce de place (classe `place`, jusqu'à 308 px)
  car le rendu plus lent peut faire tomber la mesure dessus.
- Après toute retouche du décor : `node scripts/captures_secours.js` (secours 2D) puis vérifier les images.

## Panneau des cadeaux retiré, abonnement = +20 places (15/12/2026, demande de l'utilisateur)
- « Les cadeaux, t'as pas besoin de les mettre : je les mets directement dans LIVE Studio. » → plus de `#panneau` ni de
  message `panneau` ; les icônes des cadeaux TikTok ne sont plus récupérées. Les **effets** des cadeaux restent
  (file, avalanche, lutin en chef, Meilleur lutin, Les plus généreux) ; un cadeau fait jaillir des étincelles sur la
  pastille du donateur s'il est parmi les 6 affichés. Texte prêt pour LIVE Studio dans `DEPANNAGE.md`.
- Carte passeport : pseudo jusqu'à 540 px et raison sur 540 px (le panneau ne les coupe plus) ; tampon entier visible.
- **Abonnement** : `follow` → notification « … rejoint le village ! ❤ +20 places » et `file.cadeau(user, 'abonnement')`
  (+`places_abonnement` places, 20 par défaut, 0 = rien et ligne cachée ; jeton 10 min si la personne n'a pas encore
  commenté). Une seule fois par personne et par jour (`jour.json` → `abonnes`), jamais pour un banni, verdict jamais
  touché (testé). Démo : 60 % des abonnés sont pris loin dans la file pour qu'on les voie avancer.
- Ligne `#abo` « ❤ SI TU T'ABONNES : +20 PLACES DANS LA FILE » sous le bouton jaune (220, 1497, 640, 42) ;
  « Les plus généreux » descend de 1500 à 1556.
- File en pilules : colonne à x 510 ± 8 (au lieu de 456 ± 10), pilules ≤ 206 px (la suivante ≤ 244 px) pour ne plus
  mordre sur le cadre Meilleur lutin (bord x 393) ni sur la carte Lutin en chef (x 624).
- `cloche()` (sons) : plus de partiel au-dessus de 0,45 × fréquence d'échantillonnage (avertissement Web Audio à 23,5 kHz).

## Références HUSS / ALLÔ DOUDOU, voix reçue, rendu 3D « figurine » (15/12/2026)
Demande : « Quand quelqu'un met HUSS ou Allô Doudou, mets les mêmes sound effects et les mêmes animations [que les
deux lives de référence]. Améliore grandement le design, vraiment des beaux rendus 3D. Je t'ai donné la voix. »
- Références mesurées (images non versionnées) : live B = la raison lue mot par mot contient « huss huss » ; ~0,5 s
  après l'affichage du mot, gros texte blanc cerné « HUSS HUSS HUSS ! » qui claque, mégaphone, le douanier secoue,
  le visiteur danse, ~3 s, attaques sonores espacées de 0,2 à 0,3 s. « Allô doudou » n'apparaît que dans le chat :
  effet imaginé dans le même esprit. Live A : un refus gèle le visiteur dans un glaçon → variante « AU FRIGO ».
  Mécanique et rythme reproduits ; textes, sons (synthèse Web Audio : `sons.huss/allo/gel`) et dessins originaux.
- `mots_cles.json` : effets `huss` (motif `/ hu+s{2,} /`) et `allo` (`/ al+o+ doudou/`), 10 s d'attente ;
  `lib/cadeaux.js` les accepte. Page : `cri(nom)` (`#cri`, `CRIS` dans main.js) + `scene.jouerGeste('huss'|'allo')` +
  `scene.feteVisiteur()`. À la lecture : `crisDansRaison()` (délai = rang du mot × 40 ms + 450 ms), sauf si le même
  pseudo l'a déjà déclenché dans les 20 s. Démo : deux commentaires à 11 s et 17 s.
- Refus : `aleaGel(jid) < 0,34` (tirage stable) → `scene.glacon()` (boîte arrondie translucide sur le visiteur),
  `sons.gel()`, `cri('gel')`, 750 ms d'arrêt avant le demi-tour. Jamais pour un sujet grave.
- Voix : un seul fichier de 242 s (blocs 01-16 enchaînés). Transcrit (faster-whisper small, local), aligné sur
  les 75 phrases attendues (91 %), coupé en `recus/01..16.mp3` (ignorés par git), puis la chaîne habituelle.
  Le fichier finissait par une phrase en trop (238,1-242 s, « Moi je signe immédiatement. Abonne-toi… »,
  entendue par deux transcriptions) : bloc 16 coupé à 238,0 s. `verification.json` : 75/75, 0 à revoir.
  L'alerte « 05-1, 05-2 pas entendues » de l'alignement par bloc était fausse (phrases entendues à 100 % une fois
  découpées) : levée dans `index.json`. Les tests serveur utilisent une banque vide (moteur local testé à part).
- 3D : `arrondir()` (subdivision appliquée à l'export : personnages niveau 2, carrosseries 1, sphères et accessoires
  exclus ; véhicule ≈ 22 k triangles, Père Noël ≈ 41 k), yeux « figurine » (blanc, pupille vernie, deux reflets ;
  le nœud `yeux` reste celui du clignement), matériaux vernis (clearcoat) / satinés (sheen) exportés en glTF,
  `RoomEnvironment` seulement sur les matériaux vernis (sur toute la scène, tout devenait blanc), lumière de contour
  froide derrière le poste. Test navigateur : pastilles triées par hauteur avant comparaison.

## Extraits HUSS / ALLÔ DOUDOU fournis par l'utilisateur (15/12/2026)
« Tiens les sons huss et allo doudou, garde juste le huss huss dans la deuxième vidéo avec le allo doudou. »
- Vidéo 2 (danse) : intro parlée 0-2 s, « huss huss… » 2,0-7,5 s, jingle TikTok à 8,1 s → `huss.mp3` = 1,95-4,80 s.
  Vidéo 1 (morceau de rap) : « allô doudou » ×3 de 0 à 2,46 s, puis d'autres paroles → `allo_doudou.mp3` = 0,15-2,62 s.
  Fondus 20 ms / 180 ms, −16 LUFS (gain mesuré, pas `loudnorm`), crête ≤ −1,4 dBFS. Vérifié par transcription
  (Whisper n'entend que « huss » / « allô doudou » dans les extraits) et par un rendu hors ligne de la page.
- Piège rencontré : `-ss/-to` APRÈS `-i` avec `afade=…:st=` → le fondu est placé sur la ligne de temps d'origine et
  rend la fin de l'extrait muette. Mettre `-ss/-to` avant `-i`.
- `sons.js` : `EXTRAITS`, `prechargerExtraits()` (attendu par `rendreJournal`), `jouerExtrait()` sur le bus des
  bruitages (+4 dB) ; repli sur la synthèse si le fichier manque. `CRIS.*.temps` cale chaque mot affiché sur l'extrait ;
  gestes HUSS au tempo de l'extrait (143 bpm). Ces sons appartiennent à leurs auteurs : choix de l'utilisateur.

## Limites connues
- Bouche : ouverture au rythme de l'énergie de la voix, pas de vraie synchronisation des syllabes.
- Voix Piper correcte mais synthétique.
- Halo et étalonnage coûtent des images par seconde (coût non mesuré sur une vraie carte graphique, seulement sur le
  WebGL logiciel du conteneur) : sur un PC trop lent, l'allègement automatique les retire.
- Pas de Windows ici : `.bat` en ASCII + CRLF, calqué sur celui du Père Noël, non lancé.
- Vraie connexion TikTok non testable ici (pas de live) ; le code suit les événements de la version installée
  (`chat`, `gift` avec `repeatEnd`, `like` avec total, `follow`). Demander un `journal_tiktok.jsonl` d'un live d'essai.
- `Faire les clips.bat` non lancé sous Windows (Edge par le canal `msedge` de Playwright).

## Restriction TikTok « intégrité et authenticité » (16/12)
- L'utilisateur a eu « Visibilité du LIVE restreinte ». Cause exacte inconnue (TikTok ne la donne pas).
- Fait : régie `demo` refusée hors `--demo` (pas de faux visiteurs en vrai live) ; `places_abonnement` = 0 par défaut
  (récompense contre abonnement = risque d'engagement « acheté ») ; mention `#mention-ia` en bas de l'écran (y 1750).
  Les tests forcent `reglagesForces: { placesAbo: 20 }` pour garder la couverture du bonus.
- Guide utilisateur + texte de contestation : `EVITER_LA_RESTRICTION.md`. Il s'agit de rendre le live honnête, jamais
  de contourner la détection de TikTok.
