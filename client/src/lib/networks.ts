/** Networks the site knows how to add to MetaMask. Keys are chain ids, as in deployments.json. */
export const NETWORKS: Record<string, { name: string; rpcUrl: string; explorer?: string }> = {
  '1337': { name: 'Hardhat Local', rpcUrl: 'http://127.0.0.1:8545' },
  '5777': { name: 'Ganache Local', rpcUrl: 'http://127.0.0.1:7545' },
  '11155111': {
    name: 'Sepolia',
    rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    explorer: 'https://sepolia.etherscan.io',
  },
}

/** Network of the QR codes that name none, and of the server when nothing else is asked. */
export const DEFAULT_CHAIN_ID = '1337'

export const networkName = (chainId: string) => NETWORKS[chainId]?.name ?? `network ${chainId}`

/** Chain id of the wallet, as a decimal string. Null without a wallet. */
export async function readWalletChainId(): Promise<string | null> {
  if (!window.ethereum) return null
  return String(Number(await window.ethereum.request({ method: 'eth_chainId' })))
}
