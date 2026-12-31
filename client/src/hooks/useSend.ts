'use client'

import { useState } from 'react'
import { showNotification } from '@/components/Notification'
import { parseTransactionError } from '@/lib/errorUtils'
import { getActiveAccount, getContract } from '@/lib/web3'

/**
 * Sends a transaction through MetaMask and tells the user how it ended.
 * `value` is the amount paid, in wei. The promise gives true when the transaction succeeded.
 */
export function useSend(onSuccess: () => void) {
  const [sending, setSending] = useState(false)

  const send = async (method: string, args: (string | number | boolean)[], success: string, value = 0n) => {
    setSending(true)
    try {
      const { contract } = await getContract()
      await contract.methods[method](...args).send({ from: await getActiveAccount(), value: value.toString() })
      showNotification(success, 'success')
      onSuccess()
      return true
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      showNotification(parseTransactionError(err).message, 'error')
      return false
    } finally {
      setSending(false)
    }
  }

  return { send, sending }
}
