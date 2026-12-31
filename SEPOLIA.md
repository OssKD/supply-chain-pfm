# Mettre le contrat sur Sepolia

Sepolia est un réseau de test public. L'ETH y est gratuit et n'a aucune valeur. Le mode local (`start-local.bat`) continue de marcher comme avant.

## 1. Un compte réservé aux tests

Dans MetaMask, crée un nouveau compte qui ne servira qu'à Sepolia. N'utilise jamais un compte qui contient du vrai argent, ni un compte Hardhat : leurs clés sont publiques.

## 2. De l'ETH de test

Demande de l'ETH Sepolia pour l'adresse de ce compte sur un faucet :

- https://cloud.google.com/application/web3/faucet/ethereum/sepolia (compte Google)
- https://faucet.quicknode.com/ethereum/sepolia
- https://sepolia-faucet.pk910.de (le navigateur calcule quelques minutes)

Les conditions des faucets changent souvent. Si l'un refuse, essaie le suivant.

## 3. Déployer

Double-clique sur `deploy-sepolia.bat`. La première fois, il demande la clé privée du compte de test (MetaMask : détails du compte, puis clé privée).

La clé est enregistrée par Hardhat sur ton PC, hors du dossier du projet, en texte non chiffré. Elle ne part donc pas sur GitHub. Pour l'effacer, dans le dossier `backend` : `npx hardhat vars delete SEPOLIA_PRIVATE_KEY`.

L'adresse du contrat est ajoutée dans `client/src/deployments.json`. Tu peux la voir sur https://sepolia.etherscan.io.

## 4. Utiliser le site

1. Lance le site (`start-local.bat`, ou `npm run dev` dans `client`).
2. Dans MetaMask, choisis le réseau Sepolia. Le site suit le réseau du wallet, et son nom s'affiche en haut à droite.
3. Le compte qui a déployé est l'Owner. Il enregistre les acteurs dans Register Roles.

Chaque compte qui agit doit avoir un peu d'ETH Sepolia pour les frais. Une transaction prend environ 15 secondes. Mets de petits prix, par exemple 0.0001 ETH.

`demo-local.bat` et `iot-local.bat` marchent seulement en local. Sur Sepolia, un capteur envoie ses mesures depuis la page Temperature.
