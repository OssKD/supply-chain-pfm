@echo off
REM Lance la blockchain locale, deploie le contrat et demarre le site
cd /d "%~dp0backend"
if not exist node_modules call npm install
start "Hardhat node (NE PAS FERMER)" cmd /k npx hardhat node
echo Attente du demarrage du noeud...
timeout /t 8 /nobreak >nul
call npx hardhat run scripts/deploy.ts --network localhost
cd /d "%~dp0client"
if not exist node_modules call npm install
start "Site Next.js" cmd /k npm run dev
timeout /t 6 /nobreak >nul
start http://localhost:3000
