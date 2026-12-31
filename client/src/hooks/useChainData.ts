'use client'

import { useCallback, useEffect, useState } from 'react'
import { getActiveAccount, getContract } from '@/lib/web3'
import { loadChainData, type ChainData } from '@/lib/chainData'
import { parseTransactionError } from '@/lib/errorUtils'
import { showNotification } from '@/components/Notification'

/** Loads products, actors, stock and history from the contract through MetaMask. */
export function useChainData() {
  const [data, setData] = useState<ChainData | null>(null)
  const [loading, setLoading] = useState(true)
  const [account, setAccount] = useState('')
  const [version, setVersion] = useState(0)

  /** Reads everything again, after a transaction for example. */
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const { contract } = await getContract()
        const loaded = await loadChainData(contract)
        const active = await getActiveAccount()
        if (cancelled) return
        setData(loaded)
        setAccount(active)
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
  }, [version])

  return { data, loading, account, reload }
}
