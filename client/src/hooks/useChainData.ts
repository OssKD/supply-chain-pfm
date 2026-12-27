'use client'

import { useEffect, useState } from 'react'
import { getContract } from '@/lib/web3'
import { loadChainData, type ChainData } from '@/lib/chainData'
import { parseTransactionError } from '@/lib/errorUtils'
import { showNotification } from '@/components/Notification'

/** Loads products, actors, stock and history from the contract through MetaMask. */
export function useChainData() {
  const [data, setData] = useState<ChainData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const { contract } = await getContract()
        const loaded = await loadChainData(contract)
        if (!cancelled) setData(loaded)
      } catch (err: unknown) {
        console.error('Error loading blockchain data:', err)
        if (!cancelled) showNotification(parseTransactionError(err).message, 'error')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return { data, loading }
}
