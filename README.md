# Supply Chain Blockchain

Application web décentralisée (DApp) qui suit un produit de l'usine jusqu'au client. Chaque étape est enregistrée par un smart contract Ethereum : on sait qui a agi, quand, où et sur combien d'unités, et personne ne peut modifier une étape déjà enregistrée.

**En bref**

- 4 rôles obligatoires (fournisseur, producteur, distributeur, vendeur), plus un courtier facultatif, des clients et des capteurs
- Un stock en unités, vérifié par le contrat à chaque mouvement
- Un QR code par produit, lisible sur un téléphone sans wallet
- Un paiement en ETH gardé par le contrat jusqu'à la livraison
- Le rappel d'un produit dangereux et la suspension d'un acteur
- Le suivi de la température par des capteurs IoT (simulés)

Ce projet est dérivé de [faizack/Supply-Chain-Blockchain](https://github.com/faizack/Supply-Chain-Blockchain) (licence MIT). La partie [Mises à jour](#mises-à-jour) distingue ce qui vient du projet d'origine de ce qui a été ajouté.

## Sommaire

1. [Démarrage rapide](#démarrage-rapide)
2. [Les acteurs et leurs droits](#les-acteurs-et-leurs-droits)
3. [Le parcours d'un produit](#le-parcours-dun-produit)
4. [Les fonctionnalités](#les-fonctionnalités)
5. [Scénario de démonstration](#scénario-de-démonstration)
6. [Mises à jour](#mises-à-jour)
7. [Architecture et technologies](#architecture-et-technologies)
8. [Le smart contract](#le-smart-contract)
9. [Tests](#tests)
10. [Déploiement sur Sepolia](#déploiement-sur-sepolia)
11. [Problèmes fréquents](#problèmes-fréquents)
12. [Limites connues](#limites-connues)
13. [Licence](#licence)

## Démarrage rapide

### Ce qu'il faut installer

- [Node.js](https://nodejs.org/) 20.9 ou plus récent
- [MetaMask](https://metamask.io/) dans le navigateur

### Lancer le projet sous Windows

1. Double-cliquer sur **`start-local.bat`**. Il installe les dépendances la première fois, démarre une blockchain locale Hardhat, déploie le contrat, lance le site et ouvre http://localhost:3000. Il faut laisser ouvertes les deux fenêtres « Hardhat node » et « Site Next.js ».
2. Quand le site est ouvert, double-cliquer sur **`demo-local.bat`**. Il enregistre les acteurs et six produits de démonstration.
3. Facultatif : double-cliquer sur **`iot-local.bat`** pour simuler un capteur qui envoie une température toutes les 5 secondes. `Ctrl+C` l'arrête.

Pour relancer le projet, fermer d'abord les deux anciennes fenêtres. La blockchain locale repart alors de zéro, donc il faut aussi relancer `demo-local.bat`.

### Configurer MetaMask

Ajouter le réseau local (le site propose aussi de le faire si le wallet est sur un autre réseau) :

| Champ | Valeur |
|---|---|
| Nom | Hardhat Local |
| URL RPC | `http://127.0.0.1:8545` |
| Chain ID | `1337` |
| Symbole | ETH |

Importer ensuite les comptes utiles à la démonstration. Leurs clés privées sont affichées dans la fenêtre « Hardhat node ».

| Compte Hardhat | Rôle dans la démo | Nom et ville | Adresse |
|---|---|---|---|
| #0 | Owner (propriétaire du contrat) | | `0xf39F…2266` |
| #1 | Supplier (fournisseur) | Ahmed, Casablanca | `0x7099…79C8` |
| #2 | Producer (producteur) | Ayoub, Marrakech | `0x3C44…93BC` |
| #3 | Distributor (distributeur) | Redoane, Safi | `0x90F7…b906` |
| #5 | Seller (vendeur) | Magasin El Jadida, El Jadida | `0x9965…A4dc` |
| #6 | Client, sans rôle à enregistrer | | `0x976E…0aa9` |
| #7 | Broker (courtier), commission de 5 % | Courtier Atlas, Rabat | `0x14dC…9955` |
| #8 | Capteur IoT | | `0x2361…1E8f` |

> Les clés des comptes Hardhat sont publiques. Il ne faut jamais y envoyer de vrai argent.

### Lancer à la main (tous systèmes)

Dans un premier terminal :

```bash
cd backend
npm install
npm run node
```

Dans un deuxième terminal :

```bash
cd backend
npm run deploy:local
npm run demo
```

Dans un troisième terminal :

```bash
cd client
npm install
npm run dev
```

Le projet peut aussi utiliser Ganache (port 7545) à la place du nœud Hardhat, avec `npm run deploy:ganache` (chain ID 1337) ou `npm run deploy:ganache5777` (chain ID 5777). Les scripts `demo` et `iot` visent seulement le nœud Hardhat.

## Les acteurs et leurs droits

Le site est en anglais. Les noms de rôles ci-dessous sont ceux qu'il affiche. Il reconnaît le compte MetaMask connecté et affiche son rôle en haut à droite.

| Acteur | Ce qu'il peut faire |
|---|---|
| **Owner** | Enregistrer les acteurs, les suspendre ou les réactiver, autoriser les capteurs |
| **Supplier** | Fournir les matières premières |
| **Producer** | Créer un produit, le fabriquer, fixer les températures autorisées, rappeler le produit |
| **Distributor** | Prendre des unités chez le producteur |
| **Seller** | Prendre des unités chez un distributeur, fixer un prix, vendre en magasin, expédier les commandes |
| **Broker** | Préparer une commande pour un client et toucher une commission |
| **Client** | Commander, payer, annuler, confirmer la livraison. Un simple wallet suffit. |
| **Capteur** | Enregistrer des températures |

Ces droits sont vérifiés par le contrat, et pas seulement par le site. Un compte qui n'a pas le bon rôle voit sa transaction refusée.

## Le parcours d'un produit

| Étape affichée | Ce qui s'est passé | Action qui y mène |
|---|---|---|
| **Created** | Le producteur a créé le produit et choisi la quantité | `addProduct` |
| **Processing** | Le fournisseur a envoyé les matières premières | `supplyProduct` |
| **In transit** | Le producteur a fabriqué toutes les unités | `processProduct` |
| **For sale** | Des unités sont chez les distributeurs ou les vendeurs | `distributeProduct`, puis `listForSale` |
| **Sold** | Toutes les unités ont été vendues | `markProductSold` ou `shipOrder` |

Un « produit » est ici un lot d'unités. La distribution, la mise en vente et la vente peuvent être faites en plusieurs fois, et un lot passe à « Sold » seulement quand sa dernière unité est vendue.

**Exemple de stock** pour 100 téléviseurs, dont 60 envoyés au distributeur, 20 mis en magasin et 5 vendus :

| Producteur | Distributeur | Vendeur | Vendus |
|---:|---:|---:|---:|
| 40 | 40 | 15 | 5 |

## Les fonctionnalités

### Pages du site

| Page | Rôle |
|---|---|
| **Home** | Les cinq étapes, le nombre de produits à chacune et l'accès aux actions |
| **Register Roles** | Enregistrer, suspendre et réactiver les acteurs |
| **Order Materials** | Créer un produit et sa quantité |
| **Supply Materials** | Enregistrer chaque étape, de la fourniture à la vente en magasin |
| **Customer Orders** | Prix, commandes, paiements et livraisons |
| **Temperature** | Capteurs, limites autorisées et courbe des mesures |
| **Track Materials** | Tout savoir sur un produit : étape, carte, température, historique, QR code, rappel |
| **Stock** | Unités détenues par chaque entreprise et liste des mouvements |
| **History** | Historique daté de tous les produits |
| **Dashboard** | Chiffres et graphiques de toute la chaîne |
| **`/product/<numéro>`** | Page publique ouverte par le QR code |

### Enregistrement des acteurs

L'Owner donne à chaque entreprise un rôle, une adresse, un nom et une ville. Il faut au moins un acteur pour chacun des quatre rôles obligatoires avant de créer un produit. Si l'adresse est déjà utilisée, le site affiche à qui elle appartient et demande de confirmer avec « Register anyway ».

### Stock par quantité

Le contrat garde le nombre d'unités de chaque acteur pour chaque produit. Il refuse tout envoi ou toute vente supérieurs au stock. La page Stock montre la répartition actuelle et les mouvements.

### QR code et page publique

Chaque produit a un QR code, téléchargeable en PNG. Il ouvre une page qui montre l'étape actuelle, les quantités, la température, la carte et l'historique. Le serveur du site lit la blockchain, donc le téléphone n'a besoin ni de MetaMask ni d'une application.

En local, le téléphone doit être sur le même réseau Wi-Fi que l'ordinateur. Si la page ne s'ouvre pas, on peut choisir une autre adresse réseau sous le QR code.

### Historique et carte du parcours

Chaque action est enregistrée avec son auteur, sa date, la quantité et, pour un transfert, l'origine et la destination. La carte du Maroc relie dans l'ordre les villes traversées. Elle fonctionne sans internet et connaît 65 villes. Une ville inconnue reste visible dans la liste sous la carte.

![Suivi d'un produit : étapes, carte, historique et QR code](assets/readme/track-materials.png)

### Dashboard et alerte de stock faible

Le Dashboard affiche le nombre de produits, les unités fabriquées, en stock et vendues, les produits par étape, les ventes des 7 derniers jours et la répartition des unités. Une alerte signale chaque vendeur à qui il reste 20 % ou moins des unités reçues, et indique combien d'unités sont encore disponibles en amont.

![Dashboard : chiffres, alerte de stock faible et graphiques](assets/readme/dashboard.png)

### Commande, paiement et livraison

1. Le vendeur fixe le prix d'une unité en ETH.
2. Le client choisit un produit et paie le montant exact. **Le contrat garde l'argent.**
3. Le vendeur clique sur « Ship ». Les unités quittent son stock à ce moment-là.
4. Le client clique sur « I received it ». Le contrat paie alors le vendeur.

| Situation | Ce que fait le contrat |
|---|---|
| Le client annule avant l'expédition | Il est remboursé en totalité |
| Le produit est rappelé après l'expédition | Le client peut demander le remboursement |
| Le client ne confirme jamais la livraison | Le vendeur peut réclamer le paiement 14 jours après l'expédition |

![Commandes d'un client et argent gardé par le contrat](assets/readme/customer-orders.png)

### Courtier (Broker)

Le courtier prépare une commande au nom d'un client. Le client la paie avec « Pay » ou la refuse avec « Refuse », et rien n'est débité avant son accord. Le prix et la commission sont fixés dès la proposition. La commission est versée à la livraison et prise sur la part du vendeur. L'Owner choisit son taux, de 20 % au maximum.

### Rappel d'un produit

Le producteur qui a fabriqué un produit peut le rappeler en donnant une raison. Toutes les étapes et les ventes sont alors bloquées, et la page du QR code affiche un avertissement. Un rappel est définitif. Les clients peuvent toujours annuler, se faire rembourser ou confirmer une livraison.

![Avertissement affiché au client qui scanne un produit rappelé](assets/readme/produit-rappele.png)

### Suspension d'un acteur

L'Owner peut suspendre un compte, puis le réactiver. Un compte suspendu ne peut plus agir dans la chaîne, et les autres ne peuvent plus prendre ses unités. Son historique reste sur la blockchain.

### Température et capteurs IoT

L'Owner autorise le wallet de chaque capteur, et le producteur qui a créé le produit fixe les températures autorisées. À chaque mesure, **c'est le contrat qui décide s'il y a une alerte**. La courbe se met à jour toutes les 5 secondes et apparaît aussi sur la page du QR code.

Les mesures de la démonstration sont inventées par un script. Un vrai capteur appellerait la même fonction, `recordTemperature`.

![Courbe de température avec deux alertes hors limites](assets/readme/temperature.png)

*Les captures ont été prises pendant le développement. Le menu et les données peuvent être un peu différents dans la version actuelle.*

### Confort d'utilisation

- Thème clair ou sombre, et affichage adapté au téléphone
- Compte connecté, rôle et réseau visibles en haut à droite
- Erreurs du contrat traduites en messages courts
- Rechargement automatique quand on change de compte ou de réseau dans MetaMask

## Scénario de démonstration

`demo-local.bat` prépare ces produits. Le relancer ne crée pas de doublons.

| Produit | État préparé | Ce qu'il permet de montrer |
|---|---|---|
| **Television** | 50 unités vendues, dont 2 commandées par le courtier et livrées | Un parcours complet et une commission versée |
| **Smartphone** | 3 unités restantes sur 20 chez le vendeur | L'alerte de stock faible, une commande à expédier et une proposition à payer |
| **Ordinateur portable** | 40 unités fabriquées | Un lot qui attend le distributeur |
| **Tablette** | Seulement créée | Les étapes à faire en direct |
| **Chargeur USB-C** | Rappelé, « Risque de surchauffe » | L'avertissement sur la page du QR code |
| **Insuline** | À garder entre 2 et 8 °C, une mesure à 9,2 °C | L'alerte de température |

**Déroulé proposé**

1. **Dashboard** : présenter les chiffres et l'alerte de stock faible.
2. **Supply Materials** : faire avancer la Tablette avec les comptes #1, #2, #3 puis #5.
3. **Customer Orders** : payer la proposition du courtier avec le compte #6, expédier avec le #5, puis confirmer la livraison avec le #6. Les montants en haut de la page changent à chaque étape.
4. **Temperature** : lancer `iot-local.bat` et regarder les mesures arriver. Une mesure sur huit simule une porte restée ouverte.
5. **Track Materials** : ouvrir le Chargeur USB-C et scanner son QR code avec un téléphone.
6. **Register Roles** : avec le compte #0, suspendre un acteur puis le réactiver.

## Mises à jour

### Projet d'origine

Le dépôt d'origine fournissait la base : un contrat avec quatre rôles et cinq étapes, et les pages Home, Register Roles, Order Materials, Supply Materials et Track Materials. Un produit y avançait en bloc, sans quantité, sans historique daté et sans paiement.

### Ce qui a été ajouté

| Date | Mise à jour | Contenu |
|---|---|---|
| 27 décembre 2026 | **Stock, QR code, historique, Dashboard** | Quantité par produit et stock par acteur, refus des quantités supérieures au stock, historique daté, pages Stock, History et Dashboard, page publique du produit et son QR code, lancement avec `start-local.bat` |
| 28 décembre 2026 | **Style simplifié** | Une seule couleur principale, les cinq étapes sur Home, choix du produit dans une liste, étape à faire mise en avant, suivi complet sur une seule page, compte et rôle en haut à droite, menu sur téléphone |
| 28 décembre 2026 | **Partie A : préparer la démo** | Avertissement si une adresse est déjà enregistrée, script `demo-local.bat`, carte du parcours, alerte de stock faible |
| 31 décembre 2026 | **Partie B : clients et sécurité** | Commande et livraison, rappel d'un produit, suspension d'un acteur |
| 31 décembre 2026 | **Partie C : paiement, courtier, IoT, Sepolia** | Prix et paiement en ETH gardé par le contrat, remboursement, courtier avec commission, capteurs et alertes de température, script `iot-local.bat`, configuration du réseau Sepolia |

Le contrat a changé le 27 décembre et dans les parties B et C. Le style et la partie A n'ont touché que le site et les scripts.

## Architecture et technologies

```
Utilisateur ── Site Next.js ── Web3.js ── MetaMask ──┐
                                                     ├── Blockchain (contrat SupplyChain)
Téléphone (QR code) ── Serveur Next.js ── Web3.js ───┤
                                                     │
Scripts démo et capteur ── Hardhat / ethers.js ──────┘
```

Il n'y a pas de base de données : toutes les données viennent de la blockchain. Les actions des utilisateurs sont signées dans MetaMask. La page publique, elle, ne fait que lire.

| Partie | Technologies |
|---|---|
| Smart contract | Solidity 0.8.19, Hardhat 2, ethers.js 6 |
| Site | Next.js 16, React 19, TypeScript 5, Tailwind CSS 4, composants shadcn/ui |
| Lien avec la blockchain | Web3.js 4, MetaMask |
| QR code | qrcode.react |

```
Supply-Chain-Blockchain/
├── start-local.bat          Lance la blockchain locale et le site
├── demo-local.bat           Ajoute les données de démonstration
├── iot-local.bat            Simule un capteur de température
├── deploy-sepolia.bat       Déploie le contrat sur Sepolia
├── SEPOLIA.md               Guide du déploiement sur Sepolia
├── backend/
│   ├── contracts/SupplyChain.sol    Le smart contract
│   ├── scripts/                     deploy.ts, demo.ts, iot.ts
│   └── test/SupplyChain.ts          Les tests du contrat
└── client/src/
    ├── app/                 Une page du site par dossier
    ├── components/          Éléments d'interface (carte, QR code, courbes…)
    ├── hooks/               Lecture des données et envoi des transactions
    ├── lib/                 Accès au contrat, villes, températures, erreurs
    ├── artifacts/           Contrat compilé (généré par Hardhat)
    └── deployments.json     Adresse du contrat sur chaque réseau
```

**Réglages facultatifs**, à écrire dans `client/.env.local` :

| Variable | Utilité |
|---|---|
| `PUBLIC_URL` | Adresse du site à mettre dans les QR codes |
| `RPC_URL` | Adresse du nœud local lue par la page publique |
| `SEPOLIA_RPC_URL` | Adresse du nœud Sepolia lue par la page publique |

## Le smart contract

Tout est dans [`backend/contracts/SupplyChain.sol`](backend/contracts/SupplyChain.sol).

| Fonction | Qui peut l'appeler | Effet |
|---|---|---|
| `addSupplier`, `addProducer`, `addDistributor`, `addSeller` | Owner | Enregistre un acteur |
| `addBroker` | Owner | Enregistre un courtier et son taux de commission |
| `setSuspended` | Owner | Suspend ou réactive un acteur |
| `setSensor` | Owner | Autorise ou retire un capteur |
| `addProduct` | Producer | Crée un produit et sa quantité |
| `supplyProduct` | Supplier | Fournit les matières premières |
| `processProduct` | Producer | Fabrique toutes les unités |
| `distributeProduct` | Distributor | Prend des unités chez le producteur |
| `listForSale` | Seller | Prend des unités chez un distributeur |
| `markProductSold` | Seller | Vend des unités en magasin |
| `setPrice` | Seller | Fixe le prix d'une unité (0 arrête les commandes) |
| `placeOrder` | Client | Commande et paie |
| `proposeOrder` | Broker | Prépare une commande pour un client |
| `payOrder` | Client | Accepte et paie la commande du courtier |
| `shipOrder` | Seller de la commande | Expédie et retire les unités du stock |
| `confirmDelivery` | Client de la commande | Confirme la livraison et libère le paiement |
| `cancelOrder` | Client de la commande | Annule, refuse ou demande un remboursement après un rappel |
| `claimPayment` | Seller de la commande | Réclame le paiement après 14 jours sans réponse |
| `setTemperatureRange` | Producer qui a créé le produit | Fixe les températures autorisées |
| `recordTemperature` | Capteur autorisé | Enregistre une mesure |
| `recallProduct` | Producer qui a fabriqué le produit | Rappelle le produit définitivement |
| `getHistory`, `getReadings`, `showStage` | Tout le monde | Lit l'historique, les températures ou l'étape |

**Règles de sécurité**

- Chaque fonction vérifie le rôle, l'étape et la quantité avant d'agir.
- Le statut d'une commande change avant l'envoi de l'argent, ce qui empêche un double remboursement.
- Si le wallet du courtier refuse l'argent, le vendeur est quand même payé, et il reçoit la totalité.
- Une commande ne bloque pas le stock : c'est l'expédition qui le réduit et le vérifie.
- Les températures sont stockées en dixièmes de degré (45 pour 4,5 °C), car Solidity n'a pas de nombres décimaux.

## Tests

```bash
cd backend
npm test
```

Les 33 tests couvrent les rôles et les étapes, le stock, l'historique, les commandes, le rappel, la suspension, le paiement, le courtier et les températures.

**État au 31 décembre 2026**

- Les 33 tests du contrat passent.
- Les parcours du site ont été vérifiés dans un navigateur avec un wallet simulé. L'essai avec la vraie extension MetaMask sous Windows reste à faire.
- La configuration Sepolia est prête, mais le contrat n'y est pas encore déployé.

## Déploiement sur Sepolia

Sepolia est un réseau de test public, où l'ETH est gratuit et sans valeur. `deploy-sepolia.bat` y déploie le contrat avec un compte réservé aux tests. Le mode local continue de fonctionner comme avant.

Le guide complet est dans [SEPOLIA.md](SEPOLIA.md). Une clé privée ne doit jamais être partagée ni ajoutée au dossier du projet.

## Problèmes fréquents

| Problème | Solution |
|---|---|
| Erreur de « nonce » ou transaction bloquée dans MetaMask | Settings → Advanced → Clear activity tab data. Cela arrive après un redémarrage de la blockchain locale. |
| « Wrong Network » ou contrat introuvable | Choisir Hardhat Local (chain ID 1337) dans MetaMask, puis relancer `start-local.bat` si besoin |
| « Switch to the owner account » dans Register Roles | Passer au compte #0 dans MetaMask |
| Impossible de créer un produit | Vérifier que les quatre rôles sont enregistrés et que le compte est un Producer |
| « Nothing to order yet » | Le vendeur doit avoir du stock et fixer un prix |
| Les données ont disparu | La blockchain locale a redémarré : relancer `demo-local.bat` |
| Le QR code ne s'ouvre pas sur le téléphone | Utiliser le même Wi-Fi, autoriser Node.js dans le pare-feu Windows, ou choisir une autre adresse sous le QR code. Certains Wi-Fi d'école bloquent les échanges entre appareils. |

## Limites connues

- Les températures sont simulées : aucun capteur physique n'est connecté.
- La blockchain garantit qu'une donnée n'a pas été modifiée, mais pas qu'elle était vraie au moment de la saisie.
- L'Owner est un compte unique qui enregistre et suspend les acteurs. Ce point reste centralisé.
- Toutes les données du contrat sont publiques, y compris les adresses et les montants.
- Le contrat parcourt la liste des acteurs pour retrouver un rôle. C'est suffisant pour une démonstration, mais coûteux avec des milliers d'acteurs.
- Le contrat n'a pas été audité. Il ne doit pas gérer de vrai argent.

## Licence

Projet distribué sous [licence MIT](LICENSE). Code d'origine : Copyright (c) 2025 Faijan Khan, [faizack/Supply-Chain-Blockchain](https://github.com/faizack/Supply-Chain-Blockchain).
