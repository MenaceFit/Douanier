@echo off
rem ===========================================================================
rem  Le Poste-Frontiere du Pere Noel : installe les dependances puis lance le live.
rem  A placer dans le dossier du projet (a cote de server.js), puis double-clic.
rem  1er lancement : verifie Node.js (18 ou plus), installe les modules npm,
rem  installe la voix (Python + piper-tts + voix francaise, 77 Mo), demande ton
rem  pseudo TikTok. Lancements suivants : demarre directement.
rem ===========================================================================
setlocal
title Poste-Frontiere du Pere Noel - installation et lancement
cd /d "%~dp0"
echo.
echo  ==============================================================
echo    LE POSTE-FRONTIERE DU PERE NOEL - installation et lancement
echo  ==============================================================
echo.

rem ---------- 0) bon dossier ?
if not exist "server.js" goto :mauvais_dossier
if not exist "public\index.html" goto :mauvais_dossier

rem ---------- 1) Node.js 18 ou plus
where node >nul 2>&1
if errorlevel 1 goto :pas_de_node
node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)" >nul 2>&1
if errorlevel 1 goto :node_trop_vieux
for /f "delims=" %%v in ('node -v') do echo  [OK] Node.js %%v
goto :npm

:node_trop_vieux
echo  [!] Node.js est trop ancien : il faut la version 18 ou plus.
goto :installer_node
:pas_de_node
echo  [!] Node.js n'est pas installe.
:installer_node
where winget >nul 2>&1
if errorlevel 1 goto :node_manuel
choice /c ON /n /m "     L'installer maintenant (version LTS) ? O = oui, N = non : "
if errorlevel 2 goto :node_manuel
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
echo.
echo  Node.js est installe. FERME cette fenetre puis relance ce fichier :
echo  Windows doit d'abord recharger le chemin de Node.js.
goto :fin_pause
:node_manuel
echo      Installe "Node.js LTS" depuis https://nodejs.org puis relance ce fichier.
start "" "https://nodejs.org/fr/download"
goto :fin_erreur

rem ---------- 2) modules npm (tiktok-live-connector, ws, three, SDK Claude, zod)
:npm
if not exist "node_modules\tiktok-live-connector\package.json" goto :npm_installer
if not exist "node_modules\ws\package.json" goto :npm_installer
if not exist "node_modules\three\package.json" goto :npm_installer
if not exist "node_modules\@anthropic-ai\sdk\package.json" goto :npm_installer
if not exist "node_modules\zod\package.json" goto :npm_installer
echo  [OK] Dependances Node deja installees
goto :python
:npm_installer
echo  ... installation des dependances npm : 1 a 2 minutes ...
if exist "package-lock.json" call npm ci --no-audit --no-fund
if not exist "node_modules\tiktok-live-connector\package.json" call npm install --no-audit --no-fund
if not exist "node_modules\tiktok-live-connector\package.json" goto :npm_echec
if not exist "node_modules\ws\package.json" goto :npm_echec
if not exist "node_modules\three\package.json" goto :npm_echec
if not exist "node_modules\@anthropic-ai\sdk\package.json" goto :npm_echec
echo  [OK] Dependances Node installees
goto :python
:npm_echec
echo  [X] Echec de l'installation des dependances npm.
echo      Verifie ta connexion Internet, puis relance ce fichier.
goto :fin_erreur

rem ---------- 3) voix du lutin et du Pere Noel : Python + piper-tts + voix francaise (sinon : texte seulement)
:python
set "PYEXE="
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 set "PYEXE=py -3"
if defined PYEXE goto :piper
python -c "import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)" >nul 2>&1
if not errorlevel 1 set "PYEXE=python"
if defined PYEXE goto :piper
echo  [!] Python n'est pas installe : il faut Python pour les VOIX du poste.
where winget >nul 2>&1
if errorlevel 1 goto :python_manuel
choice /c ON /n /m "     L'installer maintenant (Python 3.12) ? O = oui, N = non : live sans voix : "
if errorlevel 2 goto :sans_voix
winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements
echo.
echo  Python est installe. FERME cette fenetre puis relance ce fichier :
echo  Windows doit d'abord recharger le chemin de Python.
goto :fin_pause
:python_manuel
echo      Pour les voix : installe Python 3.12 depuis https://www.python.org
echo      en cochant "Add python.exe to PATH", puis relance ce fichier.
:sans_voix
echo  [i] Les repliques s'afficheront en sous-titres, sans etre dites a voix haute.
set "SANS_VOIX=1"
goto :claude
:piper
%PYEXE% -c "import piper" >nul 2>&1
if not errorlevel 1 goto :piper_ok
echo  ... installation du moteur de voix piper-tts : 1 a 3 minutes ...
%PYEXE% -m pip install --user --quiet --disable-pip-version-check piper-tts
%PYEXE% -c "import piper" >nul 2>&1
if errorlevel 1 goto :piper_ko
:piper_ok
echo  [OK] Python + moteur de voix piper
node scripts\installer_voix.js
if errorlevel 1 set "SANS_VOIX=1"
goto :claude
:piper_ko
echo  [i] piper-tts n'a pas pu s'installer : live sans voix. Voir DEPANNAGE.md
set "SANS_VOIX=1"

rem ---------- 4) repliques ecrites par Claude (facultatif : cle dans cle_claude.txt, sinon moteur local gratuit)
:claude
if exist "cle_claude.txt" goto :claude_test
>"cle_claude.txt" echo # FACULTATIF. Cle API Claude : repliques plus droles et variees, environ 1 centime par visiteur.
>>"cle_claude.txt" echo # Colle ta cle, elle commence par sk-ant-, sur la ligne en dessous, enregistre, puis relance le live.
>>"cle_claude.txt" echo # Sans cle, le moteur local gratuit ecrit les repliques. Ne montre et ne partage jamais ce fichier.
:claude_test
node -e "const k=require('./lib/claude.js').lireCle(require('fs').readFileSync('cle_claude.txt','utf8'));process.exit(k||process.env.ANTHROPIC_API_KEY?0:1)" >nul 2>&1
if errorlevel 1 goto :claude_non
echo  [OK] Repliques ecrites par Claude : cle trouvee
goto :pseudo
:claude_non
echo  [i] Pas de cle Claude : repliques du moteur local, gratuit. Facultatif : cle_claude.txt

rem ---------- 5) ton pseudo TikTok (garde dans pseudo_tiktok.txt ; supprime ce fichier pour en changer)
:pseudo
set "TT_USER="
if exist "pseudo_tiktok.txt" set /p TT_USER=<"pseudo_tiktok.txt"
if defined TT_USER goto :pseudo_lu
echo.
set /p "TT_USER=  Ton pseudo TikTok, sans le @ : "
if not defined TT_USER goto :pseudo
if "%TT_USER%"=="TON_PSEUDO_TIKTOK" goto :pseudo
>"pseudo_tiktok.txt" echo %TT_USER%
:pseudo_lu
if "%TT_USER:~0,1%"=="@" set "TT_USER=%TT_USER:~1%"
echo  [OK] Compte TikTok : @%TT_USER%

rem ---------- 6) le serveur ne tourne pas deja ?
node -e "require('net').connect(8765,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))" >nul 2>&1
if errorlevel 1 goto :musique
echo.
echo  [!] Le port 8765 est deja utilise : un autre live tourne peut-etre deja
echo      (Poste-Frontiere, Pere Noel, Peintre...). Ferme sa fenetre "serveur", puis relance ce fichier.
goto :fin_erreur

rem ---------- 7) musique : musique de fond du poste (ou tes morceaux du dossier musique), ou rien (dernier choix garde)
:musique
if not exist "musique" mkdir "musique"
set "RADIO_CHOIX=1"
if exist "radio_choix.txt" set /p RADIO_CHOIX=<"radio_choix.txt"
if not "%RADIO_CHOIX%"=="2" set "RADIO_CHOIX=1"
set "NB_MUS=0"
for %%F in ("musique\*.mp3" "musique\*.m4a" "musique\*.aac" "musique\*.ogg" "musique\*.opus" "musique\*.wav" "musique\*.flac") do set /a NB_MUS+=1
echo.
echo   Musique du live (son seul, aucun clip a l'ecran) :
if "%NB_MUS%"=="0" echo   [1] Musique : la musique de fond du poste, en boucle
if not "%NB_MUS%"=="0" echo   [1] Musique : tes morceaux du dossier musique - %NB_MUS% fichier(s)
echo   [2] Pas de musique
choice /c 12 /n /t 15 /d %RADIO_CHOIX% /m "  Ton choix : 1 ou 2 (le dernier choix tout seul dans 15 s) : "
if errorlevel 2 (set "RADIO_CHOIX=2") else (set "RADIO_CHOIX=1")
>"radio_choix.txt" echo %RADIO_CHOIX%
set "RADIO="
if "%RADIO_CHOIX%"=="2" set "RADIO=non"
if "%RADIO_CHOIX%"=="2" echo  [OK] Pas de musique
if "%RADIO_CHOIX%"=="1" if "%NB_MUS%"=="0" echo  [OK] Musique de fond du poste, en boucle. Tes propres MP3 : dossier musique, voir musique\LISEZ-MOI.txt
if "%RADIO_CHOIX%"=="1" if not "%NB_MUS%"=="0" echo  [OK] Musique : %NB_MUS% morceaux en aleatoire et en boucle. [!] Musique protegee : TikTok peut couper le son ou restreindre le live ; si ca arrive, relance avec le choix 2 ou vide le dossier musique.

rem ---------- 7b) adresse de la page pour LIVE Studio : lien https Cloudflare ou adresse locale (dernier choix garde)
set "LIEN_CHOIX=1"
if exist "lien_choix.txt" set /p LIEN_CHOIX=<"lien_choix.txt"
if not "%LIEN_CHOIX%"=="2" set "LIEN_CHOIX=1"
echo.
echo   Adresse de la page pour la source "Lien" de LIVE Studio :
echo   [1] Lien https Cloudflare - gratuit, copie tout seul ; s'il echoue, l'adresse locale est donnee a la place
echo   [2] Adresse locale http://localtest.me:8765
choice /c 12 /n /t 15 /d %LIEN_CHOIX% /m "  Ton choix : 1 ou 2 (le dernier choix tout seul dans 15 s) : "
if errorlevel 2 (set "LIEN_CHOIX=2") else (set "LIEN_CHOIX=1")
>"lien_choix.txt" echo %LIEN_CHOIX%
if "%LIEN_CHOIX%"=="1" echo  [OK] Lien https Cloudflare : il s'affichera dans la fenetre "Poste-Frontiere - lien https"
if "%LIEN_CHOIX%"=="2" echo  [OK] Adresse locale http://localtest.me:8765
if exist "lien_live.txt" del /q "lien_live.txt"

rem ---------- 8) lancement
echo.
echo   [1] Lancer le live TikTok de @%TT_USER%
echo   [2] Tester sans live : mode demo, s'ouvre dans le navigateur
choice /c 12 /n /t 15 /d 1 /m "  Ton choix : 1 ou 2 (1 tout seul dans 15 s) : "
if errorlevel 2 goto :demo

:live
rem  serveur relance tout seul s'il s'arrete (plantage, coupure) : la page se reconnecte d'elle-meme
if "%LIEN_CHOIX%"=="1" start "Poste-Frontiere - lien https" cmd /k node lien.js
start "Poste-Frontiere - serveur" cmd /k "for /l %%i in (0,0,1) do (node server.js & echo. & echo  [!] Serveur arrete - redemarrage dans 5 s - ferme cette fenetre pour tout arreter & timeout /t 5 /nobreak >nul)"
echo.
echo  Le serveur demarre dans la fenetre "Poste-Frontiere - serveur".
echo.
echo  Dans TikTok LIVE Studio :
echo    1. Ajouter une source : Lien
if "%LIEN_CHOIX%"=="1" (
  echo    2. Adresse : le lien https de la fenetre "Poste-Frontiere - lien https"
  echo       ^(deja copie : fais Ctrl+V^). Il change a chaque lancement : recolle-le a chaque live.
  echo       Si la fenetre dit que Cloudflare a echoue : colle l'adresse locale qu'elle donne ^(deja copiee^).
) else (
  echo    2. Adresse : http://localtest.me:8765   ^(si LIVE Studio ne l'affiche pas : http://localhost:8765^)
)
echo    3. Clic droit sur la source, Proprietes : Resolution personnalisee 1080 x 1920
echo       puis clic droit : Ajuster a l'ecran (PAS "Remplir l'ecran" : image floue)
echo    4. Demarre ton live : le poste s'y connecte tout seul (nouvel essai toutes les 20 s).
echo    5. Son : active le son de la source Lien (voix, tampons, barriere, musique).
echo    Titre du live conseille : "Le Pere Noel garde la frontiere : ADMIS ou REFOULE ?"
echo.
echo  La fenetre "Poste-Frontiere - serveur" te dit tout :
echo    - "CONNECTE au live" puis une ligne [DEMANDE] et une ligne [VISITEUR] par personne ;
echo    - "Ecran connecte : 1080x1920 ... image nette" si le cadrage est bon.
echo  Reglages pendant le live (%% de refoules, voix, Claude, likes...) : reglages.txt. Aide : DEPANNAGE.md
echo.
echo  Pour tout arreter : ferme les fenetres "Poste-Frontiere - serveur" et "Poste-Frontiere - lien https".
goto :fin

:demo
if "%LIEN_CHOIX%"=="1" start "Poste-Frontiere - lien https" cmd /k node lien.js
start "Poste-Frontiere - demo" cmd /k node server.js --demo
timeout /t 3 /nobreak >nul
start "" "http://localhost:8765"
echo.
echo  Mode demo : faux visiteurs, faux abonnes, faux cadeaux ; rien n'est envoye sur TikTok.
echo  Clique une fois dans la page pour entendre le son : le navigateur l'exige.
if "%LIEN_CHOIX%"=="1" echo  Le lien https de test est dans la fenetre "Poste-Frontiere - lien https".
echo  Pour arreter : ferme la fenetre "Poste-Frontiere - demo".
goto :fin

:mauvais_dossier
echo  [X] Ce fichier doit etre dans le dossier du projet, a cote de server.js.
echo      Dezippe d'abord le projet, puis double-clique sur ce fichier
echo      dans le dossier "pere-noel-douane".
goto :fin_erreur

:fin
echo.
echo  Tu peux fermer cette fenetre.
timeout /t 30 >nul
exit /b 0
:fin_pause
echo.
pause
exit /b 0
:fin_erreur
echo.
pause
exit /b 1
