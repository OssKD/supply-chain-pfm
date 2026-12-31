import { utils } from 'web3'

/** 20000000000000000n gives "0.02 ETH". */
export function formatEth(wei: bigint): string {
  return `${utils.fromWei(wei, 'ether').replace(/\.$/, '')} ETH`
}

/** Reads an amount typed in ETH ("0.02" or "0,02"). Null when it is not a positive amount. */
export function parseEth(raw: string): bigint | null {
  const text = raw.trim().replace(',', '.')
  if (!/^\d{1,9}(\.\d{1,18})?$/.test(text)) return null
  const wei = BigInt(utils.toWei(text, 'ether'))
  return wei > 0n ? wei : null
}
