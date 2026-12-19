@echo off
rem ===========================================================================
rem  Kunai Pixel : installe les dependances puis lance le live.
rem  A placer dans le dossier du projet (a cote de server.js), puis double-clic.
rem  1er lancement : verifie Node.js (18 ou plus), installe les modules npm,
rem  demande ton pseudo TikTok. Lancements suivants : demarre directement.
rem ===========================================================================
setlocal
title Kunai Pixel - installation et lancement
cd /d "%~dp0"
echo.
echo  ==============================================================
echo    KUNAI PIXEL - installation et lancement
echo  ==============================================================
echo.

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

rem ---------- 2) modules npm (tiktok-live-connector, ws, three)
:npm
if not exist "node_modules\tiktok-live-connector\package.json" goto :npm_installer
if not exist "node_modules\ws\package.json" goto :npm_installer
if not exist "node_modules\three\package.json" goto :npm_installer
echo  [OK] Dependances Node deja installees
goto :pseudo
:npm_installer
echo  ... installation des dependances npm : 1 a 2 minutes ...
if exist "package-lock.json" call npm ci --no-audit --no-fund --omit=optional
if not exist "node_modules\tiktok-live-connector\package.json" call npm install --no-audit --no-fund --omit=optional
if not exist "node_modules\tiktok-live-connector\package.json" goto :npm_echec
if not exist "node_modules\ws\package.json" goto :npm_echec
if not exist "node_modules\three\package.json" goto :npm_echec
echo  [OK] Dependances Node installees
goto :pseudo
:npm_echec
echo  [X] Echec de l'installation des dependances npm.
echo      Verifie ta connexion Internet, puis relance ce fichier.
goto :fin_erreur

rem ---------- 3) ton pseudo TikTok (garde dans pseudo_tiktok.txt ; supprime ce fichier pour en changer)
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

rem ---------- 4) le serveur ne tourne pas deja ?
node -e "require('net').connect(8766,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))" >nul 2>&1
if errorlevel 1 goto :lien
echo.
echo  [!] Le port 8766 est deja utilise : Kunai Pixel tourne peut-etre deja.
echo      Ferme sa fenetre "serveur", puis relance ce fichier.
goto :fin_erreur

rem ---------- 5) adresse de la page pour LIVE Studio : lien https Cloudflare ou adresse locale (dernier choix garde)
:lien
if not exist "musique" mkdir "musique"
set "LIEN_CHOIX=1"
if exist "lien_choix.txt" set /p LIEN_CHOIX=<"lien_choix.txt"
if not "%LIEN_CHOIX%"=="2" set "LIEN_CHOIX=1"
echo.
echo   Adresse de la page pour la source "Lien" de LIVE Studio :
echo   [1] Lien https Cloudflare - gratuit, copie tout seul ; s'il echoue, l'adresse locale est donnee a la place
echo   [2] Adresse locale http://localtest.me:8766
choice /c 12 /n /t 15 /d %LIEN_CHOIX% /m "  Ton choix : 1 ou 2 (le dernier choix tout seul dans 15 s) : "
if errorlevel 2 (set "LIEN_CHOIX=2") else (set "LIEN_CHOIX=1")
>"lien_choix.txt" echo %LIEN_CHOIX%
if "%LIEN_CHOIX%"=="1" echo  [OK] Lien https Cloudflare : il s'affichera dans la fenetre "Kunai Pixel - lien https"
if "%LIEN_CHOIX%"=="2" echo  [OK] Adresse locale http://localtest.me:8766
if exist "lien_live.txt" del /q "lien_live.txt"

rem ---------- 6) lancement
echo.
echo   [1] Lancer le live TikTok de @%TT_USER%
echo   [2] Tester sans live : mode demo, s'ouvre dans le navigateur
choice /c 12 /n /t 15 /d 1 /m "  Ton choix : 1 ou 2 (1 tout seul dans 15 s) : "
if errorlevel 2 goto :demo

:live
if "%LIEN_CHOIX%"=="1" start "Kunai Pixel - lien https" cmd /k node lien.js
start "Kunai Pixel - serveur" cmd /k "for /l %%i in (0,0,1) do (node server.js & echo. & echo  [!] Serveur arrete - redemarrage dans 5 s - ferme cette fenetre pour tout arreter & timeout /t 5 /nobreak >nul)"
echo.
echo  Le serveur demarre dans la fenetre "Kunai Pixel - serveur".
echo  Page de regie (musiques MP3, pause, vitesse) : http://localhost:8766/regie
echo  Elle s'ouvre dans ton navigateur ; ne la mets PAS dans LIVE Studio.
timeout /t 4 /nobreak >nul
start "" "http://localhost:8766/regie"
echo.
echo  Dans TikTok LIVE Studio :
echo    1. Ajouter une source : Lien
if "%LIEN_CHOIX%"=="1" (
  echo    2. Adresse : le lien https de la fenetre "Kunai Pixel - lien https"
  echo       ^(deja copie : fais Ctrl+V^). Il change a chaque lancement : recolle-le a chaque live.
  echo       Si la fenetre dit que Cloudflare a echoue : colle l'adresse locale qu'elle donne ^(deja copiee^).
) else (
  echo    2. Adresse : http://localtest.me:8766   ^(si LIVE Studio ne l'affiche pas : http://localhost:8766^)
)
echo    3. Clic droit sur la source, Proprietes : Resolution personnalisee 1080 x 1920
echo       puis clic droit : Ajuster a l'ecran (PAS "Remplir l'ecran" : image floue)
echo    4. Demarre ton live : la page s'y connecte toute seule.
echo    5. Son : active le son de la source Lien (kunai, explosion, musique).
echo    6. Cadre en bas a gauche : Mochi, la mascotte, y vit. Ta source Camera peut se poser dessus.
echo       Mochi ne compte pas comme toi : montre-toi ou parle, TikTok restreint sinon.
echo.
echo  La fenetre "Kunai Pixel - serveur" affiche une ligne [TOUR] par photo decoupee.
echo  Tailles, vitesse, musique : page de regie ou reglages.txt (relu tout seul). Aide : DEPANNAGE.md
echo.
echo  Pour tout arreter : ferme les fenetres "Kunai Pixel - serveur" et "Kunai Pixel - lien https".
goto :fin

:demo
if "%LIEN_CHOIX%"=="1" start "Kunai Pixel - lien https" cmd /k node lien.js
start "Kunai Pixel - demo" cmd /k node server.js --demo
timeout /t 3 /nobreak >nul
start "" "http://localhost:8766"
echo.
echo  Mode demo : faux spectateurs, rien n'est envoye sur TikTok.
echo  Clique une fois dans la page pour entendre le son : le navigateur l'exige.
echo  Pour arreter : ferme la fenetre "Kunai Pixel - demo".
goto :fin

:mauvais_dossier
echo  [X] Ce fichier doit etre dans le dossier du projet, a cote de server.js.
echo      Dezippe d'abord le projet, puis double-clique sur ce fichier
echo      dans le dossier "kunai-pixel".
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
