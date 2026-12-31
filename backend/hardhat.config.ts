import { HardhatUserConfig, vars } from 'hardhat/config'
import '@nomicfoundation/hardhat-toolbox'

// The key is saved by "npx hardhat vars set SEPOLIA_PRIVATE_KEY", outside this folder, so it never reaches git.
// A badly copied key is ignored here, because Hardhat would refuse to start, even for the local blockchain.
const sepoliaKey = vars.get('SEPOLIA_PRIVATE_KEY', '').trim().replace(/^0x/, '')
const sepoliaAccounts = /^[0-9a-fA-F]{64}$/.test(sepoliaKey) ? [`0x${sepoliaKey}`] : []

const config: HardhatUserConfig = {
  solidity: {
    version: '0.8.19',
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  paths: {
    sources: './contracts',
    tests: './test',
    cache: './cache',
    artifacts: '../client/src/artifacts',
  },
  networks: {
    hardhat: {
      chainId: 1337,
    },
    localhost: {
      url: 'http://127.0.0.1:8545',
      chainId: 1337,
    },
    sepolia: {
      url: vars.get('SEPOLIA_RPC_URL', 'https://ethereum-sepolia-rpc.publicnode.com'),
      chainId: 11155111,
      accounts: sepoliaAccounts,
    },
    ganache: {
      url: 'http://127.0.0.1:7545',
      chainId: 1337, // Default Ganache chainId
      // Ganache provides pre-funded accounts, so we don't need to specify accounts here
      // Make sure Ganache is running and has accounts with funds
    },
    ganache5777: {
      url: 'http://127.0.0.1:7545',
      chainId: 5777, // Alternative Ganache chainId
      // For Ganache instances using chainId 5777
    },
  },
}

export default config

