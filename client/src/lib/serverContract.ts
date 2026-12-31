import Web3 from 'web3'
import { SupplyChainArtifact } from './contracts'
import deployments from '../deployments.json'
import { DEFAULT_CHAIN_ID, NETWORKS } from './networks'

/** Lets a private RPC address replace the public one, from client/.env.local. */
const RPC_OVERRIDES: Record<string, string | undefined> = {
  '1337': process.env.RPC_URL,
  '11155111': process.env.SEPOLIA_RPC_URL,
}

/**
 * Read-only contract access from the Next.js server, without MetaMask.
 * Used by the public product page, so a phone only needs to reach the website, not the blockchain node.
 */
export async function getServerContract(chainId = DEFAULT_CHAIN_ID) {
  const rpcUrl = RPC_OVERRIDES[chainId] ?? NETWORKS[chainId]?.rpcUrl
  if (!rpcUrl) throw new Error(`Unknown network ${chainId}`)
  const web3 = new Web3(rpcUrl)
  const network = deployments.networks[chainId as keyof typeof deployments.networks]
  if (!network?.SupplyChain?.address) {
    throw new Error(`Contract not deployed on chainId ${chainId}`)
  }
  return new web3.eth.Contract(SupplyChainArtifact.abi, network.SupplyChain.address)
}
