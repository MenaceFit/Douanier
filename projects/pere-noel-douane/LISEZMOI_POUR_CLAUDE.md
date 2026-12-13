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
| `public/js/scene3d.js` | Three.js r187 (servi depuis `node_modules` sous `/vendor/three/`) : village, barrière, Père Noël animé, véhicules, renne, nuit magique |
| `public/js/ui.js` | carte passeport, file en pilules, panneau des cadeaux, compteurs, sous-titres, mesures `__layout()` |
| `public/js/sons.js` | SFX synthétisés (Web Audio), bus voix / SFX −6 dB / musique baissée de 10 dB sous les voix, compresseur + limiteur ; `JournalSons` + rendu hors ligne pour la vidéo |
| `public/js/effets2d.js`, `tampon.js`, `horloge.js` | neige, confettis, avalanche, feux d'artifice ; tampon dessiné au canevas (creux, double cadre, grunge) ; horloge (temps réel ou virtuel) |
| `public/regie.html` | petite régie `/regie` (pause, suivant, musique, démo), protégée par la même clé que la page quand on passe par Internet |
| `blender/construire_village.py` | construit tout le village dans Blender (script reproductible) et exporte `public/assets/3d/*.glb`, `scene.json`, les ciels |
| `scripts/captures_secours.js` | rend `decor_fixe.png` et `sprite_vehicule.png` (secours sans WebGL) depuis la vraie scène |
| `scripts/composer_musique.py` | compose la musique originale (`public/assets/audio/musique_village.{ogg,mp3,json}`) |
| `scripts/installer_voix.js` | télécharge la voix depuis Hugging Face (rhasspy/piper-voices), empreintes SHA-256 vérifiées |
| `scripts/video_demo.js` | vidéo de démonstration (voir plus bas) |

## Protocole page ↔ serveur (JSON, champ `type`)
- serveur → page : `etat` (tout l'état à la connexion), `visiteur` `{jid, num, pseudo, avatar, raison, poste,
  verdict, replique, chute, grave, voix_raison, voix_pn, vehicule, teinte, variante, compteurs}`, `file` (6 visibles
  + total), `compteurs`, `likes`, `role`, `meilleur`, `top`, `panneau`, `notif`, `effet` (`cadeau`, `avalanche`,
  `nuit_magique`, `mot_cle`), `parle` (phrases d'attente et annonces), `passer`, `etat_pause`, `radio`,
  `musique_bascule`.
- page → serveur : `pret` (page chargée), `fini {jid}` (cycle terminé : le serveur envoie le visiteur suivant, déjà
  préparé), `ecran` (taille : le serveur prévient si ce n'est pas du 1080×1920), `perf` (images/s), `erreur`,
  `regie {action: pause|suivant|musique|demo}`, `radio`.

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

## Musique (demande de l'utilisateur : « je veux la même musique »)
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
d'erreur console, secours sans WebGL ; ignoré si Playwright est absent).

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

## Voix ElevenLabs du Père Noël (en cours, 13/12/2026)
L'utilisateur enregistre lui-même la voix du Père Noël avec ElevenLabs (Eleven v3, balises d'émotion en anglais
entre crochets). Rien n'est dépensé par Claude.
- `voix_elevenlabs/repliques.json` : source de vérité. 56 blocs, 275 phrases. Un bloc = un fichier `NN.mp3`
  (`theme` × `verdict`). Chaque phrase : `id` (`NN-k`), `emotion`, `texte_elevenlabs` (avec balise),
  `sous_titre` (sans balise), `replique` + `chute` (une des 4 chutes du verdict) pour les blocs ADMIS/REFOULÉ.
- `voix_elevenlabs/REPLIQUES_A_ENREGISTRER.txt` : le même contenu, prêt à copier (CRLF pour le Bloc-notes).
  Priorité 1 (blocs 01-16) : passe-partout, grave, attente, nuit magique, lutin en chef ; priorité 2 (17-56) :
  un bloc ADMIS + un bloc REFOULÉ par thème.
- Thèmes de la banque = thèmes de `lib/verdicts.js`, plus `salut` (bonjour, coucou, salut… aujourd'hui dans `voir`) :
  à l'intégration, sortir ces mots de `voir` dans un thème `salut`.
- Intégration prévue quand les fichiers arrivent : découper chaque `NN.mp3` en phrases (les N−1 plus longs
  silences, contrôle des durées attendues ; en cas de doute, alignement par reconnaissance vocale locale),
  `voix_elevenlabs/audio/NN-k.wav`, mesurer (durée, LUFS) ; le serveur choisit une phrase enregistrée du bon
  thème et du bon verdict (sinon passe-partout), sans répéter les dernières ; sous-titre = `replique` + `chute` ;
  attente et annonces depuis les blocs 11-15. Le lutin qui lit le commentaire reste en Piper. Quand des
  enregistrements existent, la réplique de Claude ne peut pas être dite par cette voix : on garde la banque.
- Blocs 11-12 : trois phrases annoncent les mots-clés actuels de `mots_cles.json` (neige, renne, ho ho ho) ; si
  l'utilisateur change ces mots, ne plus tirer ces phrases.

## Limites connues
- Pas de bouche synchronisée : le Père Noël respire, cligne, fait des gestes (tampon, pouce, non, danse, coucou).
- Voix Piper correcte mais synthétique.
- Pas de Windows ici : `.bat` en ASCII + CRLF, calqué sur celui du Père Noël, non lancé.
- Vraie connexion TikTok non testable ici (pas de live) ; le code suit les événements de la version installée
  (`chat`, `gift` avec `repeatEnd`, `like` avec total, `follow`).
