@echo off
REM Remplit la blockchain locale avec les 4 roles et des produits de demonstration
REM Lancer start-local.bat avant
cd /d "%~dp0backend"
call npm run demo
pause
