@echo off
rem ===========================================================================
rem  Le Poste-Frontiere du Pere Noel : clips des moments forts du dernier live.
rem  A lancer APRES le live (pas pendant : le PC travaille fort quelques minutes).
rem  Les clips (MP4 vertical 1080x1920, 30 images/s, son a -14 LUFS) arrivent
rem  dans le dossier "clips". Moments forts : RECIDIVISTE, avalanche, nuit
rem  magique, nouveau lutin en chef... Jamais un sujet grave, jamais un banni.
rem  Il faut Microsoft Edge (deja dans Windows) : le montage le pilote seul.
rem ===========================================================================
setlocal
title Poste-Frontiere du Pere Noel - clips des moments forts
cd /d "%~dp0"
echo.
echo  ==============================================================
echo    LE POSTE-FRONTIERE DU PERE NOEL - clips des moments forts
echo  ==============================================================
echo.
if not exist "server.js" goto :mauvais_dossier
where node >nul 2>&1
if errorlevel 1 goto :pas_de_node
if not exist "node_modules\ws\package.json" goto :pas_installe
if not exist "node_modules\playwright-core\package.json" goto :outils
if not exist "node_modules\ffmpeg-static\package.json" goto :outils
goto :clips

:outils
echo  ... installation des outils de montage (pilote d'Edge, ffmpeg) : 1 a 2 minutes ...
call npm install --no-audit --no-fund
if not exist "node_modules\playwright-core\package.json" goto :echec_outils

:clips
set NB=
set /p NB=" Combien de clips ? (Entree = 5) : "
if "%NB%"=="" set NB=5
echo.
node scripts\clips.js --nombre %NB%
if errorlevel 1 goto :echec
if exist "clips" start "" explorer "clips"
echo.
echo  Relis chaque clip avant de le poster : on y voit les pseudos des spectateurs.
echo.
pause
exit /b 0

:echec
echo.
echo  [X] Pas de clip. Lis le message au-dessus (et DEPANNAGE.md, partie "Clips").
echo.
pause
exit /b 1

:echec_outils
echo.
echo  [X] Les outils de montage ne se sont pas installes (connexion Internet ?).
echo      Relance ce fichier plus tard.
echo.
pause
exit /b 1

:pas_installe
echo  [X] Le live n'est pas encore installe : lance d'abord "Installer et lancer le live.bat".
echo.
pause
exit /b 1

:pas_de_node
echo  [X] Node.js n'est pas installe : lance d'abord "Installer et lancer le live.bat".
echo.
pause
exit /b 1

:mauvais_dossier
echo  [X] Ce fichier doit etre dans le dossier du projet, a cote de server.js.
echo.
pause
exit /b 1
