@echo off
REM Simule un capteur IoT : une temperature toutes les 5 secondes (Ctrl+C pour arreter)
REM Lancer start-local.bat puis demo-local.bat avant
cd /d "%~dp0backend"
call npm run iot
pause
