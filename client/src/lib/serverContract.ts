import Web3 from 'web3'
import { SupplyChainArtifact } from './contracts'
import deployments from '../deployments.json'

/**
 * Read-only contract access from the Next.js server, without MetaMask.
 * Used by the public product page, so a phone only needs to reach the website, not the blockchain node.
 */
export async function getServerContract() {
  const web3 = new Web3(process.env.RPC_URL ?? 'http://127.0.0.1:8545')
  const chainId = (await web3.eth.getChainId()).toString()
  const network = deployments.networks[chainId as keyof typeof deployments.networks]
  if (!network?.SupplyChain?.address) {
    throw new Error(`Contract not deployed on chainId ${chainId}`)
  }
  return new web3.eth.Contract(SupplyChainArtifact.abi, network.SupplyChain.address)
}
