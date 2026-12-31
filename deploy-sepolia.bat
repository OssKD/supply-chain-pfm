@echo off
REM Deploie le contrat sur le reseau de test public Sepolia (voir SEPOLIA.md)
cd /d "%~dp0backend"
if not exist node_modules call npm install
call npx hardhat vars get SEPOLIA_PRIVATE_KEY >nul 2>nul
if not errorlevel 1 goto deploy
echo.
echo Colle la cle privee d'un compte MetaMask cree SEULEMENT pour les tests, puis Entree.
echo Elle reste sur ce PC, en dehors du dossier du projet. Ne l'envoie a personne.
echo.
call npx hardhat vars set SEPOLIA_PRIVATE_KEY
:deploy
call npm run deploy:sepolia
pause
