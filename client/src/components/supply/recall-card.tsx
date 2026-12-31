'use client'

import { useState, type FormEvent } from 'react'
import { showNotification } from '@/components/Notification'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { parseTransactionError } from '@/lib/errorUtils'
import { ROLE, findActor, sameAddress, type ActorRow, type ProductRow } from '@/lib/supplyChain'
import { getActiveAccount, getContract } from '@/lib/web3'

type RecallCardProps = { product: ProductRow; actors: ActorRow[]; account: string; onRecalled: () => void }

/** Lets the producer that made the product recall it. Hidden when there is nothing to recall. */
export function RecallCard({ product, actors, account, onRecalled }: RecallCardProps) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)

  const maker = findActor(actors, ROLE.PRODUCER, Number(product.producerId))
  if (!maker || product.recall) return null
  const isMaker = sameAddress(maker.addr, account)

  const handleRecall = async (event: FormEvent) => {
    event.preventDefault()
    setSending(true)
    try {
      const { contract } = await getContract()
      await contract.methods.recallProduct(product.id, reason.trim()).send({ from: await getActiveAccount() })
      showNotification('Product recalled.', 'success')
      onRecalled()
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      showNotification(parseTransactionError(err).message, 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recall this product</CardTitle>
        <CardDescription>
          {isMaker
            ? 'Every step will be blocked and the QR code page will show a warning. This cannot be undone.'
            : `Only ${maker.name}, the producer that made it, can recall it. Switch to that account.`}
        </CardDescription>
      </CardHeader>
      {isMaker && (
        <CardContent>
          <form onSubmit={handleRecall} className="flex flex-wrap gap-3">
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Reason, for example: overheating"
              aria-label="Reason for the recall"
              className="max-w-sm"
              required
              disabled={sending}
            />
            <Button type="submit" variant="destructive" className="px-4" disabled={sending || !reason.trim()}>
              {sending ? 'Recalling…' : 'Recall product'}
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  )
}
